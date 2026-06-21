import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'light' | 'dark' | 'system';

export const lightColors = {
  background: '#F4F1EA',
  surface: '#E8E2D1',
  textPrimary: '#3D3830',
  textSecondary: '#7A756B',
  border: '#D2C9B3',
  primary: '#8BA390',
  accent: '#D6A278',
  overlay: 'rgba(244, 241, 234, 0.95)',
  textSemi: 'rgba(61, 56, 48, 0.7)',
  cardShadow: '#3D3830',
  // ── Elevated-brutalist depth tokens ──
  // Solid offset "block" shadow colour used by OffsetShadowCard.
  hardShadow: '#3D3830',
  // Frosted glass plate over media / hero.
  glass: 'rgba(244, 241, 234, 0.55)',
  glassBorder: 'rgba(61, 56, 48, 0.25)',
  // Warm hero gradient (top → bottom) painted behind media.
  gradientHero: ['#F4F1EA', '#E8E2D1', '#D9CDB6'] as string[],
  // Accent gradient for primary CTAs / glows.
  gradientAccent: ['#D6A278', '#C98E63', '#8BA390'] as string[],
  glow: 'rgba(214, 162, 120, 0.45)',
  scrim: 'rgba(30, 27, 24, 0.55)',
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
  const [mode, setModeState] = useState<ThemeMode>('system');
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
