import { requireOptionalNativeModule } from 'expo'
import { Alert, Appearance, Linking, Platform, Share, StatusBar, Vibration } from 'react-native'
import type { Answer, Stop } from './device'

type Method = (args: any[], answer: Answer) => Stop | void

const STORE = 'blood-native.json'

class Store {
  private values: Record<string, string> | null = null
  private pending: ReturnType<typeof setTimeout> | null = null

  private file(name = STORE): any {
    const { File, Paths } = require('expo-file-system')
    return new File(Paths.document, name)
  }

  private read(file: any): Record<string, string> | null {
    if (!file.exists) return null
    const data = file.textSync()
    try {
      const value = JSON.parse(data)
      if (value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every((item) => typeof item === 'string')) return value
    } catch {}
    return null
  }

  private keepUnreadable(file: any, name: string): void {
    if (!file.exists || this.read(file)) return
    const prefix = `${name}.corrupt-${Date.now()}`
    let destination = this.file(prefix)
    for (let i = 1; destination.exists; i++) destination = this.file(`${prefix}-${i}`)
    file.moveSync(destination)
  }

  private open(): Record<string, string> {
    if (this.values) return this.values
    this.values = this.read(this.file()) ?? this.read(this.file(`${STORE}.pending`)) ?? {}
    return this.values
  }

  private save(): void {
    const pendingName = `${STORE}.pending`
    this.keepUnreadable(this.file(), STORE)
    this.keepUnreadable(this.file(pendingName), pendingName)
    const main = this.file()
    if (!main.exists && this.file(pendingName).exists) this.file(pendingName).moveSync(main)
    const pending = this.file(pendingName)
    const data = JSON.stringify(this.values)
    pending.writeSync(data)
    if (pending.textSync() !== data) throw new Error('Incomplete save')
    pending.moveSync(main, { overwrite: true })
  }

  get(name: string): string | undefined {
    return this.open()[name]
  }

  set(name: string, value: string): void {
    this.open()[name] = value
    if (this.pending) return
    this.pending = setTimeout(() => {
      this.pending = null
      try {
        this.save()
      } catch (error) {
        console.warn(`Blood Native could not save: ${(error as Error).message}`)
      }
    }, 100)
  }
}

export const store = new Store()

const text = (error: unknown): string => String((error as Error)?.message ?? error)

const builtIn: Record<string, Record<string, Method>> = {
  http: {
    fetch([url, options], answer) {
      const abort = new AbortController()
      fetch(url, { ...options, signal: abort.signal })
        .then(async (response) => answer(response.ok, response.status, await response.text()))
        .catch((error) => answer(false, 0, text(error)))
      return () => abort.abort()
    },
  },
  storage: {
    set([name, value]) {
      store.set(name, value)
    },
    get([name], answer) {
      const value = store.get(name)
      setTimeout(() => answer(value !== undefined, value === undefined ? 404 : 200, value ?? ''), 0)
    },
  },
  haptics: {
    play([kind]) {
      const haptics = requireOptionalNativeModule<any>('ExpoHaptics')
      if (!haptics) Vibration.vibrate(10)
      else if (kind === 'select') haptics.selectionAsync()
      else if (kind === 'success' || kind === 'warning' || kind === 'error') haptics.notificationAsync(kind)
      else haptics.impactAsync(kind)
    },
  },
  linking: {
    openURL([url], answer) {
      Linking.openURL(url).then(
        () => answer(true, 200, ''),
        (error) => answer(false, 0, text(error)),
      )
    },
  },
  share: {
    text([message], answer) {
      Share.share({ message }).then(
        (result) => answer(result.action === Share.sharedAction, 200, result.action),
        (error) => answer(false, 0, text(error)),
      )
    },
  },
  clipboard: {
    copy([value]) {
      const clipboard = requireOptionalNativeModule<any>('ExpoClipboard')
      if (clipboard) clipboard.setStringAsync(value, {})
      else console.warn('Blood Native: copy_text needs expo-clipboard. Add it with: npx expo install expo-clipboard')
    },
  },
  console: {
    log([line]) {
      console.log(line)
    },
  },
  statusbar: {
    style([style]) {
      const dark = Appearance.getColorScheme() === 'dark'
      if (style === 'auto' && Platform.OS === 'ios') StatusBar.setBarStyle('default', true)
      else StatusBar.setBarStyle(style === 'light' || (style === 'auto' && dark) ? 'light-content' : 'dark-content', true)
    },
  },
  alert: {
    ask([title, message, choices], answer) {
      const buttons = choices.map(([label, style]: [string, 'default' | 'cancel' | 'destructive'], index: number) => ({
        text: label,
        style,
        onPress: () => answer(true, index, label),
      }))
      if (Platform.OS === 'android' && buttons.length > 3) {
        const missing = buttons.slice(3).map((button: { text: string }) => button.text)
        console.warn(`Blood Native: a question on Android has room for three choices. Missing: ${missing.join(', ')}`)
      }
      Alert.alert(title, message, buttons.length > 0 ? buttons : undefined)
    },
  },
}

export class Services {
  private readonly own = new Map<string, Record<string, (...args: any[]) => unknown>>()

  add(name: string, methods: Record<string, (...args: any[]) => unknown>): void {
    this.own.set(name, methods)
  }

  call(module: string, method: string, json: string, answer: Answer): Stop | void {
    try {
      const args = json ? JSON.parse(json) : []
      const fast = this.own.has(module) ? undefined : builtIn[module]?.[method]
      if (fast) return fast(args, answer)
      const target = this.own.get(module) ?? requireOptionalNativeModule<any>(module)
      const run = target?.[method]
      if (typeof run !== 'function') return answer(false, 404, `${module}.${method} is not in this app`)
      Promise.resolve(run.apply(target, args)).then(
        (value) => answer(true, 200, typeof value === 'string' ? value : JSON.stringify(value ?? null)),
        (error) => answer(false, 0, text(error)),
      )
    } catch (error) {
      answer(false, 0, text(error))
    }
  }
}
