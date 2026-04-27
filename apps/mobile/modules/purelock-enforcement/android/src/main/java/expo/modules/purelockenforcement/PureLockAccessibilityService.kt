package expo.modules.purelockenforcement

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.content.Intent
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class PureLockAccessibilityService : AccessibilityService() {
  private var lastBlockedFingerprint: String? = null
  private var lastBlockedAtMs: Long = 0

  override fun onAccessibilityEvent(event: AccessibilityEvent) {
    val packageName = event.packageName?.toString() ?: return
    if (packageName == applicationContext.packageName) {
      return
    }

    val settings = EnforcementConfig.loadSettings(this)

    if (settings.appBlocking && EnforcementConfig.shouldBlockPackage(packageName)) {
      blockContent(
        packageName = packageName,
        reason = "Blocked an app that appears to contain explicit content.",
      )
      return
    }

    if (!EnforcementConfig.isTrackedBrowser(packageName)) {
      return
    }

    if (!settings.keywordFiltering && !settings.dnsBlocking && !settings.safeBrowser) {
      return
    }

    if (
      event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
      event.eventType != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED &&
      event.eventType != AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED
    ) {
      return
    }

    val eventMatch = inspectEventText(
      event = event,
      checkDomains = settings.dnsBlocking,
      checkKeywords = settings.keywordFiltering || settings.safeBrowser,
    )
    if (eventMatch != null) {
      blockContent(packageName, eventMatch)
      return
    }

    val rootNode = rootInActiveWindow ?: return
    val nodeMatch = inspectNodeTree(
      rootNode = rootNode,
      checkDomains = settings.dnsBlocking,
      checkKeywords = settings.keywordFiltering || settings.safeBrowser,
    )

    if (nodeMatch != null) {
      blockContent(packageName, nodeMatch)
    }
  }

  override fun onInterrupt() {
    Log.d(TAG, "PureLock accessibility service interrupted")
  }

  override fun onServiceConnected() {
    super.onServiceConnected()

    serviceInfo = serviceInfo?.apply {
      eventTypes =
        AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or
        AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED or
        AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED
      flags =
        flags or
        AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS or
        AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS or
        AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
      notificationTimeout = 100
    }

    Log.d(TAG, "PureLock accessibility service connected")
  }

  private fun inspectEventText(
    event: AccessibilityEvent,
    checkDomains: Boolean,
    checkKeywords: Boolean,
  ): String? {
    event.text?.forEach { candidate ->
      val match = matchCandidate(candidate?.toString(), checkDomains, checkKeywords)
      if (match != null) {
        return match
      }
    }

    return matchCandidate(
      event.contentDescription?.toString(),
      checkDomains,
      checkKeywords,
    )
  }

  private fun inspectNodeTree(
    rootNode: AccessibilityNodeInfo,
    checkDomains: Boolean,
    checkKeywords: Boolean,
  ): String? {
    val queue = ArrayDeque<AccessibilityNodeInfo>()
    queue.add(rootNode)

    var inspected = 0
    while (queue.isNotEmpty() && inspected < MAX_NODE_VISITS) {
      val node = queue.removeFirst()
      inspected += 1

      val candidates = listOfNotNull(
        node.text?.toString(),
        node.contentDescription?.toString(),
        node.viewIdResourceName,
      )

      candidates.forEach { candidate ->
        val match = matchCandidate(candidate, checkDomains, checkKeywords)
        if (match != null) {
          return match
        }
      }

      for (index in 0 until node.childCount) {
        node.getChild(index)?.let(queue::addLast)
      }
    }

    return null
  }

  private fun matchCandidate(
    candidate: String?,
    checkDomains: Boolean,
    checkKeywords: Boolean,
  ): String? {
    if (candidate.isNullOrBlank()) {
      return null
    }

    if (checkDomains) {
      val matchedDomain = EnforcementConfig.matchBlockedDomain(candidate)
      if (matchedDomain != null) {
        return "Blocked site match: $matchedDomain"
      }
    }

    if (checkKeywords) {
      val matchedKeyword = EnforcementConfig.matchBlockedKeyword(candidate)
      if (matchedKeyword != null) {
        return "Blocked keyword match: $matchedKeyword"
      }
    }

    return null
  }

  private fun blockContent(packageName: String, reason: String) {
    val now = SystemClock.elapsedRealtime()
    val fingerprint = "$packageName|$reason"

    if (
      fingerprint == lastBlockedFingerprint &&
      now - lastBlockedAtMs < BLOCK_THROTTLE_MS
    ) {
      return
    }

    lastBlockedFingerprint = fingerprint
    lastBlockedAtMs = now

    Log.w(TAG, "Blocking explicit content from $packageName: $reason")
    performGlobalAction(GLOBAL_ACTION_HOME)

    startActivity(
      Intent(this, BlockedContentActivity::class.java)
        .putExtra(BlockedContentActivity.EXTRA_SOURCE_APP, packageName)
        .putExtra(BlockedContentActivity.EXTRA_REASON, reason)
        .addFlags(
          Intent.FLAG_ACTIVITY_NEW_TASK or
            Intent.FLAG_ACTIVITY_CLEAR_TOP or
            Intent.FLAG_ACTIVITY_SINGLE_TOP or
            Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS or
            Intent.FLAG_ACTIVITY_NO_ANIMATION,
        ),
    )
  }

  companion object {
    private const val TAG = "PureLockAccessibility"
    private const val BLOCK_THROTTLE_MS = 1500L
    private const val MAX_NODE_VISITS = 140
  }
}
