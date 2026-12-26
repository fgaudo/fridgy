import { FlashList } from '@shopify/flash-list'
import * as Opt from 'effect/Option'
import type { ReactElement, ReactNode } from 'react'
import { View as Box, StyleSheet, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { takes } from '#libs/tea-react/control.ts'
import { type Handlers, handlers, memoized, type View } from '#libs/tea-react/tea-react.ts'
import { iconButton } from '#material/icon-button.tsx'
import { scrolledUnder, topAppBar, topAppBarTitle } from '#material/top-app-bar.tsx'
import { color, icon, shape, type } from '#styles'
import type { LicenseCard, Message, ViewModel } from './program.ts'

const styles = StyleSheet.create({
  // Edge to edge: the page keeps clear of the system bars, and draws its surface under them.
  page: { flex: 1, backgroundColor: color.surface },
  // What an absolute position is measured from: inside the bars.
  frame: { flex: 1 },
  // At most 480dp wide, centered. The list lays its cells out itself: it takes no width and no gap from its content.
  list: { width: '100%', maxWidth: 480 + 2 * 16, alignSelf: 'center' },
  content: { paddingHorizontal: 16, paddingTop: 32, paddingBottom: 16 },
  intro: { gap: 16, paddingBottom: 16 },
  card: { paddingBottom: 16 },
  header: { alignItems: 'center', gap: 8, paddingVertical: 16 },
  appName: { ...type.headlineMedium, marginTop: 8, color: color.onSurface },
  version: { ...type.labelLarge, color: color.onSurfaceVariant },
  tagline: { ...type.bodyLarge, marginTop: 8, textAlign: 'center', color: color.onSurfaceVariant },
  filledCard: { borderRadius: shape.medium, backgroundColor: color.surfaceContainerHighest },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.outlineVariant },
  rowText: { ...type.bodyLarge, flex: 1, color: color.onSurface },
  link: { color: color.primary, textDecorationLine: 'underline' },
  copyright: { ...type.bodySmall, textAlign: 'center', color: color.onSurfaceVariant },
  heading: { ...type.titleLarge, marginTop: 16, color: color.onSurface },
  headingText: { ...type.bodyMedium, color: color.onSurfaceVariant },
  outlinedCard: { gap: 4, borderRadius: shape.medium, borderWidth: 1, borderColor: color.outlineVariant, padding: 16 },
  cardHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  cardTitle: { ...type.titleMedium, flexShrink: 1, color: color.onSurface },
  cardLicenses: { ...type.labelMedium, color: color.onSurfaceVariant },
  cardDescription: { ...type.bodyMedium, color: color.onSurface },
  cardLine: { ...type.bodySmall, color: color.onSurfaceVariant },
  // A link on a line of its own, 48dp to the touch: the margins give back what the padding takes, and the card's
  // 16dp padding holds what it adds below.
  lineLink: { paddingVertical: 16, marginVertical: -16 },
})

type On = Handlers<Message>['on']

const link = (on: On, open: Message, text: string): ReactNode => (
  <Text key={text} style={styles.link} accessibilityRole='link' onPress={on(open)}>
    {text}
  </Text>
)

/** A list item of the project's card: a leading icon, then a sentence. */
const row = (iconName: string, content: ReadonlyArray<ReactNode>, isFirst = false): ReactNode => (
  <Box key={iconName} style={[styles.row, isFirst ? undefined : styles.divider]}>
    {icon(iconName, color.onSurfaceVariant)}
    <Text style={styles.rowText}>{content}</Text>
  </Box>
)

/** Material's outlined card: a long list of them stays light. */
const card = (on: On, card: LicenseCard): ReactNode => (
  <Box key={card.key} style={styles.outlinedCard}>
    <Box style={styles.cardHeader}>
      <Text style={styles.cardTitle}>{card.title}</Text>
      {Opt.match(card.maybeLicenses, {
        onNone: () => null,
        onSome: (licenses) => <Text style={styles.cardLicenses}>{licenses}</Text>,
      })}
    </Box>
    {Opt.match(card.maybeDescription, {
      onNone: () => null,
      onSome: (description) => <Text style={styles.cardDescription}>{description}</Text>,
    })}
    {card.lines.map((line) => <Text key={line} style={styles.cardLine}>{line}</Text>)}
    {Opt.match(card.maybeRepository, {
      onNone: () => null,
      onSome: ({ url, open }) => (
        <Text
          style={[styles.cardLine, styles.link, styles.lineLink]}
          numberOfLines={1}
          accessibilityRole='link'
          onPress={on(open)}
        >
          {url}
        </Text>
      ),
    })}
  </Box>
)

/**
 * The page: Material's small top app bar over a scrolling column, the bar filled once the page scrolls under it.
 * The cards are a list that recycles the views of the cards that leave the screen (`docs/motion.md`, "About's list").
 */
export const view: View<ViewModel, Message> = memoized((viewModel, dispatch) => {
  const { on } = handlers(dispatch)
  return (
    <SafeAreaView style={styles.page}>
      <Box style={styles.frame}>
        {scrolledUnder({
          bar: (containerColor) =>
            topAppBar({
              leading: iconButton({
                icon: 'arrow_back',
                label: 'Back',
                tint: 'onSurface',
                press: takes(on(viewModel.back)),
              }),
              title: topAppBarTitle('About'),
              containerColor,
            }),
          content: (onScroll) => (
            <FlashList
              style={styles.list}
              contentContainerStyle={styles.content}
              scrollEventThrottle={16}
              onScroll={onScroll}
              data={viewModel.licenses._tag === 'Loading' ? [] : viewModel.licenses.cards}
              keyExtractor={(licenseCard) => licenseCard.key}
              renderItem={({ item }) => <Box style={styles.card}>{card(on, item)}</Box>}
              ListHeaderComponent={intro(viewModel, on)}
            />
          ),
        })}
      </Box>
    </SafeAreaView>
  )
})

/** What comes before the cards: the app, the project's card, and the heading of the cards. */
const intro = (viewModel: ViewModel, on: On): ReactElement => (
  <Box style={styles.intro}>
    <Box style={styles.header}>
      <Text style={styles.appName}>Fridgy</Text>
      <Text style={styles.version}>Version {viewModel.version}</Text>
      <Text style={styles.tagline}>Keep track of what is in your fridge and when it expires.</Text>
    </Box>
    {/* Material's filled card, holding a list. */}
    <Box style={styles.filledCard}>
      {row('balance', [
        'Free software, released under the ',
        link(on, viewModel.links.license, 'AGPL-3.0-or-later'),
        ' license.',
      ], true)}
      {row('code', ['The source code is on ', link(on, viewModel.links.source, 'GitHub'), '.'])}
      {/* The attribution Open Food Facts' licence asks for: the licenses below come from npm and cannot carry it. */}
      {row('barcode', [
        'Product names and categories from ',
        link(on, viewModel.links.openFoodFacts, 'Open Food Facts'),
        ', under the ',
        link(on, viewModel.links.openDatabaseLicense, 'Open Database License'),
        '.',
      ])}
      {row('privacy_tip', [
        'Your products stay on your phone: read the ',
        link(on, viewModel.links.privacyPolicy, 'privacy policy'),
        '.',
      ])}
      {row('bug_report', [
        'Found a bug, or have an idea? ',
        link(on, viewModel.links.issues, 'Open an issue'),
        '.',
      ])}
    </Box>
    <Text style={styles.copyright}>© 2024–2026 Francesco Gaudenzi</Text>
    <Box>
      <Text accessibilityRole='header' style={styles.heading}>Open source libraries</Text>
      <Text style={styles.headingText}>Fridgy is built with these libraries, under their own licenses.</Text>
    </Box>
  </Box>
)
