/**
 * Small, defensive wrappers around Web Storage.
 * All arsouq data writes go through here so same-tab listeners can react via
 * the `arsouq:data-changed` event (the native `storage` event only fires in other tabs).
 */

export const DATA_CHANGED_EVENT = 'arsouq:data-changed';

export function readJson<T>(storage: Storage, key: string, fallback: T): T {
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(storage: Storage, key: string, value: unknown): boolean {
  try {
    storage.setItem(key, JSON.stringify(value));
    notifyDataChanged(key);
    return true;
  } catch {
    return false;
  }
}

export function removeKey(storage: Storage, key: string): void {
  try {
    storage.removeItem(key);
    notifyDataChanged(key);
  } catch {
    // Ignore (private mode / quota)
  }
}

export function notifyDataChanged(key: string): void {
  try {
    window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: { key } }));
  } catch {
    // Ignore (non-browser context)
  }
}

/** Subscribe to data changes from this tab and other tabs. Returns an unsubscribe fn. */
export function subscribeToDataChanges(keys: string[], callback: () => void): () => void {
  const keySet = new Set(keys);
  const onCustom = (e: Event) => {
    const key = (e as CustomEvent<{ key: string }>).detail?.key;
    if (!key || keySet.has(key)) callback();
  };
  const onStorage = (e: StorageEvent) => {
    if (!e.key || keySet.has(e.key)) callback();
  };
  window.addEventListener(DATA_CHANGED_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(DATA_CHANGED_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function randomId(prefix: string, length = 8): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return `${prefix}${out}`;
}

export function randomDigits(length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) out += Math.floor(Math.random() * 10);
  return out.replace(/^0/, '1');
}
