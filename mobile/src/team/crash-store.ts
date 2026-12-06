// Where the crash log lives on the phone. Everything here is guarded: it runs while
// something else has already failed, so a failure of its own must not take the app down
// twice. On the web there is no file to write; the records stay in memory for the session.
import * as FileSystem from 'expo-file-system/legacy'
import { Platform } from 'react-native'
import { addCrash, crashRecord, recentCrashes, replaceCrashes, type CrashRecord } from './crash-log.ts'
import { currentRoute } from './crash-route.ts'

const FILE_NAME = 'crash-log.json'

function fileUri(): string | undefined {
  try {
    const directory = FileSystem.documentDirectory
    if (Platform.OS === 'web' || typeof directory !== 'string') return undefined
    return directory + FILE_NAME
  } catch {
    return undefined
  }
}

export async function loadCrashes(): Promise<void> {
  const uri = fileUri()
  if (uri === undefined) return
  try {
    const raw = await FileSystem.readAsStringAsync(uri)
    if (raw.trim() === '') return
    const parsed: unknown = JSON.parse(raw)
    replaceCrashes(Array.isArray(parsed) ? (parsed as CrashRecord[]) : [])
  } catch {
    // A missing or damaged file is not worth a second failure; the session keeps its own.
  }
}

async function save(): Promise<void> {
  const uri = fileUri()
  if (uri === undefined) return
  try {
    await FileSystem.writeAsStringAsync(uri, JSON.stringify(recentCrashes()))
  } catch {
    // Kept in memory at least, so the diagnostics page still shows it this session.
  }
}

export function recordCrash(input: { kind: string; error: unknown; route?: string }): void {
  try {
    addCrash(crashRecord({ kind: input.kind, error: input.error, route: input.route ?? currentRoute() }))
    void save()
  } catch {
    // Nothing else to do: a recorder that throws would be worse than a missing record.
  }
}

// The phone's own last line of defence. React Native passes every exception nothing else
// caught through here; recording it and not calling the previous handler is what keeps a
// release build from closing on the user, which is how these failures became invisible.
export function installCrashCapture(): void {
  void loadCrashes()
  try {
    const host = globalThis as unknown as {
      ErrorUtils?: {
        setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void
      }
    }
    const utils = host.ErrorUtils
    if (utils === undefined || typeof utils.setGlobalHandler !== 'function') return
    utils.setGlobalHandler((error, isFatal) => {
      recordCrash({ kind: isFatal === true ? 'fatal' : 'uncaught', error })
    })
  } catch {
    // A platform without ErrorUtils keeps its default handling; the boundary still records.
  }
}
