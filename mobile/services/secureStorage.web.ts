/**
 * Web-only fallback so the app can be rendered in a browser for design review
 * and automated UI screenshots. Android builds always use SecureStore
 * (see secureStorage.ts); this file is never bundled into the APK.
 */
export const secureStorage = {
  getItem: async (key: string) => {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* ignore unavailable storage */
    }
  },
  removeItem: async (key: string) => {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* ignore unavailable storage */
    }
  },
};
