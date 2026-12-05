import { expect, test } from 'bun:test'
import { type CategoryIcon, categoryIcon } from './category-icon.tsx'

// The icons the design names (`docs/product-category.md`, "The icons"), by Tabler's names.
const tablerNames: Readonly<Record<CategoryIcon, string>> = {
  dairy: 'cheese',
  eggs: 'eggs',
  produce: 'carrot',
  meat: 'meat',
  fish: 'fish',
  grains: 'bread',
  meals: 'soup',
  snacks: 'cookie',
  drinks: 'bottle',
  generic: 'tools-kitchen-2',
}

// Tabler promises nowhere that a codepoint stays: an upgrade that moves one fails here.
test('each icon draws the codepoint that the installed Tabler gives its icon', async () => {
  const css = await Bun.file(new URL(import.meta.resolve('@tabler/icons-webfont/dist/tabler-icons.css'))).text()
  for (const [icon, name] of Object.entries(tablerNames) as ReadonlyArray<[CategoryIcon, string]>) {
    const [, codepoint] = new RegExp(`\\.ti-${name}:before \\{\\s*content: "\\\\([0-9a-f]+)";`).exec(css) ?? []
    const glyph: string = categoryIcon(icon, 'onSurface').props.children
    expect({ icon, codepoint: glyph.codePointAt(0)?.toString(16) }).toEqual({ icon, codepoint })
  }
})
