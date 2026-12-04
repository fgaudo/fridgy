import { View as Box, StyleSheet, Text } from 'react-native'
import { color, icon, shape, type } from '#styles'

const styles = StyleSheet.create({
  disc: {
    width: 96,
    height: 96,
    marginBottom: 8,
    borderRadius: shape.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: 36, lineHeight: 36 },
  title: { ...type.headlineSmall, textAlign: 'center', color: color.onSurface },
  text: { ...type.bodyLarge, textAlign: 'center', color: color.onSurfaceVariant },
})

/** What an empty state tells: something merely missing, or something that failed. */
export type Kind = 'Missing' | 'Failed'

const discColors = {
  Missing: { fill: color.primaryContainer, tint: color.onPrimaryContainer },
  Failed: { fill: color.errorContainer, tint: color.onErrorContainer },
} as const

/**
 * Material's empty state: an icon on a 96dp disc, in the container colors of its kind, a title and a text. The column
 * that holds them, centered, is the page's.
 */
export const emptyState = (
  { kind, icon: name, title, text }: Readonly<{ kind: Kind; icon: string; title: string; text: string }>,
) => [
  <Box key='disc' style={[styles.disc, { backgroundColor: discColors[kind].fill }]}>
    {icon(name, discColors[kind].tint, styles.icon)}
  </Box>,
  <Text key='title' style={styles.title}>{title}</Text>,
  <Text key='text' style={styles.text}>{text}</Text>,
]
