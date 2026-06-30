import { useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { Sparkles, MapPin, Heart } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { serif, sans, RADIUS, SOFT_SHADOW_SM, SOFT_SHADOW } from "@/lib/design";
import { ONBOARDING_KEY } from "@/app/onboarding";
import AsyncStorage from "@react-native-async-storage/async-storage";

const FEATURES = [
  {
    Icon: Sparkles,
    title: "Plan your night",
    blurb: "AI builds your perfect outing in seconds — tailored to your vibe, budget, and crew.",
  },
  {
    Icon: MapPin,
    title: "Live local picks",
    blurb: "Real spots in Harare with live occupancy. Know where's buzzing before you leave.",
  },
  {
    Icon: Heart,
    title: "Your vibe, sorted",
    blurb: "Save places, track your taste, and get smarter recs the more you explore.",
  },
] as const;

export default function LandingScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // If already onboarded (e.g. returned to landing somehow), skip straight to app
  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_KEY).then((done) => {
      if (done) router.replace("/" as any);
    });
  }, []);

  const handleTryIt = () => {
    router.replace("/onboarding" as any);
  };

  // Mark setup as done so returning users land in the app, not back here
  const handleSignIn = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, "true");
    router.replace("/(tabs)/profile" as any);
  };

  const s = styles(colors);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[s.container, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Hero ── */}
      <Animated.View entering={FadeInUp.delay(60).duration(520)} style={s.hero}>
        {/* Decorative accent bar */}
        <View style={s.accentBar} />

        <Text style={s.wordmark}>WE{"\n"}OUTSIDE</Text>

        <Text style={s.tagline}>Your city, planned beautifully.</Text>

        <View style={s.locationPill}>
          <MapPin size={11} color={colors.accent} strokeWidth={2} />
          <Text style={s.locationText}>Harare, Zimbabwe</Text>
        </View>
      </Animated.View>

      {/* ── Features ── */}
      <Animated.View entering={FadeInDown.delay(180).duration(480)} style={s.featuresSection}>
        {FEATURES.map(({ Icon, title, blurb }, i) => (
          <Animated.View
            key={title}
            entering={FadeInDown.delay(220 + i * 80).duration(440)}
            style={s.featureRow}
          >
            <View style={s.featureIconWrap}>
              <Icon size={18} color={colors.accent} strokeWidth={1.8} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.featureTitle}>{title}</Text>
              <Text style={s.featureBlurb}>{blurb}</Text>
            </View>
          </Animated.View>
        ))}
      </Animated.View>

      {/* ── Divider ── */}
      <Animated.View entering={FadeInDown.delay(460).duration(360)} style={s.divider} />

      {/* ── CTAs ── */}
      <Animated.View entering={FadeInDown.delay(500).duration(400)} style={s.ctaSection}>
        <Pressable
          onPress={handleTryIt}
          style={({ pressed }) => [s.tryBtn, pressed && { opacity: 0.88, transform: [{ scale: 0.985 }] }]}
        >
          <Text style={s.tryBtnText}>Try it free  →</Text>
        </Pressable>

        <View style={s.signInRow}>
          <Text style={s.signInLabel}>Already a member?</Text>
          <Pressable onPress={handleSignIn} hitSlop={10}>
            <Text style={s.signInLink}>Sign in</Text>
          </Pressable>
        </View>
      </Animated.View>

      {/* ── Footer note ── */}
      <Animated.View entering={FadeInDown.delay(580).duration(360)} style={s.footer}>
        <Text style={s.footerText}>No account needed to explore.</Text>
      </Animated.View>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>["colors"]) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 28,
      gap: 0,
    },

    /* Hero */
    hero: {
      paddingBottom: 36,
    },
    accentBar: {
      width: 40,
      height: 4,
      borderRadius: RADIUS.pill,
      backgroundColor: colors.accent,
      marginBottom: 28,
    },
    wordmark: {
      fontFamily: serif,
      fontSize: 62,
      fontWeight: "700",
      color: colors.textPrimary,
      letterSpacing: -2,
      lineHeight: 64,
      marginBottom: 16,
    },
    tagline: {
      fontFamily: sans,
      fontSize: 17,
      color: colors.textSecondary,
      lineHeight: 24,
      marginBottom: 14,
    },
    locationPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    locationText: {
      fontFamily: sans,
      fontSize: 11,
      fontWeight: "500",
      color: colors.textSecondary,
      letterSpacing: 0.3,
    },

    /* Features */
    featuresSection: {
      gap: 2,
      marginBottom: 32,
    },
    featureRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 14,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    featureIconWrap: {
      width: 38,
      height: 38,
      borderRadius: RADIUS.soft,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.border,
      marginTop: 1,
      ...SOFT_SHADOW_SM,
    },
    featureTitle: {
      fontFamily: serif,
      fontSize: 16,
      fontWeight: "600",
      color: colors.textPrimary,
      marginBottom: 3,
      letterSpacing: -0.3,
    },
    featureBlurb: {
      fontFamily: sans,
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18.5,
    },

    /* Divider */
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginBottom: 28,
    },

    /* CTAs */
    ctaSection: {
      gap: 16,
      marginBottom: 24,
    },
    tryBtn: {
      backgroundColor: colors.accent,
      borderRadius: RADIUS.xl,
      paddingVertical: 18,
      alignItems: "center",
      ...SOFT_SHADOW,
      shadowColor: colors.accent,
      shadowOpacity: 0.38,
    },
    tryBtnText: {
      fontFamily: sans,
      fontSize: 16,
      fontWeight: "700",
      color: "#FFFFFF",
      letterSpacing: 0.2,
    },
    signInRow: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 6,
    },
    signInLabel: {
      fontFamily: sans,
      fontSize: 14,
      color: colors.textSecondary,
    },
    signInLink: {
      fontFamily: sans,
      fontSize: 14,
      fontWeight: "600",
      color: colors.accent,
      textDecorationLine: "underline",
    },

    /* Footer */
    footer: {
      alignItems: "center",
    },
    footerText: {
      fontFamily: sans,
      fontSize: 11,
      color: colors.textSecondary,
      letterSpacing: 0.2,
    },
  });
