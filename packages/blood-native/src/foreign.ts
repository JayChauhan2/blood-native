import type { Device, FoundView } from './device'

export class Foreign {
  private readonly found: FoundView | null
  private readonly events = new Map<string, number>()
  private readonly objects = new Map<string, any>()

  constructor(
    private readonly name: string,
    private readonly tag: number,
    private readonly device: Device,
  ) {
    this.found = device.view(name)
  }

  get view(): string {
    return this.found?.view ?? 'View'
  }

  get missing(): boolean {
    return !this.found
  }

  event(type: string): number | undefined {
    return this.events.get(type)
  }

  prop(key: string, id: number, value: unknown, described: boolean): unknown {
    this.objects.get(key)?.release?.()
    this.objects.delete(key)
    const type = `top${key.slice(2)}`
    if (key.startsWith('on') && value === true) this.events.set(type, id)
    else this.events.delete(type)
    if (!described) return value
    const object: any = this.found && this.device.object(value as string)
    if (!object) return null
    this.objects.set(key, object)
    const shared = object.__expo_shared_object_id__
    return typeof shared === 'number' ? shared : object
  }

  async call(name: string, json: string, dispatch: (args: unknown[]) => void): Promise<void> {
    if (!this.found) return
    const { functions } = this.found
    const [prop, method] = name.split('.')
    const object = this.objects.get(prop)
    try {
      const args = JSON.parse(json)
      if (object && method in object) {
        if (typeof object[method] === 'function') await object[method](...args)
        else object[method] = args[0]
      } else if (!functions) {
        dispatch(args)
      } else if (functions[name]) {
        await functions[name].apply({ nativeTag: this.tag }, args)
      } else {
        throw new Error('there is no such function')
      }
    } catch (error) {
      console.warn(`Blood Native: ${name} of ${this.name} failed: ${(error as Error).message}`)
    }
  }

  close(): void {
    for (const object of this.objects.values()) object.release?.()
    this.objects.clear()
  }
}
