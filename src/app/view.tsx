import * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import type { ComponentProps, ReactNode } from 'react'
import { View as Box, StyleSheet } from 'react-native'
import Animated, { FadeInUp, FadeOutDown, LayoutAnimationConfig } from 'react-native-reanimated'
import type { View } from '#libs/tea-react/tea-react.ts'
import { duration, easing, motion } from '#styles'
import * as About from './children/about/view.tsx'
import * as AddProducts from './children/add-products/view.tsx'
import * as EditProduct from './children/edit-product/view.tsx'
import * as Home from './children/home/view.tsx'
import type { Message, Model } from './program.ts'

type Over = Exclude<Model['page']['_tag'], 'Home'>

// The choreographies of `docs/motion.md`. Home has none: it is always there, under the page over it.
const motions = {
  AddProducts: motion.fullScreenDialog,
  EditProduct: motion.fullScreenDialog,
  About: {
    entering: FadeInUp.withInitialValues({ opacity: 0, translateY: 30 })
      .duration(duration.medium4)
      .easing(easing.emphasizedDecelerate),
    exiting: FadeOutDown.duration(duration.short4).easing(easing.emphasizedAccelerate),
  },
} satisfies Record<Over, Pick<ComponentProps<typeof Animated.View>, 'entering' | 'exiting'>>

const styles = StyleSheet.create({ layer: StyleSheet.absoluteFill, page: { flex: 1 } })

// A page's own motions play when they change, never as the page enters or leaves whole. The config finds the views
// to skip by a ref on its child. A memoized view takes no ref, so the child is a view of the root's.
const whole = (drawn: ReactNode) => (
  <LayoutAnimationConfig skipEntering skipExiting>
    <Box collapsable={false} style={styles.page}>{drawn}</Box>
  </LayoutAnimationConfig>
)

// Keyed by the page's name and its instance, which each visit has anew: React reuses an element of the same type in
// the same place, and a page drawn in another's, or in an earlier visit's of its own, would keep its native views,
// and the text of their fields.
const over = (name: Over, instance: number, drawn: ReactNode) => (
  <Animated.View key={`${name}-${instance}`} {...motions[name]} style={styles.layer}>{whole(drawn)}</Animated.View>
)

/**
 * Home in a layer of its own, and the page shown over it in the layer above. A page leaving keeps its place in the
 * native tree, whatever its `zIndex`: in its own layer it stays above Home. Under a page, Home takes no touch and is
 * hidden from a screen reader.
 */
export const view: View<Model, Message> = (model, dispatch) => {
  const isCovered = model.page._tag !== 'Home'
  // Fabric drops a view that only lays out: `collapsable` keeps the layers.
  return [
    <Box
      key='Home'
      collapsable={false}
      importantForAccessibility={isCovered ? 'no-hide-descendants' : 'auto'}
      pointerEvents={isCovered ? 'none' : 'box-none'}
      style={styles.layer}
    >
      {whole(Home.view(model.home, Tea.forwardTo(dispatch, 'Home')))}
    </Box>,
    <Box key='over' collapsable={false} pointerEvents='box-none' style={styles.layer}>
      {Match.valueTags(model.page, {
        Home: () => null,
        AddProducts: ({ instance, model }) =>
          over(
            'AddProducts',
            instance,
            AddProducts.view(model, Tea.forwardTo(dispatch, { _tag: 'AddProducts', instance })),
          ),
        EditProduct: ({ instance, model }) =>
          over(
            'EditProduct',
            instance,
            EditProduct.view(model, Tea.forwardTo(dispatch, { _tag: 'EditProduct', instance })),
          ),
        About: ({ instance, model }) =>
          over('About', instance, About.view(model, Tea.forwardTo(dispatch, { _tag: 'About', instance }))),
      })}
    </Box>,
  ]
}
