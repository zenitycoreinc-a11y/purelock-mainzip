package com.purelock

import android.content.Context
import android.content.SharedPreferences
import expo.modules.purelockenforcement.EnforcementConfig as ExpoEnforcementConfig
import java.util.Locale
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicLong

/**
 * Source-of-truth for the dynamic blocklist used by [com.purelock.PureLockVpnService].
 *
 * Persistence model:
 *  - The user-defined entries are stored in [SharedPreferences] so they survive
 *    a process restart.
 *  - At runtime, all matching is done against an in-memory [LinkedHashSet] for
 *    O(1) lookups on every DNS packet.
 *  - The built-in adult-domain fragments shipped with the app
 *    ([ExpoEnforcementConfig]) are merged in automatically so the engine has a
 *    sensible default policy on first launch.
 *  - A separate, hardcoded set of well-known DoH (DNS-over-HTTPS) provider
 *    hostnames and IP ranges is also evaluated; see [matchDohDomain] and
 *    [matchDohDestination].  This is what allows the engine to mitigate
 *    apps that try to bypass our DNS filter by sending encrypted DoH queries
 *    directly to public resolvers.
 *
 * All public methods are thread-safe; mutating operations atomically replace the
 * underlying snapshot so that the packet loop never observes a half-written set.
 */
object BlocklistRegistry {
    private const val PREFS_NAME = "purelock_vpn_blocklist"
    private const val KEY_ENTRIES = "entries"
    private const val KEY_DOH_IPS = "doh_dynamic_ips"

    @Volatile
    private var snapshot: Set<String> = emptySet()

    /**
     * Immutable, swap-on-write snapshot of user entries.  All mutations build
     * a brand-new set inside a [Synchronized] block and atomically replace
     * the reference, so the packet-pump thread can iterate it without
     * locking and without risking [ConcurrentModificationException].
     */
    @Volatile
    private var userEntries: Set<String> = emptySet()

    private val builtinFragments: Set<String> by lazy {
        ExpoEnforcementConfig.blockedDomainFragments
            .map { it.lowercase(Locale.US) }
            .toSet()
    }

    /**
     * Suffix-matched DoH provider hostnames.  Any DNS query whose name equals
     * one of these or ends with `".${entry}"` is dropped at the DNS layer.
     *
     * The list intentionally goes beyond the four required providers
     * (Cloudflare, Google, Quad9, OpenDNS) and covers the most common
     * AdGuard / NextDNS / Mullvad / CleanBrowsing endpoints because all of
     * them are one-line bypasses for a parental-control filter.
     */
    private val dohProviderDomains: Set<String> = setOf(
        // Cloudflare
        "cloudflare-dns.com",
        "1.1.1.1",
        "1.0.0.1",
        "one.one.one.one",
        "security.cloudflare-dns.com",
        "family.cloudflare-dns.com",
        "mozilla.cloudflare-dns.com",
        // Google
        "dns.google",
        "dns.google.com",
        // Quad9
        "dns.quad9.net",
        "dns10.quad9.net",
        "dns11.quad9.net",
        "dns9.quad9.net",
        // OpenDNS / Cisco
        "doh.opendns.com",
        "doh.familyshield.opendns.com",
        // AdGuard
        "dns.adguard.com",
        "dns.adguard-dns.com",
        "dns-family.adguard.com",
        "dns-unfiltered.adguard.com",
        // NextDNS
        "dns.nextdns.io",
        // Mullvad
        "doh.mullvad.net",
        "adblock.doh.mullvad.net",
        // CleanBrowsing
        "doh.cleanbrowsing.org",
        "doh.cleanbrowsing.org.",
        // Misc public DoH endpoints
        "doh.libredns.gr",
        "doh.dns.sb",
        "doh.tiar.app",
        "doh.tiarap.org",
    )

    /**
     * IPv4 CIDRs that are statically known to host DoH endpoints (port 443
     * over TCP or QUIC). The packet pump inspects every non-DNS packet that
     * lands on the TUN; if its destination IP falls within one of these
     * ranges, the packet is silently dropped.
     *
     * The list is intentionally narrow — only addresses that are ~exclusively
     * DoH/DNS providers — so we avoid collateral damage on shared CDNs.
     */
    private val staticDohCidrs: List<Cidr4> = listOf(
        // Cloudflare DNS
        Cidr4.of("1.1.1.1", 32),
        Cidr4.of("1.0.0.1", 32),
        Cidr4.of("1.1.1.2", 32),
        Cidr4.of("1.1.1.3", 32),
        // Google Public DNS
        Cidr4.of("8.8.8.8", 32),
        Cidr4.of("8.8.4.4", 32),
        // Quad9
        Cidr4.of("9.9.9.9", 32),
        Cidr4.of("9.9.9.10", 32),
        Cidr4.of("9.9.9.11", 32),
        Cidr4.of("149.112.112.0", 24),
        // OpenDNS / Cisco Umbrella
        Cidr4.of("208.67.222.0", 24),
        Cidr4.of("208.67.220.0", 24),
        // AdGuard DNS
        Cidr4.of("94.140.14.0", 24),
        Cidr4.of("94.140.15.0", 24),
        // NextDNS anycast
        Cidr4.of("45.90.28.0", 24),
        Cidr4.of("45.90.30.0", 24),
        // CleanBrowsing
        Cidr4.of("185.228.168.0", 24),
        Cidr4.of("185.228.169.0", 24),
        // Mullvad DoH
        Cidr4.of("194.242.2.0", 24),
    )

    /**
     * Dynamically-learned DoH addresses (e.g. injected from JS or future
     * heuristics). Same swap-on-write contract as [userEntries].
     */
    @Volatile
    private var dynamicDohIps: Set<Long> = emptySet()

    /** Cap on how many block events we keep in RAM. */
    private const val MAX_LOG_ENTRIES = 500

    private val log = CopyOnWriteArrayList<BlockedAttempt>()
    private val totalBlocked = AtomicLong(0L)
    private val totalDohIpDropped = AtomicLong(0L)

    data class BlockedAttempt(
        val domain: String,
        val matchedRule: String,
        val timestampMs: Long,
        val sourceUid: Int,
    )

    /** Loads the persisted user blocklist into memory. Safe to call repeatedly. */
    @Synchronized
    fun initialize(context: Context) {
        val prefs = prefs(context)
        val stored = prefs.getStringSet(KEY_ENTRIES, emptySet()).orEmpty()
        userEntries = LinkedHashSet(stored.map { normalize(it) }.filter { it.isNotEmpty() })
        val storedIps = prefs.getStringSet(KEY_DOH_IPS, emptySet()).orEmpty()
        dynamicDohIps = LinkedHashSet(storedIps.mapNotNull(::ipv4StringToLong))
        rebuildSnapshot()
    }

    /** Adds a domain (or sub-string fragment) to the blocklist and persists it. */
    @Synchronized
    fun addDomain(context: Context, raw: String): Boolean {
        val normalized = normalize(raw)
        if (normalized.isEmpty()) return false
        if (userEntries.contains(normalized)) return false
        userEntries = LinkedHashSet(userEntries).apply { add(normalized) }
        persist(context)
        rebuildSnapshot()
        return true
    }

    /** Removes a previously-added domain from the blocklist and persists. */
    @Synchronized
    fun removeDomain(context: Context, raw: String): Boolean {
        val normalized = normalize(raw)
        if (normalized.isEmpty()) return false
        if (!userEntries.contains(normalized)) return false
        userEntries = LinkedHashSet(userEntries).apply { remove(normalized) }
        persist(context)
        rebuildSnapshot()
        return true
    }

    /** Returns a defensive copy of all user-managed entries (no built-ins). */
    @Synchronized
    fun listUserEntries(): List<String> = userEntries.toList()

    /** Returns a defensive copy of the merged effective blocklist (built-ins + user). */
    fun listEffectiveEntries(): List<String> = snapshot.toList()

    /**
     * Decides whether a fully-qualified DNS query name should be blocked.
     * Returns the matched rule string when blocked, or `null` to allow.
     *
     * Matching rules:
     *  - User-supplied entries are matched as **exact host** or **DNS suffix**
     *    only (so adding "example.com" blocks `example.com` and
     *    `ads.example.com`, but never `notexample.com`).
     *  - Built-in fragments shipped with the app (e.g. "pornhub") are matched
     *    as **substring** matches because they are deliberately broad seed
     *    keywords curated by the policy.
     *  - DoH provider hostnames are matched as **exact host or DNS suffix**.
     */
    fun matchRule(domain: String): String? {
        val lower = domain.lowercase(Locale.US).trimEnd('.')
        if (lower.isEmpty()) return null

        // Read-once captures of the @Volatile snapshots; safe to iterate
        // even if a writer thread swaps the reference mid-loop.
        val users = userEntries
        for (rule in users) {
            if (lower == rule || lower.endsWith(".$rule")) {
                return rule
            }
        }
        matchDohDomain(lower)?.let { return "doh:$it" }
        for (fragment in builtinFragments) {
            if (lower == fragment || lower.endsWith(".$fragment") || lower.contains(fragment)) {
                return fragment
            }
        }
        return null
    }

    /** Returns the DoH provider rule that matches [domain], or `null`. */
    fun matchDohDomain(domain: String): String? {
        val lower = domain.lowercase(Locale.US).trimEnd('.')
        if (lower.isEmpty()) return null
        for (provider in dohProviderDomains) {
            if (lower == provider || lower.endsWith(".$provider")) {
                return provider
            }
        }
        return null
    }

    /**
     * Returns the DoH rule (CIDR string or "dynamic") that matches the given
     * IPv4 destination, or `null` if the address is not a known DoH endpoint.
     *
     * [addr] must be 4 bytes in network byte order.
     */
    fun matchDohDestination(addr: ByteArray): String? {
        if (addr.size != 4) return null
        val packed = ipv4ToLong(addr)
        // Read-once capture; safe to query without locking.
        val dyn = dynamicDohIps
        if (dyn.contains(packed)) {
            return "dynamic:${ipv4LongToString(packed)}"
        }
        for (cidr in staticDohCidrs) {
            if (cidr.contains(packed)) {
                return cidr.toString()
            }
        }
        return null
    }

    /** All CIDRs we want the OS to route through our TUN so we can drop them. */
    fun staticDohCidrsForRouting(): List<Cidr4> = staticDohCidrs

    /** Adds an IPv4 address (e.g. "1.2.3.4") to the dynamic DoH blocklist. */
    @Synchronized
    fun addDohIp(context: Context, raw: String): Boolean {
        val packed = ipv4StringToLong(raw) ?: return false
        if (dynamicDohIps.contains(packed)) return false
        dynamicDohIps = LinkedHashSet(dynamicDohIps).apply { add(packed) }
        persistDohIps(context)
        return true
    }

    /** Removes a previously-added dynamic DoH IP. */
    @Synchronized
    fun removeDohIp(context: Context, raw: String): Boolean {
        val packed = ipv4StringToLong(raw) ?: return false
        if (!dynamicDohIps.contains(packed)) return false
        dynamicDohIps = LinkedHashSet(dynamicDohIps).apply { remove(packed) }
        persistDohIps(context)
        return true
    }

    @Synchronized
    fun listDohIps(): List<String> = dynamicDohIps.map(::ipv4LongToString)

    /** Records a block event for diagnostics / UI surfaces. */
    fun recordBlock(domain: String, matchedRule: String, sourceUid: Int) {
        totalBlocked.incrementAndGet()
        val entry = BlockedAttempt(
            domain = domain,
            matchedRule = matchedRule,
            timestampMs = System.currentTimeMillis(),
            sourceUid = sourceUid,
        )
        log.add(0, entry)
        while (log.size > MAX_LOG_ENTRIES) {
            log.removeAt(log.size - 1)
        }
    }

    /** Records a dropped DoH packet (no domain context — we only see the IP). */
    fun recordDohIpDrop(addr: ByteArray, matchedRule: String) {
        totalBlocked.incrementAndGet()
        totalDohIpDropped.incrementAndGet()
        val ipString = ipv4LongToString(ipv4ToLong(addr))
        val entry = BlockedAttempt(
            domain = ipString,
            matchedRule = "doh-ip:$matchedRule",
            timestampMs = System.currentTimeMillis(),
            sourceUid = 0,
        )
        log.add(0, entry)
        while (log.size > MAX_LOG_ENTRIES) {
            log.removeAt(log.size - 1)
        }
    }

    fun recentBlocks(limit: Int = 50): List<BlockedAttempt> {
        if (limit <= 0) return emptyList()
        return log.take(limit)
    }

    fun totalBlockedCount(): Long = totalBlocked.get()

    fun totalDohIpDroppedCount(): Long = totalDohIpDropped.get()

    @Synchronized
    fun clearLog() {
        log.clear()
    }

    @Synchronized
    private fun rebuildSnapshot() {
        // Snapshot retained for `listEffectiveEntries()`; the per-packet
        // matching path uses [userEntries], [builtinFragments] and
        // [dohProviderDomains] directly so each can apply different match
        // semantics.
        val merged = LinkedHashSet<String>(
            userEntries.size + builtinFragments.size + dohProviderDomains.size,
        )
        merged.addAll(builtinFragments)
        merged.addAll(dohProviderDomains)
        merged.addAll(userEntries)
        snapshot = merged
    }

    private fun persist(context: Context) {
        prefs(context).edit().putStringSet(KEY_ENTRIES, HashSet(userEntries)).apply()
    }

    private fun persistDohIps(context: Context) {
        val asStrings = dynamicDohIps.map(::ipv4LongToString).toSet()
        prefs(context).edit().putStringSet(KEY_DOH_IPS, asStrings).apply()
    }

    private fun prefs(context: Context): SharedPreferences {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    private fun normalize(raw: String): String {
        return raw.trim()
            .lowercase(Locale.US)
            .removePrefix("http://")
            .removePrefix("https://")
            .removePrefix("www.")
            .substringBefore('/')
            .trimEnd('.')
    }

    private fun ipv4ToLong(addr: ByteArray): Long {
        return (((addr[0].toInt() and 0xFF).toLong() shl 24) or
            ((addr[1].toInt() and 0xFF).toLong() shl 16) or
            ((addr[2].toInt() and 0xFF).toLong() shl 8) or
            (addr[3].toInt() and 0xFF).toLong())
    }

    private fun ipv4LongToString(value: Long): String {
        return "${(value ushr 24) and 0xFF}.${(value ushr 16) and 0xFF}.${(value ushr 8) and 0xFF}.${value and 0xFF}"
    }

    private fun ipv4StringToLong(raw: String): Long? {
        val parts = raw.trim().split('.')
        if (parts.size != 4) return null
        var packed = 0L
        for (part in parts) {
            val n = part.toIntOrNull() ?: return null
            if (n < 0 || n > 255) return null
            packed = (packed shl 8) or n.toLong()
        }
        return packed
    }
}

/** Compact IPv4 CIDR helper. */
data class Cidr4(val networkAddress: Long, val prefixLength: Int, val original: String) {
    private val mask: Long = if (prefixLength == 0) 0L else (-1L shl (32 - prefixLength)) and 0xFFFFFFFFL
    private val network: Long = networkAddress and mask

    fun contains(addr: Long): Boolean = (addr and mask) == network

    /** Returns the network address as a "a.b.c.d" string. */
    fun networkAddressString(): String =
        "${(network ushr 24) and 0xFF}.${(network ushr 16) and 0xFF}.${(network ushr 8) and 0xFF}.${network and 0xFF}"

    override fun toString(): String = "${networkAddressString()}/$prefixLength"

    companion object {
        fun of(address: String, prefix: Int): Cidr4 {
            val parts = address.split('.')
            require(parts.size == 4) { "Invalid IPv4 address: $address" }
            require(prefix in 0..32) { "Invalid prefix: $prefix" }
            var packed = 0L
            for (part in parts) {
                val n = part.toInt()
                require(n in 0..255) { "Invalid octet in $address" }
                packed = (packed shl 8) or n.toLong()
            }
            return Cidr4(packed, prefix, "$address/$prefix")
        }
    }
}
