import React from 'react';
import { View, Text, Pressable, Platform } from 'react-native';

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
    // Ready for Sentry: Sentry.captureException(error, { extra: info });
    console.error('[ErrorBoundary]', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <View style={{ flex: 1, backgroundColor: '#F4F1EA', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 }}>
        <View style={{
          borderWidth: 1, borderColor: '#3D3830', padding: 32, width: '100%',
          shadowColor: '#3D3830', shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0,
        }}>
          <Text style={{ fontFamily: mono, fontSize: 9, color: '#7A756B', letterSpacing: 3, marginBottom: 8 }}>// unhandled error</Text>
          <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 16 }}>APP ERROR_</Text>
          <View style={{ borderWidth: 1, borderColor: '#D2C9B3', padding: 12, marginBottom: 24 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', lineHeight: 16 }} numberOfLines={4}>
              {this.state.errorMessage}
            </Text>
          </View>
          <Pressable
            onPress={this.handleReload}
            style={{
              borderWidth: 1, borderColor: '#3D3830', backgroundColor: '#3D3830',
              paddingVertical: 14, alignItems: 'center',
            }}
          >
            <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: '#F4F1EA', letterSpacing: 4 }}>
              [ RELOAD ]
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }
}
