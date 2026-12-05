import { type ColorValue, StyleSheet, Text } from 'react-native'
import type { Leading } from './text-field.tsx'

/** A product's category, as the app's design draws it (`docs/product-category.md`, "The categories"). */
export type Category = 'dairy' | 'eggs' | 'produce' | 'meat' | 'fish' | 'grains' | 'meals' | 'snacks' | 'drinks'

/** What a category icon shows: a category, or the generic icon of a product with none. */
export type CategoryIcon = Category | 'generic'

// Tabler's font has no ligatures: an icon is its codepoint. Tabler's names are in the comments.
const glyphs: Readonly<Record<CategoryIcon, string>> = {
  dairy: '\uEF26', // cheese
  eggs: '\uF500', // eggs
  produce: '\uF21C', // carrot
  meat: '\uEF12', // meat
  fish: '\uEF2B', // fish
  grains: '\uEFA3', // bread
  meals: '\uEF2E', // soup
  snacks: '\uFDB1', // cookie
  drinks: '\uEF0B', // bottle
  generic: '\uEEFF', // tools-kitchen-2
}

/** What a screen reader calls a category. */
export const categoryNames: Readonly<Record<Category, string>> = {
  dairy: 'Dairy',
  eggs: 'Eggs',
  produce: 'Fruit and vegetables',
  meat: 'Meat',
  fish: 'Fish',
  grains: 'Bread, pasta and cereals',
  meals: 'Ready meals',
  snacks: 'Sweets and snacks',
  drinks: 'Drinks',
}

const styles = StyleSheet.create({
  // The font's family is its file's name, in the app's assets (`bun run update-icons`).
  icon: { fontFamily: 'TablerIcons', fontSize: 24, lineHeight: 24, includeFontPadding: false },
})

/**
 * A category's icon, Tabler's outline one, 24dp whatever the font, as a Material Symbol is. Decoration: the element
 * that holds it carries the name.
 */
export const categoryIcon = (icon: CategoryIcon, tint: ColorValue) => (
  <Text
    allowFontScaling={false}
    accessible={false}
    importantForAccessibility='no'
    style={[styles.icon, { color: tint }]}
  >
    {glyphs[icon]}
  </Text>
)

/** A text field's leading icon: the category's, named by it. */
export const categoryLeading = (category: Category): Leading => ({
  icon: (tint) => categoryIcon(category, tint),
  label: categoryNames[category],
})
