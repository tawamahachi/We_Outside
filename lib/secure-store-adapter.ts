/**
 * Encrypted session storage for native (iOS/Android).
 *
 * Supabase persists the auth session (access + refresh tokens) as a single JSON
 * blob. Storing that in AsyncStorage leaves tokens in plaintext on disk, and
 * `expo-secure-store` can't hold it directly because Keychain/Keystore values
 * are capped at ~2048 bytes (sessions are larger).
 *
 * LargeSecureStore resolves both: it encrypts the blob with a fresh random
 * AES-256 key, keeps only that 32-byte key in `expo-secure-store` (hardware-
 * backed Keychain/Keystore), and stores the ciphertext in AsyncStorage. The
 * tokens are therefore never at rest in plaintext, and we never exceed the
 * SecureStore size limit.
 *
 * Pattern follows the Supabase RN docs (CTR mode + per-write random key). A
 * unique key per write means the fixed CTR start counter is safe (no
 * nonce-reuse under a shared key). Web does NOT use this adapter — see
 * `lib/supabase.ts` (web keeps localStorage so the PKCE verifier survives the
 * full-page OAuth redirect).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import aesjs from "aes-js";

// Background token refresh needs the key readable while the device is locked
// (but only after the first post-boot unlock).
const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

/** Minimal storage shape Supabase's `auth.storage` option expects. */
export interface SupabaseStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

class LargeSecureStore implements SupabaseStorage {
  /** Encrypt `value` with a fresh AES-256 key; stash the key in SecureStore. */
  private async encrypt(key: string, value: string): Promise<string> {
    const encryptionKey = Crypto.getRandomBytes(256 / 8); // Uint8Array(32)
    const cipher = new aesjs.ModeOfOperation.ctr(
      encryptionKey,
      new aesjs.Counter(1),
    );
    const encryptedBytes = cipher.encrypt(aesjs.utils.utf8.toBytes(value));

    await SecureStore.setItemAsync(
      key,
      aesjs.utils.hex.fromBytes(encryptionKey),
      SECURE_STORE_OPTIONS,
    );

    return aesjs.utils.hex.fromBytes(encryptedBytes);
  }

  /** Decrypt the ciphertext using the key held in SecureStore. */
  private async decrypt(key: string, value: string): Promise<string | null> {
    const encryptionKeyHex = await SecureStore.getItemAsync(
      key,
      SECURE_STORE_OPTIONS,
    );
    if (!encryptionKeyHex) return null;

    const cipher = new aesjs.ModeOfOperation.ctr(
      aesjs.utils.hex.toBytes(encryptionKeyHex),
      new aesjs.Counter(1),
    );
    const decryptedBytes = cipher.decrypt(aesjs.utils.hex.toBytes(value));
    return aesjs.utils.utf8.fromBytes(decryptedBytes);
  }

  async getItem(key: string): Promise<string | null> {
    const encrypted = await AsyncStorage.getItem(key);
    if (!encrypted) return null;
    try {
      return await this.decrypt(key, encrypted);
    } catch {
      // Corrupt/rotated key — drop the unreadable value so the user re-auths
      // cleanly instead of being stuck on a decryption error.
      await this.removeItem(key);
      return null;
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    const encrypted = await this.encrypt(key, value);
    await AsyncStorage.setItem(key, encrypted);
  }

  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
    await SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS);
  }
}

export const largeSecureStore = new LargeSecureStore();
