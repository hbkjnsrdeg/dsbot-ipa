// Local notifications on iOS. The Android side runs a foreground service plus
// UnifiedPush (notifications-native.ts, plugins/android-native/); iOS has neither, so this
// module only delivers a local notification while the app is alive: the link delivers
// notices over the live WebSocket, and deliverSystemNotice already decides which of them
// deserve one. Nothing here reaches the phone once the app is suspended — iOS offers no
// remote push without a provisioning profile, which a TrollStore install does not have.
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import type { NativeNoticePayload } from './notifications-native'

let askedThisRun = false

export function isIosNotificationsAvailable(): boolean {
  return Platform.OS === 'ios'
}

/** Ask once per run; a denied or undetermined answer keeps the app usable. */
export async function ensureIosNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false
  try {
    const current = await Notifications.getPermissionsAsync()
    if (current.granted) return true
    if (!current.canAskAgain || askedThisRun) return false
    askedThisRun = true
    const asked = await Notifications.requestPermissionsAsync()
    return asked.granted
  } catch {
    return false
  }
}

export async function postIosNotification(payload: NativeNoticePayload): Promise<boolean> {
  if (Platform.OS !== 'ios') return false
  const granted = await ensureIosNotificationPermission()
  if (!granted) return false
  try {
    await Notifications.scheduleNotificationAsync({
      // The tag doubles as the identifier so a newer notice for the same chat replaces the
      // older one instead of stacking, the way the Android tag does.
      identifier: payload.tag,
      content: {
        title: payload.title,
        body: payload.body,
        sound: payload.silent === true ? undefined : 'default',
        data: {
          targetKind: payload.targetKind,
          targetId: payload.targetId,
          hostId: payload.hostId,
        },
      },
      trigger: null,
    })
    return true
  } catch {
    return false
  }
}

export async function cancelIosNotification(tag: string): Promise<void> {
  if (Platform.OS !== 'ios' || !tag) return
  try {
    await Notifications.dismissNotificationAsync(tag)
  } catch {
    // The notification is already gone or never existed.
  }
}
