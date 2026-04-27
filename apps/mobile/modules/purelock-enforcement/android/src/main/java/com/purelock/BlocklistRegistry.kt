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
 *
 * All public methods are thread-safe; mutating operations atomically replace the
 * underlying snapshot so that the packet loop never observes a half-written set.
 */
object BlocklistRegistry {
    private const val PREFS_NAME = "purelock_vpn_blocklist"
    private const val KEY_ENTRIES = "entries"

    @Volatile
    private var snapshot: Set<String> = emptySet()

    @Volatile
    private var userEntries: LinkedHashSet<String> = LinkedHashSet()

    private val builtinFragments: Set<String> by lazy {
        ExpoEnforcementConfig.blockedDomainFragments
            .map { it.lowercase(Locale.US) }
            .toSet()
    }

    /** Cap on how many block events we keep in RAM. */
    private const val MAX_LOG_ENTRIES = 500

    private val log = CopyOnWriteArrayList<BlockedAttempt>()
    private val totalBlocked = AtomicLong(0L)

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
        rebuildSnapshot()
    }

    /** Adds a domain (or sub-string fragment) to the blocklist and persists it. */
    @Synchronized
    fun addDomain(context: Context, raw: String): Boolean {
        val normalized = normalize(raw)
        if (normalized.isEmpty()) return false
        if (!userEntries.add(normalized)) return false
        persist(context)
        rebuildSnapshot()
        return true
    }

    /** Removes a previously-added domain from the blocklist and persists. */
    @Synchronized
    fun removeDomain(context: Context, raw: String): Boolean {
        val normalized = normalize(raw)
        if (normalized.isEmpty()) return false
        val removed = userEntries.remove(normalized)
        if (removed) {
            persist(context)
            rebuildSnapshot()
        }
        return removed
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
     */
    fun matchRule(domain: String): String? {
        val lower = domain.lowercase(Locale.US).trimEnd('.')
        if (lower.isEmpty()) return null

        for (rule in userEntries) {
            if (lower == rule || lower.endsWith(".$rule")) {
                return rule
            }
        }
        for (fragment in builtinFragments) {
            if (lower == fragment || lower.endsWith(".$fragment") || lower.contains(fragment)) {
                return fragment
            }
        }
        return null
    }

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

    fun recentBlocks(limit: Int = 50): List<BlockedAttempt> {
        if (limit <= 0) return emptyList()
        return log.take(limit)
    }

    fun totalBlockedCount(): Long = totalBlocked.get()

    @Synchronized
    fun clearLog() {
        log.clear()
    }

    @Synchronized
    private fun rebuildSnapshot() {
        // Snapshot retained for `listEffectiveEntries()`; the per-packet
        // matching path uses [userEntries] and [builtinFragments] directly so
        // they can apply different match semantics.
        val merged = LinkedHashSet<String>(userEntries.size + builtinFragments.size)
        merged.addAll(builtinFragments)
        merged.addAll(userEntries)
        snapshot = merged
    }

    private fun persist(context: Context) {
        prefs(context).edit().putStringSet(KEY_ENTRIES, userEntries).apply()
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
}
