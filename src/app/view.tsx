import * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import { type ComponentProps, Fragment, type ReactNode } from 'react'
import { View as Box, StyleSheet } from 'react-native'
import Animated, { FadeInUp, FadeOut, FadeOutDown, LayoutAnimationConfig } from 'react-native-reanimated'
import type { View } from '#libs/tea-react/tea-react.ts'
import { duration, easing, motion } from '#styles'
import * as About from './children/about/view.tsx'
import * as AddProducts from './children/add-products/view.tsx'
import * as EditProduct from './children/edit-product/view.tsx'
import * as Home from './children/home/view.tsx'
import type { Message, Model } from './program.ts'

type Motion = Readonly<Pick<ComponentProps<typeof Animated.View>, 'entering' | 'exiting'> & { isOver: boolean }>

// The choreographies of `docs/motion.md`.
const motions = {
  // Held under the page that opens over it until that page covers it.
  Home: { exiting: FadeOut.delay(duration.medium4).duration(duration.short1), isOver: false },
  AddProducts: { ...motion.fullScreenDialog, isOver: true },
  EditProduct: { ...motion.fullScreenDialog, isOver: true },
  About: {
    entering: FadeInUp.withInitialValues({ opacity: 0, translateY: 30 })
      .duration(duration.medium4)
      .easing(easing.emphasizedDecelerate),
    exiting: FadeOutDown.duration(duration.short4).easing(easing.emphasizedAccelerate),
    isOver: true,
  },
} satisfies Record<Model['page']['_tag'], Motion>

const styles = StyleSheet.create({ layer: StyleSheet.absoluteFill, page: { flex: 1 } })

// Keyed by the page's name and its instance, which each visit has anew: React reuses an element of the same type in
// the same place, and a page drawn in another's, or in an earlier visit's of its own, would keep its native views,
// and the text of their fields.
const page = (name: keyof typeof motions, key: string, drawn: ReactNode) => {
  const { isOver, ...animations }: Motion = motions[name]
  // A page's own motions play when they change, never as the page enters or leaves whole. The config finds the views
  // to skip by a ref on its child. A memoized view takes no ref, so the child is a view of the root's.
  const shown = (
    <Animated.View key={key} {...animations} style={styles.layer}>
      <LayoutAnimationConfig skipEntering skipExiting>
        <Box collapsable={false} style={styles.page}>{drawn}</Box>
      </LayoutAnimationConfig>
    </Animated.View>
  )
  // A leaving page stays where it was in the native tree, under the page drawn in its place, whatever its `zIndex`.
  // The layers keep a page leaving to Home above it. Fabric drops a view that only lays out: `collapsable` keeps them.
  return (
    <Fragment>
      <Box key='under' collapsable={false} pointerEvents='box-none' style={styles.layer}>{isOver ? null : shown}</Box>
      <Box key='over' collapsable={false} pointerEvents='box-none' style={styles.layer}>{isOver ? shown : null}</Box>
    </Fragment>
  )
}

/** The page shown, alone: a page is drawn whole, over nothing but the page that leaves. */
export const view: View<Model, Message> = (model, dispatch) =>
  Match.valueTags(model.page, {
    Home: ({ model }) => page('Home', 'Home', Home.view(model, Tea.forwardTo(dispatch, 'Home'))),
    AddProducts: ({ instance, model }) =>
      page(
        'AddProducts',
        `AddProducts-${instance}`,
        AddProducts.view(model, Tea.forwardTo(dispatch, { _tag: 'AddProducts', instance })),
      ),
    EditProduct: ({ instance, model }) =>
      page(
        'EditProduct',
        `EditProduct-${instance}`,
        EditProduct.view(model, Tea.forwardTo(dispatch, { _tag: 'EditProduct', instance })),
      ),
    About: ({ instance, model }) =>
      page('About', `About-${instance}`, About.view(model, Tea.forwardTo(dispatch, { _tag: 'About', instance }))),
  })
