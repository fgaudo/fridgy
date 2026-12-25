package net.gaudo.fridgy

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import net.gaudo.fridgy.backbutton.BackButtonPackage
import net.gaudo.fridgy.barcodecamera.BarcodeCameraPackage
import net.gaudo.fridgy.circularprogress.CircularProgressPackage
import net.gaudo.fridgy.keyboardinsets.KeyboardInsetsPackage
import net.gaudo.fridgy.longpress.LongPressPackage

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      // Where Metro finds the entry, for the `dev` build. The other builds load their embedded bundle.
      jsMainModulePath = "src/entrypoints/native",
      packageList =
        PackageList(this).packages.apply {
          // The app's own native code, which autolinking does not see: it links libraries.
          add(BackButtonPackage())
          add(BarcodeCameraPackage())
          add(CircularProgressPackage())
          add(KeyboardInsetsPackage())
          add(LongPressPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
