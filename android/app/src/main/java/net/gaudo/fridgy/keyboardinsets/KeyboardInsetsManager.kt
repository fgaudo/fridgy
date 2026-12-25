package net.gaudo.fridgy.keyboardinsets

import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.viewmanagers.KeyboardInsetsManagerDelegate
import com.facebook.react.viewmanagers.KeyboardInsetsManagerInterface

@ReactModule(name = KeyboardInsetsManager.NAME)
class KeyboardInsetsManager :
  SimpleViewManager<KeyboardInsetsView>(),
  KeyboardInsetsManagerInterface<KeyboardInsetsView> {
  private val delegate = KeyboardInsetsManagerDelegate(this)

  override fun getDelegate(): ViewManagerDelegate<KeyboardInsetsView> = delegate

  override fun getName(): String = NAME

  override fun createViewInstance(context: ThemedReactContext): KeyboardInsetsView = KeyboardInsetsView(context)

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
    mapOf(InsetChangeEvent.NAME to mapOf("registrationName" to "onInsetChange"))

  companion object {
    const val NAME = "KeyboardInsets"
  }
}
