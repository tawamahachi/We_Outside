import { Platform } from 'react-native';

export function blurActiveElementWeb(): void {
  if (Platform.OS !== 'web') return;
  const active = (globalThis as any)?.document?.activeElement as { blur?: () => void } | undefined;
  active?.blur?.();
}
