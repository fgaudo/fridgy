package net.gaudo.fridgy.backbutton

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import androidx.core.graphics.ColorUtils
import kotlin.math.roundToInt

/** The layer of the pages, under them: a scrim that darkens what it covers as a back gesture previews a page leaving. */
class BackPreviewScrimView(context: Context) : BackPreviewView(context) {
  var color = Color.TRANSPARENT
    set(value) {
      field = value
      invalidate()
    }

  /** The scrim's opacity at the gesture's end, from 0 to 1. */
  var opacity = 0f
    set(value) {
      field = value
      invalidate()
    }

  /** Released, the scrim fades out by the page's exit. */
  var leave = Motion(0, LINEAR)

  override val release: Motion
    get() = leave

  override fun dispatchDraw(canvas: Canvas) {
    if (progress > 0f) {
      val alpha = (Color.alpha(color) * opacity * progress).roundToInt()
      canvas.drawColor(ColorUtils.setAlphaComponent(color, alpha))
    }
    super.dispatchDraw(canvas)
  }
}
