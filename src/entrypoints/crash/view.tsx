import type { ReactNode } from 'react'
import { View as Box, ScrollView, StyleSheet, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { takes } from '#libs/tea-react/control.ts'
import { button } from '#material/button.tsx'
import { emptyState } from '#material/empty-state.tsx'
import { color, shape, type } from '#styles'

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.surface },
  column: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32 },
  detail: {
    alignSelf: 'stretch',
    maxHeight: 160,
    marginTop: 16,
    borderRadius: shape.medium,
    backgroundColor: color.surfaceContainer,
  },
  detailContent: { padding: 12 },
  detailText: { ...type.bodySmall, fontFamily: 'monospace', color: color.onSurfaceVariant },
  restart: { marginTop: 24 },
})

/**
 * The screen a crash leaves: Material's empty state in the error's colors, the cause's text, and a filled button that
 * restarts the app. The products are on disk, so a restart finds them. The cause is small, in a box of its own height
 * that scrolls, and can be selected and copied: it is what tells one crash from another.
 */
export const view = (detail: string, restart: () => void): ReactNode => (
  <SafeAreaView style={styles.page}>
    <Box style={styles.column}>
      {emptyState({
        kind: 'Failed',
        icon: 'error',
        title: 'Fridgy stopped',
        text: 'Something went wrong inside the app. Your products are kept.',
      })}
      <ScrollView style={styles.detail} contentContainerStyle={styles.detailContent}>
        <Text selectable style={styles.detailText}>{detail}</Text>
      </ScrollView>
      {button({ variant: 'Filled', label: 'Restart Fridgy', press: takes(restart), style: styles.restart })}
    </Box>
  </SafeAreaView>
)
