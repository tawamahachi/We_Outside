/**
 * Guest sign-in popup — shown when a browsing guest taps a members-only action
 * (AI combos/plans, full menus, concierge, submissions). Centres the real
 * sign-in form over the blurred page the guest was on: they sign in and land
 * back where they were, instead of being navigated off to /(auth)/sign-in.
 * Each screen owns its own `visible` state.
 */

import {
  View,
  Text,
  Modal,
  Platform,
  StyleSheet,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
} from "react-native";
import { BlurView } from "expo-blur";
import { X } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { BrandMark, PressableScale } from "@/components/ui";
import { AuthForm } from "@/components/AuthForm";
import { serif, sans, RADIUS, SOFT_SHADOW } from "@/lib/design";

interface SignInPromptProps {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  message?: string;
}

export function SignInPrompt({
  visible,
  onDismiss,
  title = "Sign in to continue",
  message = "Create a free account — or sign in — to unlock this. Takes a few seconds, no card needed.",
}: SignInPromptProps) {
  const { colors, isDark } = useTheme();

  // ponytail: unmount rather than lean on Modal's exit animation. On
  // react-native-web the fade-out never fires its animationend, so the modal
  // stays painted at opacity 1 with pointerEvents:none — a frozen card over a
  // blurred page that you can't click away. Dropping it keeps the fade-in.
  if (!visible) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      {/* ponytail: blur + scrim, not blur alone. Real backdrop blur only lands
          on web (backdrop-filter) and iOS; inside an Android modal window it
          can no-op, and the scrim alone still reads as "page behind, paused". */}
      <BlurView
        intensity={45}
        tint={isDark ? "dark" : "light"}
        experimentalBlurMethod="dimezisBlurView"
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 20,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Tap-outside-to-dismiss. Sits under the card, so taps that land on
              the card bubble to the ScrollView rather than reaching this. */}
          <Pressable
            accessibilityLabel="Dismiss"
            onPress={onDismiss}
            style={StyleSheet.absoluteFill}
          />

          <View
            style={{
              width: "100%",
              maxWidth: 420,
              backgroundColor: colors.background,
              borderRadius: RADIUS.xxl,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: 24,
              paddingTop: 28,
              paddingBottom: 24,
              ...SOFT_SHADOW,
            }}
          >
            <PressableScale
              onPress={onDismiss}
              hitSlop={8}
              style={{
                position: "absolute",
                top: 14,
                right: 14,
                width: 32,
                height: 32,
                borderRadius: RADIUS.pill,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1,
              }}
            >
              <X size={16} color={colors.textSecondary} />
            </PressableScale>

            <AuthForm
              onSignedIn={onDismiss}
              header={
                <View style={{ alignItems: "center", marginBottom: 28 }}>
                  <BrandMark size={44} style={{ marginBottom: 14 }} />
                  <Text
                    style={{
                      fontFamily: serif,
                      fontSize: 24,
                      fontWeight: "600",
                      color: colors.textPrimary,
                      letterSpacing: -0.6,
                      textAlign: "center",
                    }}
                  >
                    {title}
                  </Text>
                  <Text
                    style={{
                      fontFamily: sans,
                      fontSize: 14,
                      color: colors.textSecondary,
                      lineHeight: 20,
                      textAlign: "center",
                      marginTop: 8,
                    }}
                  >
                    {message}
                  </Text>
                </View>
              }
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
