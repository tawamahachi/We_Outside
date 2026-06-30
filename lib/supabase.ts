/**
 * Supabase client singleton for the We Outside app.
 *
 * Uses EXPO_PUBLIC_ prefixed env vars so they're available
 * in the Expo runtime without extra config.
 *
 * Auth flow: PKCE on both platforms. PKCE protects the native deep-link
 * redirect against authorization-code interception and is the supported flow
 * for email OTP (`signInWithOtp`/`verifyOtp`).
 *
 * Web vs Native auth config:
 *  - On web:    use localStorage + a no-op LockFunc to avoid navigator.locks.
 *               React Strict Mode double-mounts components which causes two
 *               concurrent auth flows to fight for the same navigator.locks
 *               key. The loser gets an AbortError which cascades into
 *               "[restaurants] list query failed" warnings.
 *               We also disable autoRefreshToken to prevent the
 *               MaxListenersExceededWarning that happens when Supabase retries
 *               indefinitely without releasing the Web Lock.
 *               localStorage is REQUIRED here so the PKCE code-verifier survives
 *               the full-page OAuth redirect; do not swap in a non-persistent
 *               store on web.
 *  - On native: encrypt the session at rest via LargeSecureStore (AES key in
 *               Keychain/Keystore, ciphertext in AsyncStorage) and keep
 *               autoRefreshToken, gated by an AppState listener (below).
 */

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import type { Database } from './database.types';
import { largeSecureStore } from './secure-store-adapter';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '⚠ EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY must be set in .env'
  );
}

const isWeb = Platform.OS === 'web';

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    // On web, localStorage (storage: undefined) avoids the AsyncStorage bridge
    // and keeps the PKCE verifier across the OAuth redirect. On native, the
    // session is encrypted at rest via LargeSecureStore.
    storage: isWeb ? undefined : largeSecureStore,
    persistSession: true,
    // Authorization-code + PKCE on both platforms.
    flowType: 'pkce',
    // Disable auto-refresh on web: avoids MaxListenersExceededWarning from
    // infinite retry attempts that never release their EventEmitter listeners.
    autoRefreshToken: !isWeb,
    detectSessionInUrl: isWeb,
    // ── navigator.locks fix ───────────────────────────────────────────────────
    // On web, bypass navigator.locks entirely by providing a no-op LockFunc.
    // This prevents the AbortError storm triggered by React Strict Mode
    // double-mounting, where two concurrent auth inits race for the same lock
    // key and one kills the other with the 'steal' option.
    // Auth correctness is maintained because autoRefreshToken is already off,
    // so there are no concurrent token-refresh flows to protect.
    ...(isWeb && {
      lock: async <R>(
        _name: string,
        _acquireTimeout: number,
        fn: () => Promise<R>
      ): Promise<R> => {
        // No navigator.locks: execute the callback immediately.
        return fn();
      },
      lockAcquireTimeout: 3000,
    }),
  },
});

// Native token refresh: pause while backgrounded, resume on foreground. Lives at
// module scope (runs once on import) to avoid double-registration under React
// Strict Mode. Web is excluded because autoRefreshToken is off there.
if (!isWeb) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
