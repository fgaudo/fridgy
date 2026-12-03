package net.gaudo.fridgy.longpress

import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.ViewConfiguration
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import net.gaudo.fridgy.specs.NativeLongPressSpec

/**
 * How long a press is held before it is a long press: Android's "Touch & hold delay", which accessibility settings
 * change. React Native and Gesture Handler time a long press with constants of their own instead.
 */
@ReactModule(name = LongPressModule.NAME)
class LongPressModule(context: ReactApplicationContext) : NativeLongPressSpec(context) {
  private val resolver = context.contentResolver
  private val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
    override fun onChange(selfChange: Boolean) {
      emitOnDelayChanged(delay().toDouble())
    }
  }

  override fun getName(): String = NAME

  override fun initialize() {
    super.initialize()
    resolver.registerContentObserver(Settings.Secure.getUriFor(SETTING), false, observer)
  }

  override fun invalidate() {
    resolver.unregisterContentObserver(observer)
    super.invalidate()
  }

  override fun getDelay(): Double = delay().toDouble()

  // The setting itself, not `ViewConfiguration`: the process learns of a change later than its observer, and would
  // tell the old value. Unset, it is the platform's default, which `ViewConfiguration` gives. The setting's screen
  // always writes a value. Deleted while the app runs, which only `adb` does, the old value stands until a restart.
  private fun delay(): Int =
    Settings.Secure.getInt(resolver, SETTING, ViewConfiguration.getLongPressTimeout())

  companion object {
    const val NAME = "LongPress"
    // `Settings.Secure.LONG_PRESS_TIMEOUT`, which the SDK hides.
    private const val SETTING = "long_press_timeout"
  }
}
