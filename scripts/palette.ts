import {
  argbFromHex,
  Contrast,
  DynamicScheme,
  Hct,
  hexFromArgb,
  MaterialDynamicColors,
  SchemeVibrant,
  TonalPalette,
  Variant,
} from '@material/material-color-utilities'

// The app's key color: the orange of its first palette, which the theme is made from.
const source = '#fba551'

// The red of the error, the app's own: Material's is close to it.
const error = '#c43921'

// The arcs of the rings that tell a product's freshness in Home's list (`docs/freshness.md`): a product due in the
// error's red, one getting old in an amber. Material's custom colors, kept apart from the theme's roles so that an
// accent of the theme means nothing of freshness. An expired product takes the `expired` roles.
const ringColors = { due_ring: error, getting_old_ring: '#f2b800' } as const

// Material's minimum contrast for a graphic: the arc of a ring on its track.
const GRAPHIC_CONTRAST = 3

// An expired product's pill in the dark scheme: a red deeper than the containers', under white, as the error's solid
// role is in the light scheme. The dark scheme's error has the containers' tone, and would look due now.
const DARK_EXPIRED_TONE = 45

// Material's vibrant variant, in the 2025 spec: every palette but the error's comes from the source, at a higher
// chroma than the default (tonal spot) keeps, for a saturated orange in the containers and warmer surfaces.
// The launcher icons and the splash screens are drawn on its surface.
const specVersion = '2025'

const scheme = (isDark: boolean, tertiaryPalette?: TonalPalette) => {
  const sourceColorHct = Hct.fromInt(argbFromHex(source))
  const vibrant = new SchemeVibrant(sourceColorHct, isDark, 0, specVersion)
  return new DynamicScheme({
    sourceColorHct,
    variant: Variant.VIBRANT,
    contrastLevel: 0,
    isDark,
    specVersion,
    platform: 'phone',
    primaryPalette: vibrant.primaryPalette,
    secondaryPalette: vibrant.secondaryPalette,
    tertiaryPalette: tertiaryPalette ?? vibrant.tertiaryPalette,
    neutralPalette: vibrant.neutralPalette,
    neutralVariantPalette: vibrant.neutralVariantPalette,
    errorPalette: TonalPalette.fromInt(argbFromHex(error)),
  })
}

/** The first tone from `tone`, away from `track`, at Material's contrast for a graphic on it. */
const toneOnTrack = (tone: number, track: number): number =>
  Contrast.ratioOfTones(tone, track) >= GRAPHIC_CONTRAST ? tone : toneOnTrack(tone + (tone >= track ? 1 : -1), track)

/**
 * The arc of a ring: the solid role the tertiary's would have, made from its color, moved off the track
 * (`outlineVariant`) until it stands out of it.
 */
const ringRoles = (isDark: boolean) => {
  const colors = new MaterialDynamicColors()
  const track = Hct.fromInt(scheme(isDark).getArgb(colors.outlineVariant())).tone
  return Object.entries(ringColors).map(([name, hex]) => {
    const palette = TonalPalette.fromInt(argbFromHex(hex))
    const solid = scheme(isDark, palette).getArgb(colors.tertiary())
    const solidTone = Hct.fromInt(solid).tone
    const arcTone = toneOnTrack(solidTone, track)
    return [name, arcTone === solidTone ? solid : palette.tone(arcTone)] as const
  })
}

/** The pill of an expired product, `expired` under `on_expired`: the error's solid roles, but in the dark scheme. */
const expiredRoles = (isDark: boolean) => {
  const dynamicScheme = scheme(isDark)
  const colors = new MaterialDynamicColors()
  const palette = TonalPalette.fromInt(argbFromHex(error))
  return [
    ['expired', isDark ? palette.tone(DARK_EXPIRED_TONE) : dynamicScheme.getArgb(colors.error())],
    ['on_expired', isDark ? palette.tone(100) : dynamicScheme.getArgb(colors.onError())],
  ] as const
}

/** The surface role of a scheme, as a hex: what the launcher icons and the splash screens are drawn on. */
export const surface = (isDark: boolean) => hexFromArgb(scheme(isDark).getArgb(new MaterialDynamicColors().surface()))

const camelCase = (name: string) => name.replaceAll(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())

/** Each role of a scheme, by its name in snake case, as ARGB. */
const roles = (isDark: boolean) => {
  const dynamicScheme = scheme(isDark)
  const colors = new MaterialDynamicColors()
  // `allColors` leaves these out.
  return [...colors.allColors, colors.surfaceVariant(), colors.surfaceTint(), colors.shadow(), colors.scrim()]
    // The key colors are not roles, and `primary_dim` and the like belong to the 2025 spec only.
    .filter((color) => !/_palette_key_color$|^(primary|secondary|tertiary|error)_dim$/.test(color.name))
    .map((color) => [color.name, dynamicScheme.getArgb(color)] as const)
    .concat(ringRoles(isDark), expiredRoles(isDark))
}

/** An ARGB color with another alpha, out of 255. */
const withAlpha = (argb: number, alpha: number) => (((alpha & 0xff) << 24) | (argb & 0xffffff)) >>> 0

const hexArgb = (argb: number) => `#${argb.toString(16).padStart(8, '0')}`

/**
 * The roles of a scheme, with Material's disabled control: its content, on-surface at 38%, and its container,
 * on-surface at 12%.
 */
const schemeRoles = (isDark: boolean) => {
  const all = roles(isDark)
  const onSurface = all.find(([name]) => name === 'on_surface')?.[1] ?? 0
  return [
    ...all,
    ['disabled_content', withAlpha(onSurface, 0x61)],
    ['disabled_container', withAlpha(onSurface, 0x1f)],
  ] as const
}

/**
 * Each role's pressed state layer, the role at 10% (Material's), named `pressed_<role>`: the color of a ripple in that
 * role. Gesture Handler's ripple takes its color as it is, with no opacity of its own.
 */
const pressedRoles = (isDark: boolean) =>
  roles(isDark).map(([name, argb]) => [`pressed_${name}`, withAlpha(argb, 0x1a)] as const)

/**
 * The Material 3 roles as Android's color resources, one file per scheme (`values`, `values-night`): Android picks the
 * scheme of the system's theme, and React Native's views name a role with `PlatformColor` (`src/styles.ts`).
 */
export const colorResources = (isDark: boolean) =>
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<!-- Generated by \`bun run update-palette\` (scripts/palette.ts), from the app's key colors: do not edit. -->`,
    '<resources>',
    ...[...schemeRoles(isDark), ...pressedRoles(isDark)].map(([name, argb]) =>
      `    <color name="md_${name}">${hexArgb(argb)}</color>`
    ),
    '</resources>',
    '',
  ].join('\n')

/** The names of the roles and of their pressed state layers, for `src/styles.ts`: the colors are Android's resources. */
export const paletteModule = () =>
  [
    `// Generated by \`bun run update-palette\` (scripts/palette.ts), from the app's key colors: do not edit.`,
    `// The roles of Material 3, by the name of their color resource (\`md_<role>\`), which holds each scheme's value.`,
    'export const roles = {',
    ...schemeRoles(false).map(([name]) => `  ${camelCase(name)}: 'md_${name}',`),
    '} as const',
    '',
    `// The pressed state layer of each role, by the role's name (\`md_pressed_<role>\`).`,
    'export const pressedRoles = {',
    ...roles(false).map(([name]) => `  ${camelCase(name)}: 'md_pressed_${name}',`),
    '} as const',
    '',
  ].join('\n')
