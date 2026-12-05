package net.gaudo.fridgy.backbutton

import android.content.Context
import android.graphics.Canvas
import android.graphics.Path
import com.facebook.react.uimanager.PixelUtil.dpToPx
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sign

/**
 * The page's surface, which shrinks as a back gesture previews its leaving. Released, it holds where it stands: the
 * page's exit, on the element around it, takes it from there.
 */
class BackPreviewSurfaceView(context: Context) : BackPreviewView(context) {
  /** The corners' radius at the gesture's end, in pixels. */
  var cornerRadius = 0f
    set(value) {
      field = value
      invalidate()
    }

  override val release: Motion? = null

  private val outline = Path()

  override fun dispatchDraw(canvas: Canvas) {
    if (progress == 0f && travel == 0f) {
      super.dispatchDraw(canvas)
      return
    }
    // `MaterialMainContainerBackHelper`'s numbers: 8dp from the edge, and at most 24dp toward the finger's travel.
    val width = width.toFloat()
    val height = height.toFloat()
    val scale = 1f - (1f - MIN_SCALE) * progress
    val shiftX = max(0f, (width - MIN_SCALE * width) / 2 - EDGE_GAP.dpToPx()) * progress * edge
    val maxShiftY = min(max(0f, (height - scale * height) / 2 - EDGE_GAP.dpToPx()), MAX_SHIFT_Y.dpToPx())
    val shiftY = maxShiftY * abs(travel) * sign(travel)
    // The canvas is scaled: the radius drawn is the one asked for.
    val radius = cornerRadius * progress / scale
    val saved = canvas.save()
    canvas.translate(shiftX, shiftY)
    canvas.scale(scale, scale, width / 2, height / 2)
    outline.rewind()
    outline.addRoundRect(0f, 0f, width, height, radius, radius, Path.Direction.CW)
    canvas.clipPath(outline)
    super.dispatchDraw(canvas)
    canvas.restoreToCount(saved)
  }

  private companion object {
    const val MIN_SCALE = 0.9f
    const val EDGE_GAP = 8f
    const val MAX_SHIFT_Y = 24f
  }
}
