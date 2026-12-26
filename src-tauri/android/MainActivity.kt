package com.lod.manager

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
  private val prefs by lazy { getSharedPreferences("lod_ui_prefs", Context.MODE_PRIVATE) }

  override fun onCreate(savedInstanceState: Bundle?) {
    val isLight = isAppLightTheme()
    enableEdgeToEdge(
      statusBarStyle = if (isLight) {
        SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
      } else {
        SystemBarStyle.dark(Color.TRANSPARENT)
      },
      navigationBarStyle = if (isLight) {
        SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
      } else {
        SystemBarStyle.dark(Color.TRANSPARENT)
      }
    )
    super.onCreate(savedInstanceState)
    applySystemBarTheme(isLight)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(object {
      @JavascriptInterface
      fun setTheme(theme: String) {
        val isLight = when (theme) {
          "light" -> {
            prefs.edit().putString("theme", "light").apply()
            true
          }
          "dark" -> {
            prefs.edit().putString("theme", "dark").apply()
            false
          }
          else -> {
            prefs.edit().remove("theme").apply()
            isAppLightTheme()
          }
        }
        runOnUiThread { applySystemBarTheme(isLight) }
      }
    }, "AndroidThemeBridge")
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    if (prefs.getString("theme", null) == null) {
      val nightMask = newConfig.uiMode and Configuration.UI_MODE_NIGHT_MASK
      applySystemBarTheme(nightMask != Configuration.UI_MODE_NIGHT_YES)
    }
  }

  private fun isAppLightTheme(): Boolean {
    val saved = prefs.getString("theme", null)
    if (saved == "light") return true
    if (saved == "dark") return false
    val nightMask = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
    return nightMask != Configuration.UI_MODE_NIGHT_YES
  }

  private fun applySystemBarTheme(isLight: Boolean) {
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.isAppearanceLightStatusBars = isLight
    controller.isAppearanceLightNavigationBars = isLight
  }
}
