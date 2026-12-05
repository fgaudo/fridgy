package net.gaudo.fridgy.backbutton

import android.animation.ValueAnimator
import android.content.Context
import android.os.Build
import android.view.animation.Interpolator
import android.view.animation.PathInterpolator
import android.window.BackEvent
import androidx.annotation.RequiresApi
import com.facebook.react.views.view.ReactViewGroup

/** A duration in ms and its curve. */
class Motion(val duration: Long, val easing: Interpolator)

/**
 * A view that previews Android's back gesture while `previews` is true, told the gesture by the held button's callback
 * (`BackButtonModule`). It draws the preview on its own canvas, and sets no property that React Native or Reanimated
 * set (`docs/motion.md`, "Android's predictive back").
 */
abstract class BackPreviewView(context: Context) : ReactViewGroup(context) {
  /** Whether a gesture previews the page's leaving. Turned false, the preview goes back to rest. */
  var previews = false
    set(value) {
      field = value
      if (value) return
      isFollowing = false
      // A release's own motion is left to end.
      if (animator?.isRunning != true) settle(rest)
    }

  var rest = Motion(0, LINEAR)

  /** How the preview goes once the gesture is released, or null to hold where it stands. */
  protected abstract val release: Motion?

  /** The gesture's progress, eased as Android eases its own previews. */
  protected var progress = 0f
    private set

  /** The finger's vertical travel since the gesture started, over the view's height. */
  protected var travel = 0f
    private set

  /** 1 for a swipe from the left edge, -1 from the right, 0 for a held button. */
  protected var edge = 0f
    private set

  private var isFollowing = false
  private var startY = 0f
  private var animator: ValueAnimator? = null

  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  internal fun started(event: BackEvent) {
    if (!previews) return
    animator?.cancel()
    isFollowing = true
    edge = when (event.swipeEdge) {
      BackEvent.EDGE_LEFT -> 1f
      BackEvent.EDGE_RIGHT -> -1f
      else -> 0f
    }
    startY = event.touchY
    follow(event)
  }

  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  internal fun progressed(event: BackEvent) {
    if (isFollowing) follow(event)
  }

  // Android has already brought the progress down to 0.
  internal fun cancelled() {
    if (!isFollowing) return
    isFollowing = false
    show(0f, 0f)
  }

  internal fun invoked() {
    if (!isFollowing) return
    isFollowing = false
    release?.let(::settle)
  }

  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private fun follow(event: BackEvent) {
    val travel = if (height > 0) (event.touchY - startY) / height else 0f
    show(PROGRESS.getInterpolation(event.progress), travel.coerceIn(-1f, 1f))
  }

  // Android's animator scale applies: with "Remove animations" it ends at once.
  private fun settle(motion: Motion) {
    if (progress == 0f && travel == 0f) return
    val fromProgress = progress
    val fromTravel = travel
    animator?.cancel()
    animator = ValueAnimator.ofFloat(1f, 0f).apply {
      duration = motion.duration
      interpolator = motion.easing
      addUpdateListener {
        val left = it.animatedValue as Float
        show(fromProgress * left, fromTravel * left)
      }
      start()
    }
  }

  private fun show(progress: Float, travel: Float) {
    this.progress = progress
    this.travel = travel
    invalidate()
  }

  companion object {
    val LINEAR = PathInterpolator(0f, 0f, 1f, 1f)

    // The curve of Android's own previews (`MaterialBackAnimationHelper`).
    private val PROGRESS = PathInterpolator(0.1f, 0.1f, 0f, 1f)
  }
}
