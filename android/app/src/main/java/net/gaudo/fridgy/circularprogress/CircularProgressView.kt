package net.gaudo.fridgy.circularprogress

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.view.View

/**
 * Material's determinate circular progress indicator, inside the view's frame. A plain view drawn on the GPU: a ring
 * in SVG costs a bitmap drawn by the CPU for every row of Home that nears the screen (`docs/motion.md`).
 */
class CircularProgressView(context: Context) : View(context) {
  private val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }

  private val indicator = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
  }

  private val circle = RectF()

  var progress = 0f
    set(value) {
      field = value.coerceIn(0f, 1f)
      invalidate()
    }

  var indicatorColor: Int
    get() = indicator.color
    set(value) {
      indicator.color = value
      invalidate()
    }

  var trackColor: Int
    get() = track.color
    set(value) {
      track.color = value
      invalidate()
    }

  /** The stroke's width, in pixels. */
  var thickness = 0f
    set(value) {
      field = value
      track.strokeWidth = value
      indicator.strokeWidth = value
      invalidate()
    }

  override fun onDraw(canvas: Canvas) {
    val inset = thickness / 2
    circle.set(inset, inset, width - inset, height - inset)
    canvas.drawOval(circle, track)
    // At 0, Material's indicator is its track alone, with no cap.
    if (progress > 0f) canvas.drawArc(circle, -90f, 360f * progress, false, indicator)
  }
}
