import type { Answer, Device, Insets, Measured, Stop, Subscription } from '../src/device'
import type { Writer } from '../src/wire'

type Method = (args: any[], answer: Answer) => Stop | void

const SCALES = [2, 3, 4]

const text = (error: unknown): string => String((error as Error)?.message ?? error)

let question = 0

const services: Record<string, Method> = {
  'http.fetch'([url, options], answer) {
    const abort = new AbortController()
    fetch(url, { ...options, signal: abort.signal })
      .then(async (response) => answer(response.ok, response.status, await response.text()))
      .catch((error) => answer(false, 0, text(error)))
    return () => abort.abort()
  },
  'storage.set'([name, value]) {
    localStorage.setItem(`blood-native:${name}`, value)
  },
  'storage.get'([name], answer) {
    const value = localStorage.getItem(`blood-native:${name}`)
    setTimeout(() => answer(value !== null, value === null ? 404 : 200, value ?? ''), 0)
  },
  'console.log'([line]) {
    console.log(line)
  },
  'statusbar.style'([style]) {
    document.getElementById('phone')!.dataset.bar = style
  },
  'haptics.play'() {
    navigator.vibrate?.(10)
  },
  'linking.openURL'([url], answer) {
    open(url, '_blank', 'noopener')
    answer(true, 200, '')
  },
  'share.text'([message], answer) {
    const done = navigator.share ? navigator.share({ text: message }) : navigator.clipboard.writeText(message)
    done.then(
      () => answer(true, 200, ''),
      (error) => answer(false, error?.name === 'AbortError' ? 200 : 0, text(error)),
    )
  },
  'clipboard.copy'([value]) {
    void navigator.clipboard.writeText(value)
  },
  'alert.ask'([title, message, given], answer) {
    const choices: [string, string][] = given.length > 0 ? given : [['OK', 'cancel']]
    const box = document.createElement('dialog')
    box.className = 'bn-ask'
    const id = `bn-ask-${++question}`
    const heading = document.createElement('b')
    heading.id = `${id}-title`
    heading.textContent = title
    box.setAttribute('aria-labelledby', heading.id)
    box.append(heading)
    if (message) {
      const body = document.createElement('p')
      body.id = `${id}-message`
      body.textContent = message
      box.setAttribute('aria-describedby', body.id)
      box.append(body)
    }
    const pick = (index: number): void => {
      removeEventListener('keydown', key, true)
      box.remove()
      answer(true, index, choices[index][0])
    }
    const leave = (event: Event): void => {
      event.preventDefault()
      event.stopImmediatePropagation()
      const index = choices.findIndex(([, style]) => style === 'cancel')
      if (index >= 0) pick(index)
    }
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') leave(event)
    }
    choices.forEach(([label, style], index) => {
      const button = document.createElement('button')
      button.textContent = label
      button.className = `bn-${style}`
      button.onclick = () => pick(index)
      box.append(button)
    })
    box.addEventListener('cancel', leave)
    addEventListener('keydown', key, true)
    document.getElementById('app')!.append(box)
    box.showModal()
  },
}

export class Browser implements Device {
  readonly android = false
  private insets: Insets
  private leave: (() => void)[] = []
  private readonly dark = matchMedia('(prefers-color-scheme: dark)')
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(
    private readonly root: HTMLElement,
    top: number,
    bottom: number,
    private readonly pictures: string[],
  ) {
    this.insets = { top, right: 0, bottom, left: 0 }
  }

  measured(event: Measured): void {
    this.insets = event.insets
  }

  write(input: Writer): void {
    const theme = document.documentElement.dataset.theme
    input.word(2)
    input.num(this.root.offsetWidth)
    input.num(this.root.offsetHeight)
    input.num(devicePixelRatio)
    input.num(1)
    input.word(theme ? (theme === 'dark' ? 1 : 0) : this.dark.matches ? 1 : 0)
    input.num(this.insets.top)
    input.num(this.insets.right)
    input.num(this.insets.bottom)
    input.num(this.insets.left)
    input.num(0)
    input.word(this.calm.matches ? 1 : 0)
    input.word(0)
  }

  watch(changed: () => void): void {
    const follow = (target: EventTarget, type: string): void => {
      target.addEventListener(type, changed)
      this.leave.push(() => target.removeEventListener(type, changed))
    }
    follow(this.dark, 'change')
    follow(this.calm, 'change')
    follow(window, 'resize')
    follow(window, 'blood-native:theme')
  }

  unwatch(): void {
    for (const leave of this.leave) leave()
    this.leave = []
  }

  asset(name: string): unknown {
    const end = name.lastIndexOf('.')
    const sharper = SCALES.map((scale) => ({ scale, file: `${name.slice(0, end)}@${scale}x${name.slice(end)}` }))
    const found = sharper.filter(({ file }) => this.pictures.includes(file))
    return [{ scale: 1, file: name }, ...found].map(({ scale, file }) => ({ uri: `assets/${file}`, scale }))
  }

  onBack(run: () => void): Subscription {
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') run()
    }
    addEventListener('keydown', key)
    return { remove: () => removeEventListener('keydown', key) }
  }

  call(module: string, method: string, json: string, answer: Answer): Stop | void {
    const run = services[`${module}.${method}`]
    if (!run) return answer(false, 404, `${module}.${method} is not in the browser preview`)
    try {
      return run(json ? JSON.parse(json) : [], answer)
    } catch (error) {
      answer(false, 0, text(error))
    }
  }
}
