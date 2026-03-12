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
  cardShadow: '#3D3830'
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
  cardShadow: '#000000'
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
