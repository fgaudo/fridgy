package net.gaudo.fridgy.backbutton

import android.app.Activity
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.window.BackEvent
import android.window.OnBackAnimationCallback
import android.window.OnBackInvokedDispatcher
import androidx.annotation.RequiresApi
import com.facebook.react.ReactActivity
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.module.annotations.ReactModule
import net.gaudo.fridgy.specs.NativeBackButtonSpec

/**
 * The back button, held by JavaScript (`src/infrastructure/back-button`). From Android 16 a held button has a callback
 * of the app's on the activity in front, and a released one has none, so that Android previews the way out of the app
 * (`docs/motion.md`, "Android's predictive back"). The held button's callback tells its gesture to the previews of the
 * page (`BackPreviewView`).
 */
@ReactModule(name = BackButtonModule.NAME)
class BackButtonModule(context: ReactApplicationContext) : NativeBackButtonSpec(context) {
  // Both are read and written on the main thread only.
  private var isHeld = false
  private var registered: Registered? = null

  private class Registered(val activity: Activity, val callback: OnBackAnimationCallback)

  // A callback is its window's. An activity that Android recreates (a change of the theme) has another window: the
  // held button registers on it once it is in front.
  private val host = object : LifecycleEventListener {
    override fun onHostResume() = sync()

    override fun onHostPause() {}

    override fun onHostDestroy() = unregister()
  }

  override fun getName(): String = NAME

  override fun initialize() {
    super.initialize()
    reactApplicationContext.addLifecycleEventListener(host)
  }

  override fun invalidate() {
    reactApplicationContext.removeLifecycleEventListener(host)
    UiThreadUtil.runOnUiThread {
      isHeld = false
      unregister()
    }
    super.invalidate()
  }

  override fun hold() {
    UiThreadUtil.runOnUiThread {
      isHeld = true
      sync()
    }
  }

  override fun release() {
    UiThreadUtil.runOnUiThread {
      isHeld = false
      sync()
    }
  }

  private fun sync() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.BAKLAVA) return
    val activity = if (isHeld) reactApplicationContext.currentActivity else null
    if (registered?.activity === activity) return
    unregister()
    if (activity != null) register(activity as ReactActivity)
  }

  @RequiresApi(Build.VERSION_CODES.BAKLAVA)
  private fun register(activity: ReactActivity) {
    val callback = object : OnBackAnimationCallback {
      // The previews in the window as the gesture starts. One drawn later previews the next.
      private var previews = emptyList<BackPreviewView>()

      override fun onBackStarted(event: BackEvent) {
        previews = buildList { collectPreviews(activity.window.decorView) }
        previews.forEach { it.started(event) }
      }

      override fun onBackProgressed(event: BackEvent) {
        previews.forEach { it.progressed(event) }
      }

      override fun onBackCancelled() {
        previews.forEach { it.cancelled() }
        previews = emptyList()
      }

      // React Native's own callback did the same: the press goes to `hardwareBackPress`.
      override fun onBackInvoked() {
        previews.forEach { it.invoked() }
        previews = emptyList()
        activity.reactActivityDelegate.onBackPressed()
      }
    }
    activity.onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, callback)
    registered = Registered(activity, callback)
  }

  private fun unregister() {
    val registered = registered ?: return
    this.registered = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA) {
      registered.activity.onBackInvokedDispatcher.unregisterOnBackInvokedCallback(registered.callback)
    }
  }

  companion object {
    const val NAME = "BackButton"

    private fun MutableList<BackPreviewView>.collectPreviews(view: View) {
      if (view is BackPreviewView) add(view)
      if (view is ViewGroup) for (index in 0 until view.childCount) collectPreviews(view.getChildAt(index))
    }
  }
}
