export const expoModules: Record<string, unknown> = {}
export const requireOptionalNativeModule = (name: string) => expoModules[name] ?? null
