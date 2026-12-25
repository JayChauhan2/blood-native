export const expoModules: Record<string, unknown> = {}
export const requireOptionalNativeModule = (name: string) => expoModules[name] ?? (globalThis as any).expo?.modules?.[name] ?? null
