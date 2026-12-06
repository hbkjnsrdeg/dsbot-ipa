import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BackHandler, Keyboard, Pressable, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { ErrorBoundary } from '../ui/error-boundary.tsx'
import { MarksShown } from '../ui/avatar/LiveMark.tsx'
import { SPRING_SHAPE } from '../ui/tokens.ts'
import { t } from '../ui/i18n.ts'
import { handleDrawerBack } from './drawer-back.ts'
import { noteStep } from '../team/crash-log.ts'

const DrawerCtx = createContext({ open: () => {}, close: () => {} })
export const useDrawer = () => useContext(DrawerCtx)

// The desktop sidebar as a left drawer: a right swipe or the header button opens it,
// a pan on the panel or a tap on the scrim closes it, and on Chat a single
// hardware back press opens it while a second press lets the system leave.
export function Drawer({ width, edgeEnabled = true, backOpens = true, content, children }: { width: number; edgeEnabled?: boolean; backOpens?: boolean | (() => boolean); content: ReactNode; children: ReactNode }) {
  const reduced = useReducedMotion()
  const x = useSharedValue(-width)
  const [shown, setShown] = useState(false)
  const isOpenRef = useRef(false)
  const backOpensRef = useRef(backOpens)
  backOpensRef.current = backOpens

  useEffect(() => {
    if (!shown) x.value = -width
  }, [width, shown, x])

  const snapTo = useCallback((to: number) => {
    const opening = to === 0
    isOpenRef.current = opening
    if (opening) setShown(true)
    if (reduced) {
      x.value = to
      if (!opening) setShown(false)
    } else {
      x.value = withSpring(to, SPRING_SHAPE, finished => {
        'worklet'
        if (finished && !opening) runOnJS(setShown)(false)
      })
    }
  }, [reduced, x])

  // The panel covers the composer, so an open keyboard would sit over its content.
  const open = useCallback(() => { Keyboard.dismiss(); noteStep('open the drawer'); snapTo(0) }, [snapTo])
  const close = useCallback(() => snapTo(-width), [snapTo, width])

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const canOpen = typeof backOpensRef.current === 'function' ? backOpensRef.current() : backOpensRef.current
      return handleDrawerBack({ isOpen: isOpenRef.current, backOpens: canOpen, open })
    })
    return () => sub.remove()
  }, [open])

  const edgePan = useMemo(() => Gesture.Pan()
    .enabled(!shown && edgeEnabled)
    // A deliberate horizontal move activates. A small leftward drift before the pull is
    // allowed instead of failing the gesture: a finger that starts a right swipe with a
    // wobble used to die here, which read as a drawer that never opens. The vertical
    // window is what keeps an ordinary list scroll from turning into a pull.
    .activeOffsetX([-8, 12])
    .failOffsetY([-40, 40])
    .onTouchesDown((e, manager) => {
      // Where the touch starts no longer matters: a right swipe anywhere on the root chat
      // opens the drawer, the way the AIHUB client behaves. Only the finger count is checked.
      if (e.numberOfTouches !== 1) manager.fail()
    })
    // Follow the finger while dragging. Without this the panel stays at -width until the
    // finger lifts, so the screen shows no response at all and the drag is given up.
    .onUpdate(e => { x.value = Math.min(0, Math.max(-width, -width + e.translationX)) })
    .onEnd(e => {
      const passed = e.translationX >= Math.min(40, width * 0.3) || e.velocityX > 350
      if (passed) runOnJS(Keyboard.dismiss)()
      runOnJS(snapTo)(passed ? 0 : -width)
    }),
  [shown, edgeEnabled, width, snapTo, x])

  const drawerPan = useMemo(() => Gesture.Pan()
    .enabled(shown)
    .activeOffsetX(-8)
    .failOffsetY([-12, 12])
    .onUpdate(e => { x.value = Math.min(0, Math.max(-width, e.translationX)) })
    .onEnd(e => { runOnJS(snapTo)(e.velocityX < -350 || x.value < -width / 2 ? -width : 0) }),
  [shown, width, snapTo, x])

  const scrimStyle = useAnimatedStyle(() => ({ opacity: (x.value + width) / width }))
  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }))
  const ctxValue = useMemo(() => ({ open, close }), [open, close])

  return (
    <DrawerCtx.Provider value={ctxValue}>
      <View style={{ flex: 1 }}>
        <GestureDetector gesture={edgePan}>
          <View style={{ flex: 1 }} collapsable={false}>{children}</View>
        </GestureDetector>
        <View pointerEvents={shown ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>
          <Animated.View style={[styles.scrim, scrimStyle]}>
            <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel={t('Close team list')} />
          </Animated.View>
          <GestureDetector gesture={drawerPan}>
            <Animated.View style={[styles.panel, { width }, panelStyle]}>
              <ErrorBoundary><MarksShown.Provider value={shown}>{content}</MarksShown.Provider></ErrorBoundary>
            </Animated.View>
          </GestureDetector>
        </View>
      </View>
    </DrawerCtx.Provider>
  )
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.32)' },
  panel: { position: 'absolute', left: 0, top: 0, bottom: 0 },
})
