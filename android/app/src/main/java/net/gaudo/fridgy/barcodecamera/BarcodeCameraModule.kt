package net.gaudo.fridgy.barcodecamera

import android.Manifest
import android.content.pm.PackageManager
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.LiveData
import androidx.lifecycle.Observer
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import net.gaudo.fridgy.specs.NativeBarcodeCameraSpec
import zxingcpp.BarcodeReader

/**
 * The back camera, reading the barcodes of retail products while `start`ed, and drawing itself in the
 * [BarcodeCameraPreviewView] attached meanwhile. Every use of CameraX runs on the main thread.
 */
@ReactModule(name = BarcodeCameraModule.NAME)
class BarcodeCameraModule(context: ReactApplicationContext) : NativeBarcodeCameraSpec(context) {
  private val mainExecutor = ContextCompat.getMainExecutor(context)
  private var analyzing: ExecutorService? = null
  // Bumped by each start and stop: a provider or an answer that arrives after a stop binds nothing.
  private var session = 0
  private var asking: Asking? = null
  private var bound: Bound? = null
  private var previewView: PreviewView? = null

  // What the camera is bound to: started while the app's activity is in front, whichever activity that is.
  // The activity's own lifecycle ends when Android recreates it (a change of the theme or of the font size).
  // CameraX would then close the camera with no error, and never open it again.
  private val inFront = object : LifecycleOwner {
    override val lifecycle = LifecycleRegistry(this)
  }

  private val host = object : LifecycleEventListener {
    override fun onHostResume() {
      inFront.lifecycle.currentState = Lifecycle.State.RESUMED
    }

    override fun onHostPause() {
      inFront.lifecycle.currentState = Lifecycle.State.CREATED
    }

    override fun onHostDestroy() {
      inFront.lifecycle.currentState = Lifecycle.State.CREATED
    }
  }

  private class Asking(val session: Int, val promise: Promise)

  private class Bound(
    val provider: ProcessCameraProvider,
    val analysis: ImageAnalysis,
    val cameraState: LiveData<CameraState>,
    val observer: Observer<CameraState>,
    var preview: Preview? = null,
  )

  init {
    mainExecutor.execute { inFront.lifecycle.currentState = Lifecycle.State.CREATED }
    context.addLifecycleEventListener(host)
  }

  override fun getName(): String = NAME

  override fun hasCamera(): Boolean =
    reactApplicationContext.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA)

  override fun start(promise: Promise) {
    mainExecutor.execute {
      close()
      val current = ++session
      val activity = reactApplicationContext.currentActivity
      if (activity == null) {
        promise.reject("no_activity", "No activity to open the camera in")
        return@execute
      }
      if (isGranted()) {
        open(current, promise)
        return@execute
      }
      // Android shows its dialog only while the permission is neither granted nor refused for good.
      asking = Asking(current, promise)
      activity.requestPermissions(arrayOf(Manifest.permission.CAMERA), PERMISSION_REQUEST)
    }
  }

  /**
   * The answer to a request of permissions, which `MainActivity` hands over. It reaches the activity in front, which
   * is a new one when Android recreated the one that asked while its dialog was up.
   */
  fun permissionsAnswered(requestCode: Int) {
    if (requestCode != PERMISSION_REQUEST) return
    val asking = asking ?: return
    this.asking = null
    // An interrupted request answers with no results: the permission itself says what the user chose.
    if (isGranted()) {
      open(asking.session, asking.promise)
    } else {
      asking.promise.reject("permission_denied", "The camera's permission was refused")
    }
  }

  private fun isGranted(): Boolean =
    ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

  private fun open(current: Int, promise: Promise) {
    val future = ProcessCameraProvider.getInstance(reactApplicationContext)
    future.addListener({
      if (current != session) {
        promise.resolve(null)
        return@addListener
      }
      try {
        bind(future.get())
        promise.resolve(null)
      } catch (error: Exception) {
        unbind()
        promise.reject("camera_failed", error)
      }
    }, mainExecutor)
  }

  override fun stop() {
    mainExecutor.execute {
      session++
      close()
    }
  }

  override fun invalidate() {
    reactApplicationContext.removeLifecycleEventListener(host)
    stop()
    mainExecutor.execute { inFront.lifecycle.currentState = Lifecycle.State.DESTROYED }
    super.invalidate()
  }

  fun attach(view: PreviewView) {
    previewView = view
    bindPreview()
  }

  fun detach(view: PreviewView) {
    if (previewView !== view) return
    previewView = null
    bound?.let { bound -> bound.preview?.let { bound.provider.unbind(it) } }
    bound?.preview = null
  }

  private fun bind(provider: ProcessCameraProvider) {
    val reader = BarcodeReader(
      BarcodeReader.Options(
        formats = setOf(
          BarcodeReader.Format.EAN_13,
          BarcodeReader.Format.EAN_8,
          BarcodeReader.Format.UPC_A,
          BarcodeReader.Format.UPC_E,
        ),
        tryRotate = true,
      )
    )
    val executor = Executors.newSingleThreadExecutor()
    analyzing = executor
    // Only the latest frame is read: a slow read skips frames instead of falling behind the camera.
    val analysis = ImageAnalysis.Builder()
      .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
      .build()
    analysis.setAnalyzer(executor) { image ->
      // zxing-cpp gives every code but an EAN-8 as the 13 digits of an EAN-13: a UPC-A gets its leading 0, a UPC-E
      // is expanded first.
      image.use { reader.read(it) }.firstNotNullOfOrNull { it.text }?.let { emitOnRead(it) }
    }
    val camera = provider.bindToLifecycle(inFront, CameraSelector.DEFAULT_BACK_CAMERA, analysis)
    // A camera CameraX closes with an error has given up: a recoverable one is retried, while opening.
    val observer = Observer<CameraState> { state ->
      val error = state.error
      if (error != null && state.type == CameraState.Type.CLOSED) {
        emitOnError("Camera closed with error ${error.code}")
      }
    }
    camera.cameraInfo.cameraState.observe(inFront, observer)
    bound = Bound(provider, analysis, camera.cameraInfo.cameraState, observer)
    bindPreview()
  }

  private fun bindPreview() {
    val bound = bound ?: return
    val view = previewView ?: return
    if (bound.preview != null) return
    val preview = Preview.Builder().build()
    preview.surfaceProvider = view.surfaceProvider
    bound.provider.bindToLifecycle(inFront, CameraSelector.DEFAULT_BACK_CAMERA, preview)
    bound.preview = preview
  }

  // A start still waiting for the user's answer ends with nothing opened, as one whose provider comes too late.
  private fun close() {
    asking?.promise?.resolve(null)
    asking = null
    unbind()
  }

  // The thread is shut down even when nothing was bound: `bind` makes it before the camera can refuse.
  private fun unbind() {
    bound?.let { bound ->
      bound.cameraState.removeObserver(bound.observer)
      bound.analysis.clearAnalyzer()
      bound.provider.unbind(bound.analysis)
      bound.preview?.let { bound.provider.unbind(it) }
    }
    bound = null
    analyzing?.shutdown()
    analyzing = null
  }

  companion object {
    const val NAME = "BarcodeCamera"
    private const val PERMISSION_REQUEST = 0xCA3
  }
}
