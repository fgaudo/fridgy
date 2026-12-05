package net.gaudo.fridgy

import android.os.Build
import android.os.Bundle
import androidx.activity.OnBackPressedCallback
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import net.gaudo.fridgy.barcodecamera.BarcodeCameraModule

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "Fridgy"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA) removeReactNativesBackCallback()
  }

  // From Android 16 React Native registers a callback that is always enabled, and Android then previews nothing out
  // of the app. The app's own takes its place while the button is held (`BackButtonModule`). React Native keeps it in
  // a private field, which R8 renames: it is found by its type. Any other count than one is a release of React Native
  // this code does not know, and stops the app as it starts (`docs/motion.md`, "Android's predictive back").
  private fun removeReactNativesBackCallback() {
    val fields = ReactActivity::class.java.declaredFields.filter { it.type == OnBackPressedCallback::class.java }
    val field = checkNotNull(fields.singleOrNull()) {
      "ReactActivity declares ${fields.size} fields of the type OnBackPressedCallback, where one was expected"
    }
    field.isAccessible = true
    (field.get(this) as OnBackPressedCallback).remove()
  }

  // React Native keeps the listener of a request on the activity that asked, which a recreation loses.
  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    reactHost?.currentReactContext
      ?.getNativeModule(BarcodeCameraModule::class.java)
      ?.permissionsAnswered(requestCode)
  }
}
