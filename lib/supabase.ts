/**
 * Supabase client singleton for the We Outside app.
 *
 * Uses EXPO_PUBLIC_ prefixed env vars so they're available
 * in the Expo runtime without extra config.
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
 *  - On native: keep AsyncStorage + autoRefreshToken (works correctly).
 */

import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { Database } from './database.types';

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
    // On web, localStorage avoids the AsyncStorage bridge overhead and works
    // correctly with SSR/SPA. On native, AsyncStorage is required.
    storage: isWeb ? undefined : AsyncStorage,
    persistSession: true,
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
