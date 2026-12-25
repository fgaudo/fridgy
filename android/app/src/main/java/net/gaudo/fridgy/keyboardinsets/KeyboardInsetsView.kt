package net.gaudo.fridgy.keyboardinsets

import android.view.View
import android.view.ViewTreeObserver
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.PixelUtil.pxToDp
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event

/**
 * Tells how far the keyboard covers the window's bottom, and draws nothing. The window's own inset is read before
 * each frame, and told when it is not the one told last: no change is missed, whether Android animates it or not. A
 * view made anew, as an activity recreated gives, tells the inset it finds.
 *
 * Android gives the window the inset of the end of the keyboard's motion before the motion starts.
 */
class KeyboardInsetsView(private val context: ThemedReactContext) :
  View(context), ViewTreeObserver.OnPreDrawListener {
  /** In pixels; null until the first is told. */
  private var told: Int? = null

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    viewTreeObserver.addOnPreDrawListener(this)
  }

  override fun onDetachedFromWindow() {
    viewTreeObserver.removeOnPreDrawListener(this)
    super.onDetachedFromWindow()
  }

  override fun onPreDraw(): Boolean {
    val inset = ViewCompat.getRootWindowInsets(this)?.getInsets(WindowInsetsCompat.Type.ime())?.bottom
    if (inset != null && inset != told) {
      told = inset
      UIManagerHelper.getEventDispatcher(context)
        ?.dispatchEvent(InsetChangeEvent(UIManagerHelper.getSurfaceId(context), id, inset.pxToDp()))
    }
    return true
  }
}

/** `onInsetChange`, with the inset in dp. */
class InsetChangeEvent(surfaceId: Int, viewId: Int, private val inset: Float) :
  Event<InsetChangeEvent>(surfaceId, viewId) {
  override fun getEventName(): String = NAME

  override fun getEventData(): WritableMap = Arguments.createMap().apply { putDouble("inset", inset.toDouble()) }

  companion object {
    const val NAME = "topInsetChange"
  }
}
