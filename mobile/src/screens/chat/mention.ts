import { ALL_WORDS } from '../../../../ds-bot/src/shared/mentions.js'
import type { Bot, Room } from '../../connection.ts'

// Mirrors the desktop's at-menu (ds-bot/src/client/at-menu.js): a group offers its
// members and "everyone", a Bot's own chat offers every other Bot, and the pick is
// plain "@Name " text, which the host already reads as a mention.
export interface MentionSource { bots: Bot[]; room?: Room; selfId?: string }
export interface MentionRow { id: string; name: string; role?: string; everyone?: boolean; text: string }

const EVERYONE_ID = 'everyone'
// A Bot always has a name on the computer, but a half-read roster can leave it out; the
// picker shows an empty name instead of throwing on the way to it.
const nameOf = (bot: Bot): string => (typeof bot.name === 'string' ? bot.name : '')

// Who can be named here: the group's members, or everyone but this Bot in its own chat.
export function mentionPool({ bots, room, selfId }: MentionSource): Bot[] {
  // The team can arrive half read (or not at all while reconnecting): treat anything that
  // is not a list as an empty one rather than throwing in the composer.
  const list = Array.isArray(bots) ? bots.filter((bot): bot is Bot => bot !== null && typeof bot === 'object') : []
  if (room === undefined) return list.filter(bot => bot.id !== selfId)
  const byId = new Map(list.map(bot => [bot.id, bot]))
  const members = Array.isArray(room.members) ? room.members : []
  return members.map(id => byId.get(id)).filter((bot): bot is Bot => bot !== undefined)
}

// The rows "@query" offers, in the order the picker shows them.
export function mentionRows(source: MentionSource, query: string, everyone: string): MentionRow[] {
  const pool = mentionPool(source)
  const needle = query.trim().toLowerCase()
  const rows: MentionRow[] = pool
    .filter(bot => nameOf(bot).toLowerCase().includes(needle))
    .map(bot => ({ id: bot.id, name: nameOf(bot), ...(bot.role === undefined ? {} : { role: bot.role }), text: `@${nameOf(bot)} ` }))
  const words = [everyone, ...ALL_WORDS]
  if (source.room !== undefined && pool.length > 1 && words.some(word => word.toLowerCase().startsWith(needle))) {
    rows.push({ id: EVERYONE_ID, name: everyone, everyone: true, text: `@${everyone} ` })
  }
  return rows
}

// The "@word" being typed at the end of the draft: what was typed after it and where
// it starts, so a pick replaces it. A letter or digit before "@" is an address.
export function mentionQuery(text: string): { query: string; start: number } | null {
  const match = /(^|\s)@(\S*)$/.exec(text)
  if (match === null) return null
  return { query: match[2] ?? '', start: match.index + (match[1] ?? '').length }
}

// The draft with the typed "@word" replaced by the picked row's text.
export function applyMention(text: string, insert: string): string {
  const typed = mentionQuery(text)
  if (typed === null) return `${text}${insert}`
  return `${text.slice(0, typed.start)}${insert}`
}
