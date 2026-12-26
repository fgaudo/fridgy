import { createContext, type ReactNode, useContext, useSyncExternalStore } from 'react'
import { Touchable, type TouchableProps } from 'react-native-gesture-handler'
import NativeLongPress from './NativeLongPress.ts'

/** In milliseconds. With no provider, as in a test, a press waits Gesture Handler's own delay. */
const LongPressDelay = createContext<number | undefined>(undefined)

const subscribe = (onChange: () => void) => {
  const subscription = NativeLongPress.onDelayChanged(onChange)
  return () => subscription.remove()
}

const readDelay = () => NativeLongPress.getDelay()

/**
 * What keeps Android's "Touch & hold delay" for every `holdable` under it, mounted once, around the app. It is read
 * as this mounts, and again at each change of the setting.
 */
export const LongPressDelayProvider = ({ children }: Readonly<{ children: ReactNode }>) => (
  <LongPressDelay value={useSyncExternalStore(subscribe, readDelay)}>{children}</LongPressDelay>
)

type HoldableProps = Omit<TouchableProps, 'delayLongPress' | 'children'>

const Holdable = ({ children, ...props }: HoldableProps & Readonly<{ children: ReactNode }>) => (
  <Touchable {...props} delayLongPress={useContext(LongPressDelay)}>{children}</Touchable>
)

/** Gesture Handler's `Touchable`, whose long press waits the system's delay: its own is a constant. */
export const holdable = (props: HoldableProps, content: ReactNode) => <Holdable {...props}>{content}</Holdable>
