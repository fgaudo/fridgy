import type { ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import { color, curve, duration, opacity, shape } from '#styles'
import Scrim from './BackPreviewScrimNativeComponent.ts'
import Surface from './BackPreviewSurfaceNativeComponent.ts'

// Android's predictive back over a page (`docs/motion.md`, "Android's predictive back"). Android draws the preview
// from the gesture, and no JavaScript runs while the finger moves. A preview that is no more comes back to rest
// over `short2`, Material's time for a cancelled preview.

/**
 * The layer of the pages over another: under the page it holds, the scrim that darkens what it covers while a back
 * gesture previews the page's leaving. Released, the scrim fades by the page's exit. Where it stands is the view's.
 */
export const backPreviewScrim = (
  { previews, style, children }: Readonly<{ previews: boolean; style: StyleProp<ViewStyle>; children: ReactNode }>,
) => (
  <Scrim
    previews={previews}
    scrimColor={color.scrim}
    scrimOpacity={opacity.scrim}
    restDuration={duration.short2}
    restEasing={curve.standard}
    leaveDuration={duration.short4}
    leaveEasing={curve.emphasizedAccelerate}
    pointerEvents='box-none'
    style={style}
  >
    {children}
  </Scrim>
)

/**
 * A page's surface: it shrinks, its corners rounding, while a back gesture previews the page's leaving. Released, it
 * holds where it stands, and the page's exit takes it from there. It goes inside the element that plays the exit.
 */
export const backPreviewSurface = (
  { previews, style, children }: Readonly<{ previews: boolean; style: StyleProp<ViewStyle>; children: ReactNode }>,
) => (
  <Surface
    previews={previews}
    cornerRadius={shape.extraLarge}
    restDuration={duration.short2}
    restEasing={curve.standard}
    style={style}
  >
    {children}
  </Surface>
)
