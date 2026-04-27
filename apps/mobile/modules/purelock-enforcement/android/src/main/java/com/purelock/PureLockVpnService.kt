package com.purelock

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.util.Log
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The core packet-interception engine for PureLock.
 *
 * Architecture
 * ------------
 * 1. We register an Android [VpnService] that owns a TUN file descriptor.
 * 2. The TUN is configured with a private IP (10.215.34.2/32) and a single
 *    DNS server inside the same private subnet (10.215.34.1).  Because the DNS
 *    server is reachable only via the TUN, **every** DNS query the OS makes
 *    is delivered to us — for every app, including system services.
 * 3. We do **not** hijack non-DNS traffic; instead we add a /32 host route to
 *    our virtual DNS IP.  This means web browsing, video streaming, etc. keep
 *    using the regular network and are not bottlenecked by us.
 * 4. The packet loop reads each datagram from the TUN, parses the IPv4/UDP/DNS
 *    layers ([DnsPacket]), and consults [BlocklistRegistry]:
 *      - If the QNAME matches a blocked rule, we synthesise an in-place
 *        NXDOMAIN response and write it back to the TUN.  The application
 *        that asked sees a regular DNS error; the request never leaves the
 *        device.
 *      - Otherwise, we forward the DNS query — over a *protected* UDP socket
 *        (i.e. one that bypasses the VPN, see [VpnService.protect]) — to
 *        Cloudflare's resolver (1.1.1.1), then write the upstream reply back
 *        into the TUN as a synthesised packet.
 * 5. All blocked attempts are recorded in [BlocklistRegistry] for the UI.
 *
 * Lifecycle / control flow
 * ------------------------
 * The service is started/stopped from JS via the Expo module:
 *   `PureLockEnforcement.startVpnService()` → fires an `Intent` with action
 *   [ACTION_START]; the system asks us [onStartCommand] which establishes the
 *   tunnel and starts a background packet-pump thread.
 *
 * Sending an `Intent` with action [ACTION_STOP] gracefully tears the tunnel
 * down and closes the foreground notification.
 */
class PureLockVpnService : VpnService() {

    private val running = AtomicBoolean(false)
    private val executor = Executors.newSingleThreadExecutor { r ->
        Thread(r, "purelock-vpn-pump").apply { isDaemon = true }
    }

    @Volatile
    private var tunInterface: ParcelFileDescriptor? = null

    @Volatile
    private var upstreamSocket: DatagramSocket? = null

    override fun onCreate() {
        super.onCreate()
        BlocklistRegistry.initialize(applicationContext)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopTunnel()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                if (running.compareAndSet(false, true)) {
                    startForegroundCompat()
                    establishTunnelAndPump()
                }
                return START_STICKY
            }
        }
    }

    override fun onRevoke() {
        Log.w(TAG, "VPN consent revoked by the OS — tearing the tunnel down")
        stopTunnel()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
        super.onRevoke()
    }

    override fun onDestroy() {
        stopTunnel()
        executor.shutdownNow()
        super.onDestroy()
    }

    // ------------------------------------------------------------------ internals

    private fun establishTunnelAndPump() {
        val builder = Builder()
            .setSession(SESSION_NAME)
            .setMtu(MTU)
            .addAddress(VIRTUAL_TUN_ADDRESS, 32)
            .addRoute(VIRTUAL_DNS_ADDRESS, 32) // only DNS goes through our TUN
            .addDnsServer(VIRTUAL_DNS_ADDRESS)
            .setBlocking(true)

        // Make sure our own packets do not loop back through us.
        runCatching { builder.addDisallowedApplication(packageName) }

        val tun = try {
            builder.establish()
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to establish VPN tunnel", t)
            running.set(false)
            stopSelf()
            return
        }

        if (tun == null) {
            Log.e(TAG, "Builder.establish() returned null — VPN consent likely missing")
            running.set(false)
            stopSelf()
            return
        }
        tunInterface = tun

        val socket = DatagramSocket().apply { soTimeout = UPSTREAM_TIMEOUT_MS }
        if (!protect(socket)) {
            Log.e(TAG, "Could not protect upstream socket; aborting tunnel")
            socket.close()
            stopTunnel()
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return
        }
        upstreamSocket = socket

        executor.execute { pumpPackets(tun, socket) }
    }

    private fun pumpPackets(tun: ParcelFileDescriptor, upstream: DatagramSocket) {
        val input = FileInputStream(tun.fileDescriptor)
        val output = FileOutputStream(tun.fileDescriptor)
        val buffer = ByteArray(MTU)

        Log.i(TAG, "PureLock VPN packet pump started")

        try {
            while (running.get() && !Thread.currentThread().isInterrupted) {
                val length = try {
                    input.read(buffer)
                } catch (t: Throwable) {
                    if (running.get()) Log.w(TAG, "TUN read failed", t)
                    break
                }
                if (length <= 0) continue

                val parsed = DnsPacket.tryParse(buffer, length)
                if (parsed == null) {
                    // Non-DNS packet sneaked in — drop silently. Our routing
                    // is /32 so this should be rare.
                    continue
                }

                val rule = BlocklistRegistry.matchRule(parsed.queryName)
                if (rule != null) {
                    val responseLen = DnsPacket.writeNxDomainResponse(buffer, parsed)
                    output.write(buffer, 0, responseLen)
                    BlocklistRegistry.recordBlock(parsed.queryName, rule, sourceUid = 0)
                    Log.i(TAG, "BLOCKED ${parsed.queryName} (rule=$rule)")
                    continue
                }

                forwardAndReply(parsed, buffer, length, upstream, output)
            }
        } finally {
            Log.i(TAG, "PureLock VPN packet pump stopping")
            stopTunnel()
        }
    }

    /**
     * Forwards an allowed DNS query to the upstream resolver via the protected
     * socket, then injects the response back into the TUN.
     */
    private fun forwardAndReply(
        parsed: DnsPacket.ParsedDnsQuery,
        buffer: ByteArray,
        length: Int,
        upstream: DatagramSocket,
        output: FileOutputStream,
    ) {
        try {
            val payloadStart = parsed.dnsOffset
            val payloadLen = parsed.dnsLength
            val outbound = DatagramPacket(
                buffer, payloadStart, payloadLen,
                InetSocketAddress(InetAddress.getByName(UPSTREAM_DNS), UPSTREAM_PORT),
            )
            upstream.send(outbound)

            val replyBuffer = ByteArray(MAX_DNS_RESPONSE)
            val reply = DatagramPacket(replyBuffer, replyBuffer.size)
            upstream.receive(reply)

            val payload = replyBuffer.copyOfRange(0, reply.length)
            val responsePacket = DnsPacket.buildForwardedResponse(parsed, payload)
            output.write(responsePacket)
        } catch (t: Throwable) {
            // Upstream timeout, network drop, etc. — emit NXDOMAIN to the
            // caller so it does not hang.  This matches the behaviour of most
            // recursive resolvers under failure.
            val responseLen = DnsPacket.writeNxDomainResponse(buffer, parsed)
            try {
                output.write(buffer, 0, responseLen)
            } catch (ioe: Throwable) {
                Log.w(TAG, "Failed to inject NXDOMAIN fallback", ioe)
            }
            if (running.get()) Log.d(TAG, "Upstream forward failed for ${parsed.queryName}", t)
        }
    }

    private fun stopTunnel() {
        running.set(false)
        runCatching { upstreamSocket?.close() }
        upstreamSocket = null
        runCatching { tunInterface?.close() }
        tunInterface = null
    }

    private fun startForegroundCompat() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            "PureLock content filter",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Active while PureLock is filtering DNS traffic"
            setShowBadge(false)
        }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(channel)

        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val contentIntent = launchIntent?.let {
            PendingIntent.getActivity(
                this, 0, it,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
        }

        val notification: Notification = Notification.Builder(this, CHANNEL_ID)
            .setContentTitle("PureLock is protecting this device")
            .setContentText("Filtering DNS traffic — ${BlocklistRegistry.totalBlockedCount()} blocks so far")
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setOngoing(true)
            .apply { contentIntent?.let(::setContentIntent) }
            .build()

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    companion object {
        private const val TAG = "PureLockVpn"
        private const val SESSION_NAME = "PureLock"
        private const val VIRTUAL_TUN_ADDRESS = "10.215.34.2"
        private const val VIRTUAL_DNS_ADDRESS = "10.215.34.1"
        private const val UPSTREAM_DNS = "1.1.1.1"
        private const val UPSTREAM_PORT = 53
        private const val MTU = 1500
        private const val MAX_DNS_RESPONSE = 4096
        private const val UPSTREAM_TIMEOUT_MS = 4000
        private const val NOTIFICATION_ID = 0xC0FFEE
        private const val CHANNEL_ID = "purelock_vpn"

        const val ACTION_START = "com.purelock.vpn.START"
        const val ACTION_STOP = "com.purelock.vpn.STOP"
    }
}
