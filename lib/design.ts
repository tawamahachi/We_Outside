import { Platform } from "react-native";
import { Easing, type WithSpringConfig, type WithTimingConfig } from "react-native-reanimated";

/**
 * Elevated-brutalist design tokens.
 *
 * The app's identity is a terminal / monospace "WE OUTSIDE" system. This module
 * keeps that DNA (mono type, hard borders, uppercase) but layers on the depth
 * and motion language used across the revamped UI: solid offset shadows, spring
 * press feedback, parallax + pseudo-3D tilt, and animated section labels.
 */

export const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

/** Spring used for press / scale micro-interactions. Snappy but not jittery. */
export const pressSpring: WithSpringConfig = {
  damping: 18,
  stiffness: 320,
  mass: 0.7,
};

/** Softer spring for entrance + layout motion. */
export const enterSpring: WithSpringConfig = {
  damping: 16,
  stiffness: 140,
  mass: 0.9,
};

export const smoothTiming: WithTimingConfig = {
  duration: 480,
  easing: Easing.bezier(0.22, 1, 0.36, 1),
};

/** Signature hard offset-shadow depth (neo-brutalist "block" shadow). */
export const DEPTH = {
  sm: 4,
  md: 6,
  lg: 9,
} as const;

/** Standard tracking for uppercase mono labels. */
export const TRACK = {
  tight: -1,
  label: 2,
  wide: 4,
} as const;

export const RADIUS = {
  none: 0,
  card: 4,
  pill: 999,
} as const;
