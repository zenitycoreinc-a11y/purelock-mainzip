package expo.modules.purelockenforcement

import android.content.Context
import java.util.Locale

data class NativeEnforcementSettings(
  val dnsBlocking: Boolean,
  val keywordFiltering: Boolean,
  val imageDetection: Boolean,
  val appBlocking: Boolean,
  val safeBrowser: Boolean,
)

object EnforcementConfig {
  private const val PREFS_NAME = "purelock_enforcement"
  private const val KEY_DNS_BLOCKING = "dnsBlocking"
  private const val KEY_KEYWORD_FILTERING = "keywordFiltering"
  private const val KEY_IMAGE_DETECTION = "imageDetection"
  private const val KEY_APP_BLOCKING = "appBlocking"
  private const val KEY_SAFE_BROWSER = "safeBrowser"

  val browserPackages = setOf(
    "com.android.chrome",
    "org.mozilla.firefox",
    "org.mozilla.focus",
    "com.sec.android.app.sbrowser",
    "com.google.android.googlequicksearchbox",
    "com.microsoft.emmx",
    "com.brave.browser",
    "com.duckduckgo.mobile.android",
    "com.opera.browser",
    "com.opera.mini.native",
    "com.kiwibrowser.browser",
    "com.vivaldi.browser",
    "org.ecosia.android",
    "com.microsoft.bing",
  )

  private val knownAdultAppPackages = setOf(
    "com.nutaku.android",
    "com.miKandi.C",
    "com.onlyfans.app",
    "com.fansly.app",
  )

  internal val blockedDomainFragments = setOf(
    "pornhub",
    "xvideos",
    "xnxx",
    "redtube",
    "youporn",
    "xhamster",
    "tube8",
    "brazzers",
    "bangbros",
    "onlyfans",
    "chaturbate",
    "cam4",
    "stripchat",
    "livejasmin",
    "adultfriendfinder",
    "spankbang",
    "motherless",
    "eporner",
    "twistys",
    "teamskeet",
    "digitalplayground",
    "blacked",
    "vixen",
    "mofos",
    "naughtyamerica",
    "kink",
    "sex.com",
    "adult.com",
    "escort.com",
    "eros.com",
    "slixa.com",
    "tryst.link",
  )

  private val blockedKeywords = setOf(
    "porn",
    "pornography",
    "porno",
    "xxx",
    "sex video",
    "sex videos",
    "sextape",
    "nude",
    "naked",
    "nudity",
    "adult content",
    "adult video",
    "erotic",
    "erotica",
    "hentai",
    "anime porn",
    "escort",
    "escorts",
    "call girl",
    "strip club",
    "stripper",
    "camgirl",
    "cam show",
    "webcam sex",
    "masturbation",
    "masturbate",
    "orgasm",
    "ejaculation",
    "blowjob",
    "handjob",
    "anal sex",
    "threesome",
    "orgy",
    "gangbang",
    "fetish porn",
    "bondage porn",
    "onlyfans",
    "fansly",
    "free porn",
    "watch porn",
    "download porn",
    "girls naked",
    "women naked",
    "teen porn",
    "milf porn",
    "gay porn",
    "lesbian porn",
    "trans porn",
    "amateur porn",
    "incest porn",
    "creampie",
    "cumshot",
    "deep throat",
    "big dick",
    "pussy",
    "boobs",
    "tits",
    "sex scene",
    "sexual content",
    "sexting",
    "send nudes",
    "pornstar",
    "hookup sites",
    "adult hookup",
    "sex hookup",
    "sugar daddy",
    "sex worker",
    "lewd",
    "obscene",
    "cybersex",
    "phone sex",
    "hardcore porn",
    "pornographic",
    "deepfake porn",
    "ai porn",
    "ai nude",
  )

  private val highRiskPatterns = listOf(
    Regex("""\bsexy\s+p"""),
    Regex("""\bhot\s+n"""),
    Regex("""\bnaked\s+g"""),
    Regex("""\bwatch\s+s"""),
    Regex("""\bfree\s+p"""),
    Regex("""\b(w+)porn"""),
    Regex("""\b(p+)orn"""),
  )

  fun loadSettings(context: Context): NativeEnforcementSettings {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    return NativeEnforcementSettings(
      dnsBlocking = prefs.getBoolean(KEY_DNS_BLOCKING, true),
      keywordFiltering = prefs.getBoolean(KEY_KEYWORD_FILTERING, true),
      imageDetection = prefs.getBoolean(KEY_IMAGE_DETECTION, true),
      appBlocking = prefs.getBoolean(KEY_APP_BLOCKING, true),
      safeBrowser = prefs.getBoolean(KEY_SAFE_BROWSER, true),
    )
  }

  fun saveSettings(context: Context, settings: NativeEnforcementSettings): Boolean {
    return context
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_DNS_BLOCKING, settings.dnsBlocking)
      .putBoolean(KEY_KEYWORD_FILTERING, settings.keywordFiltering)
      .putBoolean(KEY_IMAGE_DETECTION, settings.imageDetection)
      .putBoolean(KEY_APP_BLOCKING, settings.appBlocking)
      .putBoolean(KEY_SAFE_BROWSER, settings.safeBrowser)
      .commit()
  }

  fun isTrackedBrowser(packageName: String): Boolean {
    return browserPackages.contains(packageName)
  }

  fun shouldBlockPackage(packageName: String): Boolean {
    if (knownAdultAppPackages.contains(packageName)) {
      return true
    }

    val normalizedPackage = compactForMatch(packageName)
    return listOf("porn", "sex", "xxx", "hentai", "escort", "onlyfans", "camgirl")
      .any { normalizedPackage.contains(it) }
  }

  fun matchBlockedDomain(text: String?): String? {
    val lower = text?.lowercase(Locale.US)?.trim() ?: return null
    if (lower.isBlank()) {
      return null
    }

    val normalized = compactForMatch(lower)
    return blockedDomainFragments.firstOrNull { fragment ->
      lower.contains(fragment) || normalized.contains(compactForMatch(fragment))
    }
  }

  fun matchBlockedKeyword(text: String?): String? {
    val lower = text?.lowercase(Locale.US)?.trim() ?: return null
    if (lower.isBlank()) {
      return null
    }

    val normalized = normalizeForIntent(lower)
    val compact = compactForMatch(lower)
    if (highRiskPatterns.any { it.containsMatchIn(normalized) }) {
      return "high-risk intent"
    }

    return blockedKeywords.firstOrNull { keyword ->
      lower.contains(keyword) ||
        normalized.contains(normalizeForIntent(keyword)) ||
        compact.contains(compactForMatch(keyword))
    }
  }

  private fun normalizeForIntent(input: String): String {
    return input
      .lowercase(Locale.US)
      .replace("0", "o")
      .replace("1", "l")
      .replace("3", "e")
      .replace("4", "a")
      .replace("5", "s")
      .replace("7", "t")
      .replace("@", "a")
      .replace("!", "i")
      .replace(Regex("""[*_.\-:/?=&%+#]+"""), " ")
      .replace(Regex("""\s+"""), " ")
      .trim()
  }

  private fun compactForMatch(input: String): String {
    return normalizeForIntent(input)
      .replace(Regex("""[*_.\-\s:/?=&%+#]+"""), "")
  }
}
