import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Native: encrypted SecureStore (Keychain / Keystore). Web (dev testing only): sessionStorage.
const web = Platform.OS === 'web';

export async function getItem(key) {
  if (!web) return SecureStore.getItemAsync(key);
  try { return sessionStorage.getItem(key); } catch { return null; }
}

export async function setItem(key, value) {
  if (!web) return SecureStore.setItemAsync(key, value);
  try { sessionStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

export async function deleteItem(key) {
  if (!web) return SecureStore.deleteItemAsync(key);
  try { sessionStorage.removeItem(key); } catch { /* storage unavailable */ }
}
