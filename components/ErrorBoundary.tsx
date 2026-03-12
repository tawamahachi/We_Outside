import React from 'react';
import { View, Text, Pressable, Platform, Appearance } from 'react-native';
import { lightColors, darkColors } from '@/context/ThemeContext';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

interface State {
  hasError: boolean;
  errorMessage: string;
}

interface Props {
  children: React.ReactNode;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message ?? 'Unknown error' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    
    // Safely fallback to Appearance since we are outside the provider bounds
    const isDark = Appearance.getColorScheme() === 'dark';
    const colors = isDark ? darkColors : lightColors;

    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 }}>
        <View style={{
          borderWidth: 1, borderColor: colors.textPrimary, padding: 32, width: '100%',
          shadowColor: colors.textPrimary, shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0,
        }}>
          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 3, marginBottom: 8 }}>// unhandled error</Text>
          <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 16 }}>APP ERROR_</Text>
          <View style={{ borderWidth: 1, borderColor: colors.border, padding: 12, marginBottom: 24 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, lineHeight: 16 }} numberOfLines={4}>
              {this.state.errorMessage}
            </Text>
          </View>
          <Pressable
            onPress={this.handleReload}
            style={{
              borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary,
              paddingVertical: 14, alignItems: 'center',
            }}
          >
            <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: colors.background, letterSpacing: 4 }}>
              [ RELOAD ]
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }
}
