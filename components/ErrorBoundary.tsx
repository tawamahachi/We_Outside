import React from "react";
import { View, Text, Pressable, Platform } from "react-native";
import { trackError } from "@/lib/analytics";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

interface State {
  hasError: boolean;
  errorMessage: string;
  retryKey: number;
}

interface Props {
  children: React.ReactNode;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: "", retryKey: 0 };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message ?? "Unknown error",
      retryKey: 0,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary]", error, info);
    trackError(error, { componentStack: info.componentStack }).catch(() => {});
  }

  handleReload = () => {
    this.setState((current) => ({
      hasError: false,
      errorMessage: "",
      retryKey: current.retryKey + 1,
    }));
  };

  render() {
    if (!this.state.hasError) {
      return (
        <React.Fragment key={this.state.retryKey}>
          {this.props.children}
        </React.Fragment>
      );
    }

    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#000",
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 24,
        }}
      >
        <View
          style={{
            borderWidth: 1,
            borderColor: "#FFF",
            padding: 32,
            width: "100%",
            shadowColor: "#FFF",
            shadowOffset: { width: 4, height: 4 },
            shadowOpacity: 1,
            shadowRadius: 0,
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 9,
              color: "#777",
              letterSpacing: 3,
              marginBottom: 8,
            }}
          >
            // something went wrong
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 22,
              fontWeight: "900",
              color: "#FFF",
              textTransform: "uppercase",
              letterSpacing: 2,
              marginBottom: 12,
            }}
          >
            Something Went Wrong
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: "#AAA",
              lineHeight: 18,
              marginBottom: 16,
            }}
          >
            The app hit an unexpected error. You can retry from here without
            restarting the session.
          </Text>
          <View
            style={{
              borderWidth: 1,
              borderColor: "#333",
              padding: 12,
              marginBottom: 24,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: "#999",
                lineHeight: 16,
              }}
              numberOfLines={4}
            >
              {this.state.errorMessage}
            </Text>
          </View>
          <Pressable
            onPress={this.handleReload}
            style={{
              borderWidth: 1,
              borderColor: "#FFF",
              backgroundColor: "#FFF",
              paddingVertical: 14,
              alignItems: "center",
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 12,
                fontWeight: "900",
                color: "#000",
                letterSpacing: 4,
              }}
            >
              [ TRY AGAIN ]
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }
}
