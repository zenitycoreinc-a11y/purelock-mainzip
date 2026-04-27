package expo.modules.purelockenforcement

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import com.purelock.BlocklistRegistry
import com.purelock.PureLockVpnService
import com.purelock.enforcement.EnforcementConfig
import com.purelock.enforcement.NativeEnforcementSettings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PureLockEnforcementModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PureLockEnforcement")

    Events("onStatusChanged", "onDomainBlocked")

    OnCreate {
      val context = appContext.reactContext?.applicationContext
      if (context != null) {
        BlocklistRegistry.initialize(context)
      }
    }

    AsyncFunction("getEnforcementStatus") {
      createStatusSnapshot()
    }

    AsyncFunction("syncEnforcementSettings") { settings: Map<String, Boolean> ->
      val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false
      val saved = EnforcementConfig.saveSettings(
        context,
        NativeEnforcementSettings(
          dnsBlocking = settings["dnsBlocking"] ?: true,
          keywordFiltering = settings["keywordFiltering"] ?: true,
          imageDetection = settings["imageDetection"] ?: true,
          appBlocking = settings["appBlocking"] ?: true,
          safeBrowser = settings["safeBrowser"] ?: true,
        ),
      )

      if (saved) {
        sendEvent("onStatusChanged", createStatusSnapshot())
      }

      saved
    }

    AsyncFunction("openVpnSettings") {
      openSettings(Settings.ACTION_VPN_SETTINGS)
    }

    AsyncFunction("openKeyboardSettings") {
      openSettings(Settings.ACTION_INPUT_METHOD_SETTINGS)
    }

    AsyncFunction("openInputMethodPicker") {
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      val inputMethodManager =
        activity.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
          ?: return@AsyncFunction false

      activity.runOnUiThread {
        inputMethodManager.showInputMethodPicker()
      }

      true
    }

    AsyncFunction("openAccessibilitySettings") {
      openAccessibilitySettings()
    }

    AsyncFunction("startVpnService") {
      val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false

      // Consent must already have been granted via VpnService.prepare() from the
      // host Activity (see the integration guide in the module README).
      if (VpnService.prepare(context) != null) {
        return@AsyncFunction false
      }

      BlocklistRegistry.initialize(context)
      val intent = Intent(context, PureLockVpnService::class.java)
      intent.action = PureLockVpnService.ACTION_START
      if (android.os.Build.VERSION.SDK_INT >= 26) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
      sendEvent("onStatusChanged", createStatusSnapshot())
      true
    }

    AsyncFunction("stopVpnService") {
      val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false
      val intent = Intent(context, PureLockVpnService::class.java)
      intent.action = PureLockVpnService.ACTION_STOP
      context.startService(intent)
      sendEvent("onStatusChanged", createStatusSnapshot())
      true
    }

    // ----------------------------------------------------- Blocklist management

    AsyncFunction("addBlockedDomain") { domain: String ->
      val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false
      BlocklistRegistry.addDomain(context, domain)
    }

    AsyncFunction("removeBlockedDomain") { domain: String ->
      val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false
      BlocklistRegistry.removeDomain(context, domain)
    }

    AsyncFunction("listBlockedDomains") {
      BlocklistRegistry.listUserEntries()
    }

    AsyncFunction("listEffectiveBlocklist") {
      BlocklistRegistry.listEffectiveEntries()
    }

    AsyncFunction("getBlockedAttempts") { limit: Int? ->
      BlocklistRegistry.recentBlocks(limit ?: 50).map {
        mapOf(
          "domain" to it.domain,
          "matchedRule" to it.matchedRule,
          "timestampMs" to it.timestampMs,
          "sourceUid" to it.sourceUid,
        )
      }
    }

    AsyncFunction("getTotalBlockedCount") {
      BlocklistRegistry.totalBlockedCount()
    }

    AsyncFunction("clearBlockedAttempts") {
      BlocklistRegistry.clearLog()
      true
    }

    // ----------------------------------------------------- DoH IP management

    AsyncFunction("addBlockedDohIp") { ip: String ->
      val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false
      BlocklistRegistry.addDohIp(context, ip)
    }

    AsyncFunction("removeBlockedDohIp") { ip: String ->
      val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false
      BlocklistRegistry.removeDohIp(context, ip)
    }

    AsyncFunction("listBlockedDohIps") {
      BlocklistRegistry.listDohIps()
    }

    AsyncFunction("getDohIpDropCount") {
      BlocklistRegistry.totalDohIpDroppedCount()
    }
  }

  private fun createStatusSnapshot(): Map<String, Any> {
    val context = appContext.reactContext?.applicationContext ?: return unsupportedStatus()
    val packageManager = context.packageManager
    val inputMethodManager =
      context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager

    val vpnSettingsIntent =
      Intent(Settings.ACTION_VPN_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val keyboardSettingsIntent =
      Intent(Settings.ACTION_INPUT_METHOD_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    return mapOf(
      "platformSupported" to true,
      "nativeModuleReady" to true,
      "vpnConsentGranted" to (VpnService.prepare(context) == null),
      "vpnSettingsAvailable" to (vpnSettingsIntent.resolveActivity(packageManager) != null),
      "keyboardSettingsAvailable" to
        (keyboardSettingsIntent.resolveActivity(packageManager) != null),
      "inputMethodPickerAvailable" to (inputMethodManager != null),
      "accessibilityServiceEnabled" to isAccessibilityServiceEnabled(context),
      "vpnServiceRunning" to isVpnServiceRunning(context),
      "totalBlockedCount" to BlocklistRegistry.totalBlockedCount(),
    )
  }

  private fun isVpnServiceRunning(context: Context): Boolean {
    val connectivityManager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? android.net.ConnectivityManager
    val networks = connectivityManager?.allNetworks ?: return false
    for (network in networks) {
        val caps = connectivityManager.getNetworkCapabilities(network)
        if (caps != null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_VPN)) {
            return true
        }
    }
    return false
  }

  private fun isAccessibilityServiceEnabled(context: Context): Boolean {
    val expectedComponentName = ComponentName(
      context,
      PureLockAccessibilityService::class.java,
    ).flattenToString()

    val enabledServices = Settings.Secure.getString(
      context.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
    ) ?: return false

    return enabledServices
      .split(':')
      .any { it.equals(expectedComponentName, ignoreCase = true) }
  }

  private fun unsupportedStatus(): Map<String, Any> {
    return mapOf(
      "platformSupported" to false,
      "nativeModuleReady" to false,
      "vpnConsentGranted" to false,
      "vpnSettingsAvailable" to false,
      "keyboardSettingsAvailable" to false,
      "inputMethodPickerAvailable" to false,
      "accessibilityServiceEnabled" to false,
      "vpnServiceRunning" to false,
      "totalBlockedCount" to 0L,
    )
  }

  private fun openAccessibilitySettings(): Boolean {
    val context = appContext.reactContext?.applicationContext ?: return false
    val detailsIntent = Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS")
      .putExtra(
        "android.intent.extra.COMPONENT_NAME",
        ComponentName(context, PureLockAccessibilityService::class.java).flattenToString(),
      )
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    if (detailsIntent.resolveActivity(context.packageManager) != null) {
      context.startActivity(detailsIntent)
      return true
    }

    return openSettings(Settings.ACTION_ACCESSIBILITY_SETTINGS)
  }

  private fun openSettings(action: String): Boolean {
    val context = appContext.reactContext?.applicationContext ?: return false
    val intent = Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    if (intent.resolveActivity(context.packageManager) == null) {
      return false
    }

    context.startActivity(intent)
    return true
  }
}
