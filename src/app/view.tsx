import * as Tea from '@fgaudo/effect-tea'
import * as Match from 'effect/Match'
import { type ComponentProps, Fragment, type ReactNode } from 'react'
import { View as Box, StyleSheet } from 'react-native'
import Animated, { FadeInUp, FadeOutDown, LayoutAnimationConfig } from 'react-native-reanimated'
import type { View } from '#libs/tea-react/tea-react.ts'
import { backPreviewScrim, backPreviewSurface } from '#material/back-preview.tsx'
import { duration, easing, motion } from '#styles'
import * as About from './children/about/view.tsx'
import * as AddProducts from './children/add-products/view.tsx'
import * as EditProduct from './children/edit-product/view.tsx'
import * as Home from './children/home/view.tsx'
import type { Message, ViewModel } from './program.ts'

type Over = Exclude<ViewModel['page']['_tag'], 'Home'>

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
// and the text of their fields. The surface's preview is inside the exit, which takes it from where it stands.
const over = (name: Over, instance: number, backLeaves: boolean, drawn: ReactNode) => (
  <Animated.View key={`${name}-${instance}`} {...motions[name]} style={styles.layer}>
    {backPreviewSurface({ previews: backLeaves, style: styles.page, children: whole(drawn) })}
  </Animated.View>
)

/**
 * Home in a layer of its own, and the page shown over it in the layer above, which darkens Home as a back gesture
 * previews the page's leaving. A page leaving keeps its place in the native tree, whatever its `zIndex`: in its own
 * layer it stays above Home. Under a page, Home takes no touch and is hidden from a screen reader.
 */
export const view: View<ViewModel, Message> = (viewModel, dispatch) => {
  const isCovered = viewModel.page._tag !== 'Home'
  // Fabric drops a view that only lays out: `collapsable` keeps Home's layer. The pages' is a view of its own.
  return [
    <Box
      key='Home'
      collapsable={false}
      importantForAccessibility={isCovered ? 'no-hide-descendants' : 'auto'}
      pointerEvents={isCovered ? 'none' : 'box-none'}
      style={styles.layer}
    >
      {whole(Home.view(viewModel.home, Tea.forwardTo(dispatch, 'Home')))}
    </Box>,
    <Fragment key='over'>
      {backPreviewScrim({
        previews: isCovered && viewModel.page.backLeaves,
        style: styles.layer,
        children: Match.valueTags(viewModel.page, {
          Home: () => null,
          AddProducts: ({ instance, viewModel, backLeaves }) =>
            over(
              'AddProducts',
              instance,
              backLeaves,
              AddProducts.view(viewModel, Tea.forwardTo(dispatch, { _tag: 'AddProducts', instance })),
            ),
          EditProduct: ({ instance, viewModel, backLeaves }) =>
            over(
              'EditProduct',
              instance,
              backLeaves,
              EditProduct.view(viewModel, Tea.forwardTo(dispatch, { _tag: 'EditProduct', instance })),
            ),
          About: ({ instance, viewModel, backLeaves }) =>
            over(
              'About',
              instance,
              backLeaves,
              About.view(viewModel, Tea.forwardTo(dispatch, { _tag: 'About', instance })),
            ),
        }),
      })}
    </Fragment>,
  ]
}
