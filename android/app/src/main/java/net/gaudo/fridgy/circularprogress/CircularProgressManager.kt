package net.gaudo.fridgy.circularprogress

import android.graphics.Color
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.PixelUtil.dpToPx
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.viewmanagers.CircularProgressManagerDelegate
import com.facebook.react.viewmanagers.CircularProgressManagerInterface

@ReactModule(name = CircularProgressManager.NAME)
class CircularProgressManager :
  SimpleViewManager<CircularProgressView>(),
  CircularProgressManagerInterface<CircularProgressView> {
  private val delegate = CircularProgressManagerDelegate(this)

  override fun getDelegate(): ViewManagerDelegate<CircularProgressView> = delegate

  override fun getName(): String = NAME

  override fun createViewInstance(context: ThemedReactContext): CircularProgressView = CircularProgressView(context)

  override fun setProgress(view: CircularProgressView, value: Float) {
    view.progress = value
  }

  override fun setIndicatorColor(view: CircularProgressView, value: Int?) {
    view.indicatorColor = value ?: Color.TRANSPARENT
  }

  override fun setTrackColor(view: CircularProgressView, value: Int?) {
    view.trackColor = value ?: Color.TRANSPARENT
  }

  override fun setThickness(view: CircularProgressView, value: Float) {
    view.thickness = value.dpToPx()
  }

  companion object {
    const val NAME = "CircularProgress"
  }
}
