import * as SecureStore from 'expo-secure-store';

/**
 * Android/iOS session storage backed by the platform keystore (Expo SecureStore).
 * The auth session never touches plain app storage on device.
 */
export const secureStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};
