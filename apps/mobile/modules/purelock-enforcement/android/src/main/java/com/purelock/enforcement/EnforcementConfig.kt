package com.purelock.enforcement

import android.content.Context

data class NativeEnforcementSettings(
    val dnsBlocking: Boolean = true,
    val keywordFiltering: Boolean = true,
    val imageDetection: Boolean = true,
    val appBlocking: Boolean = true,
    val safeBrowser: Boolean = true
)

object EnforcementConfig {
    private const val PREFS_NAME = "purelock_enforcement_prefs"
    
    fun saveSettings(context: Context, settings: NativeEnforcementSettings): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.edit().apply {
            putBoolean("dnsBlocking", settings.dnsBlocking)
            putBoolean("keywordFiltering", settings.keywordFiltering)
            putBoolean("imageDetection", settings.imageDetection)
            putBoolean("appBlocking", settings.appBlocking)
            putBoolean("safeBrowser", settings.safeBrowser)
        }.commit()
    }

    fun getSettings(context: Context): NativeEnforcementSettings {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return NativeEnforcementSettings(
            dnsBlocking = prefs.getBoolean("dnsBlocking", true),
            keywordFiltering = prefs.getBoolean("keywordFiltering", true),
            imageDetection = prefs.getBoolean("imageDetection", true),
            appBlocking = prefs.getBoolean("appBlocking", true),
            safeBrowser = prefs.getBoolean("safeBrowser", true)
        )
    }
}
