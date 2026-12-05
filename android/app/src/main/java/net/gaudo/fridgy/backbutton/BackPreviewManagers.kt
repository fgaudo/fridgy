package net.gaudo.fridgy.backbutton

import android.graphics.Color
import android.view.animation.PathInterpolator
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.PixelUtil.dpToPx
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.views.view.ReactViewGroup
import com.facebook.react.views.view.ReactViewManager

// The views are React Native's own views, with their props (`pointerEvents` among them), which `ReactViewManager`
// sets through its annotations: a manager of codegen's interface would set only `BaseViewManager`'s.

/** What both previews take (`src/material/back-preview.tsx`). */
abstract class BackPreviewManager : ReactViewManager() {
  @ReactProp(name = "previews")
  fun setPreviews(view: ReactViewGroup, value: Boolean) {
    (view as BackPreviewView).previews = value
  }

  @ReactProp(name = "restDuration")
  fun setRestDuration(view: ReactViewGroup, value: Int) {
    val preview = view as BackPreviewView
    preview.rest = Motion(value.toLong(), preview.rest.easing)
  }

  @ReactProp(name = "restEasing")
  fun setRestEasing(view: ReactViewGroup, value: ReadableArray?) {
    val preview = view as BackPreviewView
    preview.rest = Motion(preview.rest.duration, curveOf(value))
  }

  protected companion object {
    /** A cubic Bézier's control points, as Material's tokens give them. */
    fun curveOf(points: ReadableArray?) =
      if (points == null || points.size() != 4) {
        BackPreviewView.LINEAR
      } else {
        PathInterpolator(
          points.getDouble(0).toFloat(),
          points.getDouble(1).toFloat(),
          points.getDouble(2).toFloat(),
          points.getDouble(3).toFloat(),
        )
      }
  }
}

@ReactModule(name = BackPreviewSurfaceManager.NAME)
class BackPreviewSurfaceManager : BackPreviewManager() {
  override fun getName(): String = NAME

  override fun createViewInstance(context: ThemedReactContext): ReactViewGroup = BackPreviewSurfaceView(context)

  @ReactProp(name = "cornerRadius")
  fun setCornerRadius(view: ReactViewGroup, value: Float) {
    (view as BackPreviewSurfaceView).cornerRadius = value.dpToPx()
  }

  companion object {
    const val NAME = "BackPreviewSurface"
  }
}

@ReactModule(name = BackPreviewScrimManager.NAME)
class BackPreviewScrimManager : BackPreviewManager() {
  override fun getName(): String = NAME

  override fun createViewInstance(context: ThemedReactContext): ReactViewGroup = BackPreviewScrimView(context)

  @ReactProp(name = "scrimColor", customType = "Color")
  fun setScrimColor(view: ReactViewGroup, value: Int?) {
    (view as BackPreviewScrimView).color = value ?: Color.TRANSPARENT
  }

  @ReactProp(name = "scrimOpacity")
  fun setScrimOpacity(view: ReactViewGroup, value: Float) {
    (view as BackPreviewScrimView).opacity = value
  }

  @ReactProp(name = "leaveDuration")
  fun setLeaveDuration(view: ReactViewGroup, value: Int) {
    val scrim = view as BackPreviewScrimView
    scrim.leave = Motion(value.toLong(), scrim.leave.easing)
  }

  @ReactProp(name = "leaveEasing")
  fun setLeaveEasing(view: ReactViewGroup, value: ReadableArray?) {
    val scrim = view as BackPreviewScrimView
    scrim.leave = Motion(scrim.leave.duration, curveOf(value))
  }

  companion object {
    const val NAME = "BackPreviewScrim"
  }
}
