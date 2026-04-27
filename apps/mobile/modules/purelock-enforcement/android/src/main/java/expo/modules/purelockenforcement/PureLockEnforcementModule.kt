package expo.modules.purelockenforcement

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import com.purelock.PureLockAccessibilityService
import com.purelock.enforcement.EnforcementConfig
import com.purelock.enforcement.NativeEnforcementSettings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PureLockEnforcementModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PureLockEnforcement")

    Events("onStatusChanged")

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
      
      // Check if we already have permission. If not, don't try to start.
      // The UI should call VpnService.prepare(context) via openVpnSettings first.
      if (VpnService.prepare(context) != null) {
          return@AsyncFunction false
      }

      val intent = Intent(context, Class.forName("com.purelock.PureLockVpnService"))
      context.startService(intent)
      true
    }

    AsyncFunction("stopVpnService") {
      val context = appContext.reactContext?.applicationContext ?: return@AsyncFunction false
      val intent = Intent(context, Class.forName("com.purelock.PureLockVpnService"))
      intent.action = "STOP"
      context.startService(intent)
      true
    }
  }

  private fun createStatusSnapshot(): Map<String, Boolean> {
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

  private fun unsupportedStatus(): Map<String, Boolean> {
    return mapOf(
      "platformSupported" to false,
      "nativeModuleReady" to false,
      "vpnConsentGranted" to false,
      "vpnSettingsAvailable" to false,
      "keyboardSettingsAvailable" to false,
      "inputMethodPickerAvailable" to false,
      "accessibilityServiceEnabled" to false,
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
