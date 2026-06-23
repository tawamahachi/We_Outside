import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'light' | 'dark' | 'system';

// ── "Golden Hour" light palette ──
// Warm editorial system: cream canvas, near-white floating cards, deep warm
// ink, terracotta accent + sage secondary.
export const lightColors = {
  background: '#F4F1EA',
  surface: '#FBFAF5',
  textPrimary: '#2E2A24',
  textSecondary: '#6A6258',
  border: '#E4DAC8',
  primary: '#7D9B84',
  accent: '#C96E3F',
  overlay: 'rgba(244, 241, 234, 0.95)',
  textSemi: 'rgba(46, 42, 36, 0.66)',
  cardShadow: '#6b4a24',
  // ── Elevated-brutalist depth tokens (still used by un-migrated screens) ──
  // Solid offset "block" shadow colour used by OffsetShadowCard.
  hardShadow: '#3D3830',
  // Frosted glass plate over media / hero.
  glass: 'rgba(251, 250, 245, 0.6)',
  glassBorder: 'rgba(46, 42, 36, 0.12)',
  // Warm hero gradient (top → bottom) painted behind media.
  gradientHero: ['#F4F1EA', '#EFE7D7', '#E3D6C0'] as string[],
  // Accent gradient for primary CTAs / glows (terracotta → gold → sage).
  gradientAccent: ['#C96E3F', '#D6A278', '#7D9B84'] as string[],
  glow: 'rgba(201, 110, 63, 0.35)',
  scrim: 'rgba(30, 22, 15, 0.5)',
};

export const darkColors = {
  background: '#1E1B18',
  surface: '#2C2824',
  textPrimary: '#E8E2D1',
  textSecondary: '#A39A8E',
  border: '#544D44',
  primary: '#76937C',
  accent: '#B07D5A',
  overlay: 'rgba(30, 27, 24, 0.95)',
  textSemi: 'rgba(232, 226, 209, 0.7)',
  cardShadow: '#000000',
  // ── Elevated-brutalist depth tokens ──
  hardShadow: '#000000',
  glass: 'rgba(44, 40, 36, 0.55)',
  glassBorder: 'rgba(232, 226, 209, 0.18)',
  gradientHero: ['#1E1B18', '#2C2824', '#13110F'] as string[],
  gradientAccent: ['#B07D5A', '#946546', '#76937C'] as string[],
  glow: 'rgba(176, 125, 90, 0.4)',
  scrim: 'rgba(0, 0, 0, 0.6)',
};

export type ThemeColors = typeof lightColors;

interface ThemeContextType {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  colors: ThemeColors;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemColorScheme = useColorScheme();
  // Golden Hour is a light-first identity — default to light so the warm
  // editorial palette shows even on devices set to dark.
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('theme_preference').then((savedMode) => {
      if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'system') {
        setModeState(savedMode);
      }
      setIsReady(true);
    });
  }, []);

  const setMode = async (newMode: ThemeMode) => {
    setModeState(newMode);
    await AsyncStorage.setItem('theme_preference', newMode);
  };

  const isDark = mode === 'system' ? systemColorScheme === 'dark' : mode === 'dark';
  const colors = isDark ? darkColors : lightColors;

  if (!isReady) return null; // Avoid flicker

  return (
    <ThemeContext.Provider value={{ mode, setMode, colors, isDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
