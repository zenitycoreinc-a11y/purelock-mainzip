package expo.modules.purelockenforcement

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

class BlockedContentActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)

    val reason = intent.getStringExtra(EXTRA_REASON) ?: "Explicit content was blocked."
    val sourceApp = intent.getStringExtra(EXTRA_SOURCE_APP)?.substringAfterLast('.')
      ?.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }
      ?: "another app"

    setContentView(buildContent(reason, sourceApp))
  }

  @Suppress("DEPRECATION")
  override fun onBackPressed() {
    goHome()
  }

  private fun buildContent(reason: String, sourceApp: String): ScrollView {
    val density = resources.displayMetrics.density
    val padding = (24 * density).toInt()

    val root = ScrollView(this).apply {
      setBackgroundColor(Color.parseColor("#0B1220"))
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT,
      )
    }

    val column = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(padding, padding * 2, padding, padding)
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
      )
    }

    column.addView(TextView(this).apply {
      text = "PureLock blocked this content"
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
      gravity = Gravity.CENTER
    })

    column.addView(TextView(this).apply {
      text = "Device-wide protection intercepted content from $sourceApp before it could stay on screen."
      setTextColor(Color.parseColor("#B8C4D9"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      gravity = Gravity.CENTER
      setPadding(0, (16 * density).toInt(), 0, 0)
    })

    column.addView(TextView(this).apply {
      text = reason
      setTextColor(Color.parseColor("#FFB4A8"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      gravity = Gravity.CENTER
      setPadding(0, (20 * density).toInt(), 0, 0)
    })

    column.addView(Button(this).apply {
      text = "Back to Safety"
      setPadding(0, (28 * density).toInt(), 0, 0)
      setOnClickListener { goHome() }
    })

    column.addView(Button(this).apply {
      text = "Open PureLock"
      setOnClickListener { openPureLock() }
    })

    root.addView(column)
    return root
  }

  private fun openPureLock() {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
      ?.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    if (launchIntent != null) {
      startActivity(launchIntent)
    }

    finish()
  }

  private fun goHome() {
    startActivity(
      Intent(Intent.ACTION_MAIN)
        .addCategory(Intent.CATEGORY_HOME)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
    finish()
  }

  companion object {
    const val EXTRA_REASON = "reason"
    const val EXTRA_SOURCE_APP = "sourceApp"
  }
}
