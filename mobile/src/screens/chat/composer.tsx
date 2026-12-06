import * as Haptics from 'expo-haptics'
import * as ImagePicker from 'expo-image-picker'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import { useState } from 'react'
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Bot, Room } from '../../connection.ts'
import { noteInput } from '../../ui/avatar/host.ts'
import { t } from '../../ui/i18n.ts'
import { ArrowUpIcon, CloseIcon, PlusIcon, StopIcon } from '../../ui/icons.tsx'
import { radius, shadow, type as typeScale, type Palette } from '../../ui/tokens.ts'
import { enterHandler, submitProps } from './composer.enter'
import { draftTextOf, keepDraftText } from './draft-text.ts'
import { applyMention, mentionQuery, mentionRows } from './mention.ts'
import { noteStep } from '../../team/crash-log.ts'

// A photo ready to send: shown from `uri`, sent as base64 JPEG.
export interface Photo { uri: string; mediaType: string; data: string }

// Photos are made smaller on the phone before they go: the long side at most
// 2048 px as JPEG, which keeps one photo well under what the link carries in a
// message and is as much as the models look at.
const LONG_SIDE = 2048
async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<Photo> {
  const long = Math.max(asset.width ?? 0, asset.height ?? 0)
  const resize = long > LONG_SIDE ? [{ resize: asset.width >= asset.height ? { width: LONG_SIDE } : { height: LONG_SIDE } }] : []
  const out = await manipulateAsync(asset.uri, resize, { compress: 0.82, format: SaveFormat.JPEG, base64: true })
  return { uri: out.uri, mediaType: 'image/jpeg', data: out.base64 ?? '' }
}

// The composer card: min height 44, radius 22 (18 when multi-line), level-1
// shadow; send is a 36px accent circle. While the Bot runs and the draft is
// empty a stop button shows instead of send. "+" opens photos, and "@" — typed or
// from that menu — offers the Bots to name (mention.ts, the desktop's at-menu).
const MENTION_ROWS = 6
export function Composer({ chatKey, name, running, canStop, canAttach, mention, sends, onSend, onStop, p }: {
  chatKey: string; name: string; running: boolean; canStop: boolean; canAttach: boolean
  mention?: { bots: Bot[]; room?: Room; selfId?: string }
  sends: boolean
  onSend: (text: string, photos: Photo[]) => Promise<void>; onStop: () => void; p: Palette
}) {
  const [text, setText] = useState(() => draftTextOf(chatKey))
  const [photos, setPhotos] = useState<Photo[]>([])
  const [preparing, setPreparing] = useState(false)
  const [pickError, setPickError] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  // Float above the home indicator (iOS) or the gesture bar (Android, drawn edge to
  // edge). The matching negative keyboardVerticalOffset in ChatView keeps the card
  // hugging the keyboard.
  const insets = useSafeAreaInsets()
  const bottom = Math.max(insets.bottom, 10)
  const draft = text.trim()
  const ready = (draft !== '' || photos.length > 0) && !preparing
  const changeText = (value: string) => {
    keepDraftText(chatKey, value)
    setText(value)
  }
  const everyone = t('Everyone here')
  const typed = mentionQuery(text)
  const rows = menu || mention === undefined || typed === null ? [] : mentionRows(mention, typed.query, everyone).slice(0, MENTION_ROWS)
  // The menu's "@" lands where a typed one would: the picker only opens on "@" that
  // starts a word, so a draft ending in other text gets the space it needs first.
  const mentionFromMenu = () => {
    const next = text === '' || /\s$/.test(text) ? `${text}@` : `${text} @`
    changeText(next)
  }
  const pickMention = (insert: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    noteStep('pick a mention')
    changeText(applyMention(text, insert))
  }
  // The message shows in the chat at once; the composer is free for the next one.
  const send = () => {
    if (!ready) return
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    const sending = photos
    changeText(''); setPhotos([])
    void onSend(draft, sending)
  }
  const pick = async (from: 'library' | 'camera' = 'library') => {
    noteStep(from === 'camera' ? 'take a photo' : 'pick photos')
    setPickError(null)
    const result = from === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 0, quality: 1, orderedSelection: true })
    if (result.canceled || result.assets.length === 0) return
    setPreparing(true)
    try {
      const ready = await Promise.all(result.assets.map(prepare))
      setPhotos(prev => [...prev, ...ready.filter(photo => photo.data !== '')])
    } catch (failure) {
      setPickError(failure instanceof Error ? failure.message : String(failure))
    } finally { setPreparing(false) }
  }
  const multi = text.includes('\n') || text.length > 80 || photos.length > 0
  const menuAbove = canAttach || mention !== undefined
  return (
    <View style={{ marginBottom: bottom }}>
      {pickError !== null ? <Text style={[typeScale.small, { color: p.danger, textAlign: 'center', marginBottom: 4 }]}>{pickError}</Text> : null}
      {menuAbove && menu ? (
        <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line2 }]}>
          {canAttach ? (
            <Pressable accessibilityRole="button" onPress={() => { setMenu(false); void pick('library') }} style={styles.panelRow}>
              <Text style={[typeScale.settingsRow, { color: p.ink }]}>{t('Add photos')}</Text>
            </Pressable>
          ) : null}
          {canAttach ? (
            <Pressable accessibilityRole="button" onPress={() => { setMenu(false); void pick('camera') }} style={styles.panelRow}>
              <Text style={[typeScale.settingsRow, { color: p.ink }]}>{t('Take a photo')}</Text>
            </Pressable>
          ) : null}
          {mention !== undefined ? (
            <Pressable accessibilityRole="button" onPress={() => { setMenu(false); mentionFromMenu() }} style={styles.panelRow}>
              <Text style={[typeScale.settingsRow, { color: p.ink }]}>{t('Mention a Bot')}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {rows.length > 0 ? (
        <View style={[styles.panel, { backgroundColor: p.card, borderColor: p.line2 }]}>
          {rows.map(row => (
            <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={row.name} onPress={() => pickMention(row.text)} style={styles.panelRow}>
              <Text numberOfLines={1} style={[typeScale.settingsRow, { color: p.ink }]}>{row.name}</Text>
              {row.role === undefined ? null : <Text numberOfLines={1} style={[typeScale.caption, { color: p.ink3, marginLeft: 8, flexShrink: 1 }]}>{row.role}</Text>}
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={[styles.card, { backgroundColor: p.card, borderRadius: multi ? radius.composerLong : radius.composer, borderColor: p.line2 }]}>
        {photos.length > 0 || preparing ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.photos} keyboardShouldPersistTaps="handled">
            {photos.map(photo => (
              <View key={photo.uri}>
                <Image source={{ uri: photo.uri }} style={[styles.photo, { backgroundColor: p.hover }]} />
                <Pressable accessibilityRole="button" accessibilityLabel={t('Remove')} hitSlop={8} onPress={() => setPhotos(prev => prev.filter(entry => entry !== photo))}
                  style={[styles.unpick, { backgroundColor: p.ink }]}>
                  <CloseIcon size={10} color={p.main} />
                </Pressable>
              </View>
            ))}
            {preparing ? <View style={[styles.photo, { backgroundColor: p.hover, alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={p.ink3} /></View> : null}
          </ScrollView>
        ) : null}
        <View style={styles.line}>
          {menuAbove ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('More')} onPress={() => { noteStep('open the + menu'); setMenu(open => !open) }} hitSlop={6} style={styles.attach}>
              <PlusIcon size={20} color={p.ink2} />
            </Pressable>
          ) : null}
          <TextInput value={text} onChangeText={next => { noteInput(); setMenu(false); changeText(next) }} placeholder={t('Message {name}', { name })} placeholderTextColor={p.ink3}
            multiline {...submitProps(sends)} onKeyPress={enterHandler(sends, send)} onSubmitEditing={sends ? send : undefined}
            style={[styles.input, { color: p.ink, paddingLeft: menuAbove ? 2 : 6 }]} accessibilityLabel={t('Message {name}', { name })} />
          {running && canStop && !ready
            ? <Pressable accessibilityRole="button" accessibilityLabel={t('Stop')} onPress={onStop} hitSlop={6}
                style={[styles.send, { backgroundColor: p.accent }]}>
                <StopIcon size={14} />
              </Pressable>
            : <Pressable accessibilityRole="button" accessibilityLabel={t('Send')} disabled={!ready} onPress={send} hitSlop={6}
                style={[styles.send, { backgroundColor: p.accent, opacity: ready ? 1 : 0.35 }]}>
                <ArrowUpIcon size={18} />
              </Pressable>}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 12, paddingHorizontal: 7.5, paddingVertical: 7.5, borderWidth: 0.5, ...shadow(1) },
  panel: { marginHorizontal: 12, marginBottom: 6, borderWidth: 0.5, borderRadius: 14, overflow: 'hidden', ...shadow(1) },
  panelRow: { paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center' },
  line: { flexDirection: 'row', alignItems: 'flex-end' },
  photos: { gap: 8, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8 },
  photo: { width: 64, height: 64, borderRadius: 12 },
  unpick: { position: 'absolute', top: -5, right: -5, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  attach: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, fontSize: 16, lineHeight: 22, paddingTop: 7, paddingBottom: 7, paddingRight: 6, maxHeight: 130 },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
})
