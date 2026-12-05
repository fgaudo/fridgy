package net.gaudo.fridgy.backbutton

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.uimanager.ViewManager

/**
 * The back button, held by JavaScript (`src/infrastructure/back-button`), and the views that preview its gesture
 * (`src/material/back-preview.tsx`).
 */
class BackButtonPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == BackButtonModule.NAME) BackButtonModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
      BackButtonModule.NAME to ReactModuleInfo(
        name = BackButtonModule.NAME,
        className = BackButtonModule::class.java.name,
        canOverrideExistingModule = false,
        needsEagerInit = false,
        isCxxModule = false,
        isTurboModule = true,
      )
    )
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    listOf(BackPreviewSurfaceManager(), BackPreviewScrimManager())
}
