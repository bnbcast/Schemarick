/* Shared immutability helpers: recursive freezing of default constants/caches
   so accidental in-place mutation fails loudly in development instead of
   silently corrupting shared state across projects. */

export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.keys(value as Record<string, unknown>)) {
    deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

/** Freeze only in Vite development builds; production keeps plain values for speed. */
export function freezeInDev<T>(value: T): T {
  try {
    const env = (import.meta as { env?: { DEV?: boolean } }).env;
    return env && env.DEV ? deepFreeze(value) : value;
  } catch {
    return value;
  }
}
