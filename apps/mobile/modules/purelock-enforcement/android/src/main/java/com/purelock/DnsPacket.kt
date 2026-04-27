package com.purelock

import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Minimal IPv4 / UDP / DNS parser & writer used by [PureLockVpnService].
 *
 * This intentionally implements only the subset required to:
 *  1. Recognise IPv4 + UDP packets destined to port 53.
 *  2. Extract the QNAME of the first DNS question.
 *  3. Synthesise a "blocked" response (NXDOMAIN) by mutating the original
 *     packet in-place — keeping IP/UDP framing, swapping src/dst, and updating
 *     the DNS header flags.
 *  4. Re-checksum the IP and UDP headers after the swap.
 *
 * No third-party dependency is used: every byte is parsed by hand against the
 * IETF RFC 791 (IPv4), RFC 768 (UDP) and RFC 1035 (DNS) layouts.
 */
internal object DnsPacket {

    private const val IPV4_VERSION_SHIFT = 4
    private const val IPV4_VERSION_VALUE = 4
    private const val PROTO_UDP = 17
    private const val DNS_PORT = 53
    private const val DNS_HEADER_SIZE = 12

    /** Represents a successfully parsed inbound DNS query packet. */
    data class ParsedDnsQuery(
        /** Length, in bytes, of the IPv4 header (including options). */
        val ipHeaderLength: Int,
        /** Offset, from the start of the packet, of the UDP header. */
        val udpHeaderOffset: Int,
        /** Offset, from the start of the packet, of the DNS payload. */
        val dnsOffset: Int,
        /** Length, in bytes, of the DNS payload. */
        val dnsLength: Int,
        /** The fully-qualified, dot-separated lowercase QNAME. */
        val queryName: String,
        /** DNS transaction id (16-bit). */
        val transactionId: Int,
        /** Source IPv4 address (network byte order, 4 bytes). */
        val srcAddr: ByteArray,
        /** Destination IPv4 address (network byte order, 4 bytes). */
        val dstAddr: ByteArray,
        /** Source UDP port. */
        val srcPort: Int,
        /** Destination UDP port. */
        val dstPort: Int,
    )

    /**
     * Quickly extracts the IPv4 destination address (4 bytes, network order)
     * of an IPv4 packet without parsing the upper layers. Returns `null` when
     * the buffer is not a valid IPv4 packet.
     *
     * Used by the VPN service to decide whether a non-DNS packet that landed
     * on the TUN is actually heading to a known DoH endpoint and should be
     * silently dropped.
     */
    fun extractIpv4Destination(packet: ByteArray, length: Int): ByteArray? {
        if (length < 20) return null
        val versionAndIhl = packet[0].toInt() and 0xFF
        if ((versionAndIhl ushr IPV4_VERSION_SHIFT) != IPV4_VERSION_VALUE) return null
        return packet.copyOfRange(16, 20)
    }

    /**
     * Attempts to parse [packet] (length [length]) as an outbound DNS query.
     * Returns `null` if the packet is not IPv4/UDP/53 or is otherwise malformed.
     */
    fun tryParse(packet: ByteArray, length: Int): ParsedDnsQuery? {
        if (length < 28) return null // IPv4(20) + UDP(8) minimum

        val versionAndIhl = packet[0].toInt() and 0xFF
        val version = versionAndIhl ushr IPV4_VERSION_SHIFT
        if (version != IPV4_VERSION_VALUE) return null

        val ihl = versionAndIhl and 0x0F
        val ipHeaderLength = ihl * 4
        if (ipHeaderLength < 20 || ipHeaderLength > length) return null

        val protocol = packet[9].toInt() and 0xFF
        if (protocol != PROTO_UDP) return null

        val srcAddr = packet.copyOfRange(12, 16)
        val dstAddr = packet.copyOfRange(16, 20)

        val udpOffset = ipHeaderLength
        if (udpOffset + 8 > length) return null

        val srcPort = readU16(packet, udpOffset)
        val dstPort = readU16(packet, udpOffset + 2)
        val udpLen = readU16(packet, udpOffset + 4)
        if (udpLen < 8 || udpOffset + udpLen > length) return null
        if (dstPort != DNS_PORT) return null

        val dnsOffset = udpOffset + 8
        val dnsLength = udpLen - 8
        if (dnsLength < DNS_HEADER_SIZE) return null

        val transactionId = readU16(packet, dnsOffset)
        val flags = readU16(packet, dnsOffset + 2)
        // QR bit must be 0 (query), opcode must be 0 (standard query)
        val isResponse = (flags and 0x8000) != 0
        val opcode = (flags ushr 11) and 0x0F
        if (isResponse || opcode != 0) return null

        val qdCount = readU16(packet, dnsOffset + 4)
        if (qdCount < 1) return null

        val qname = readQName(packet, dnsOffset + DNS_HEADER_SIZE, dnsOffset + dnsLength) ?: return null

        return ParsedDnsQuery(
            ipHeaderLength = ipHeaderLength,
            udpHeaderOffset = udpOffset,
            dnsOffset = dnsOffset,
            dnsLength = dnsLength,
            queryName = qname,
            transactionId = transactionId,
            srcAddr = srcAddr,
            dstAddr = dstAddr,
            srcPort = srcPort,
            dstPort = dstPort,
        )
    }

    /**
     * Mutates [packet] in-place so that it becomes a valid NXDOMAIN response
     * to the previously-parsed query. Returns the new total length of the
     * packet (which is always equal to the original length here since we keep
     * only the question section).
     */
    fun writeNxDomainResponse(packet: ByteArray, parsed: ParsedDnsQuery): Int {
        // Swap source & destination IPv4 addresses.
        for (i in 0 until 4) {
            val tmp = packet[12 + i]
            packet[12 + i] = packet[16 + i]
            packet[16 + i] = tmp
        }

        // Swap source & destination UDP ports.
        val udpOff = parsed.udpHeaderOffset
        val srcPortBytes = byteArrayOf(packet[udpOff], packet[udpOff + 1])
        packet[udpOff] = packet[udpOff + 2]
        packet[udpOff + 1] = packet[udpOff + 3]
        packet[udpOff + 2] = srcPortBytes[0]
        packet[udpOff + 3] = srcPortBytes[1]

        // Update DNS flags: QR=1 (response), AA=0, TC=0, RD copied, RA=1, RCODE=3 (NXDOMAIN).
        val dnsOff = parsed.dnsOffset
        val originalFlags = readU16(packet, dnsOff + 2)
        val rd = (originalFlags ushr 8) and 0x01
        val newFlags = 0x8000 or (rd shl 8) or 0x0080 or 0x0003
        writeU16(packet, dnsOff + 2, newFlags)

        // Zero out ANCOUNT, NSCOUNT, ARCOUNT — keep QDCOUNT untouched.
        writeU16(packet, dnsOff + 6, 0)
        writeU16(packet, dnsOff + 8, 0)
        writeU16(packet, dnsOff + 10, 0)

        // Recompute UDP length (header + DNS payload), checksum (set to 0 which is legal for IPv4)
        val newUdpLen = 8 + parsed.dnsLength
        writeU16(packet, udpOff + 4, newUdpLen)
        writeU16(packet, udpOff + 6, 0)

        // Recompute IPv4 total length and header checksum.
        val totalLen = parsed.ipHeaderLength + newUdpLen
        writeU16(packet, 2, totalLen)
        writeU16(packet, 10, 0)
        val ipChecksum = computeChecksum(packet, 0, parsed.ipHeaderLength)
        writeU16(packet, 10, ipChecksum)

        return totalLen
    }

    /**
     * Builds a forwarded UDP DNS response packet from an upstream reply
     * [responsePayload]. The synthesised packet uses the original [parsed]
     * query so the kernel routes it back to the application that asked.
     */
    fun buildForwardedResponse(parsed: ParsedDnsQuery, responsePayload: ByteArray): ByteArray {
        val ipHeaderLen = 20
        val udpHeaderLen = 8
        val totalLen = ipHeaderLen + udpHeaderLen + responsePayload.size
        val out = ByteArray(totalLen)

        // IPv4 header.
        out[0] = ((4 shl 4) or (ipHeaderLen / 4)).toByte()
        out[1] = 0
        writeU16(out, 2, totalLen)
        writeU16(out, 4, 0)            // identification
        writeU16(out, 6, 0x4000)       // flags=DF, fragment offset=0
        out[8] = 64                    // TTL
        out[9] = PROTO_UDP.toByte()
        writeU16(out, 10, 0)           // checksum (filled below)
        // src = original dst, dst = original src (we are responding).
        System.arraycopy(parsed.dstAddr, 0, out, 12, 4)
        System.arraycopy(parsed.srcAddr, 0, out, 16, 4)
        writeU16(out, 10, computeChecksum(out, 0, ipHeaderLen))

        // UDP header.
        writeU16(out, ipHeaderLen, parsed.dstPort)
        writeU16(out, ipHeaderLen + 2, parsed.srcPort)
        writeU16(out, ipHeaderLen + 4, udpHeaderLen + responsePayload.size)
        writeU16(out, ipHeaderLen + 6, 0)

        // DNS payload (already a complete DNS response from the upstream resolver).
        System.arraycopy(responsePayload, 0, out, ipHeaderLen + udpHeaderLen, responsePayload.size)

        return out
    }

    /** Reads an IETF DNS-encoded QNAME starting at [offset]. */
    private fun readQName(packet: ByteArray, offset: Int, end: Int): String? {
        val builder = StringBuilder()
        var cursor = offset
        var safety = 0
        while (cursor < end) {
            if (safety++ > 64) return null
            val len = packet[cursor].toInt() and 0xFF
            cursor += 1
            if (len == 0) {
                return if (builder.isEmpty()) null else builder.toString()
            }
            // Compression pointer (RFC 1035 §4.1.4) — not expected in queries; bail safely.
            if ((len and 0xC0) == 0xC0) return null
            if (cursor + len > end) return null
            if (builder.isNotEmpty()) builder.append('.')
            for (i in 0 until len) {
                builder.append((packet[cursor + i].toInt() and 0xFF).toChar().lowercaseChar())
            }
            cursor += len
        }
        return null
    }

    private fun readU16(buf: ByteArray, offset: Int): Int {
        return ((buf[offset].toInt() and 0xFF) shl 8) or (buf[offset + 1].toInt() and 0xFF)
    }

    private fun writeU16(buf: ByteArray, offset: Int, value: Int) {
        buf[offset] = ((value ushr 8) and 0xFF).toByte()
        buf[offset + 1] = (value and 0xFF).toByte()
    }

    /** Standard 16-bit one's-complement checksum used by both IPv4 and UDP. */
    private fun computeChecksum(buf: ByteArray, offset: Int, length: Int): Int {
        val bb = ByteBuffer.wrap(buf, offset, length).order(ByteOrder.BIG_ENDIAN)
        var sum = 0L
        var remaining = length
        while (remaining > 1) {
            sum += (bb.short.toInt() and 0xFFFF).toLong()
            remaining -= 2
        }
        if (remaining == 1) {
            sum += ((buf[offset + length - 1].toInt() and 0xFF) shl 8).toLong()
        }
        while ((sum ushr 16) != 0L) {
            sum = (sum and 0xFFFFL) + (sum ushr 16)
        }
        return (sum.inv() and 0xFFFFL).toInt()
    }
}
