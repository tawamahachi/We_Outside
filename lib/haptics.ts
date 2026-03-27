import { Platform, Vibration } from "react-native";
import * as Haptics from "expo-haptics";

async function nativeFallback(duration = 10): Promise<void> {
  if (Platform.OS === "android") {
    Vibration.vibrate(duration);
  }
}

export async function tapHaptic(): Promise<void> {
  if (Platform.OS === "web") return;

  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    await nativeFallback(8);
  }
}

export async function successHaptic(): Promise<void> {
  if (Platform.OS === "web") return;

  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    await nativeFallback(18);
  }
}

export async function warningHaptic(): Promise<void> {
  if (Platform.OS === "web") return;

  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    await nativeFallback(24);
  }
}
