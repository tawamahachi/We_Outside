import { useState, useRef } from "react";
import { View, Text, Pressable, Dimensions, Animated, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTheme } from "@/context/ThemeContext";
import { WebSafeSlider } from "@/components/WebSafeSlider";
import { SoftCard, PressableScale, BrandMark } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { VIBE_DEFS } from "@/lib/vibes";

const { width: SCREEN_W } = Dimensions.get("window");

export const ONBOARDING_KEY = "@onboarding_complete";
export const USER_PREFS_KEY = "@user_prefs";

export interface UserPrefs {
  vibes: string[];
  budget: number;
  people: number;
}

const VIBES = VIBE_DEFS.map((v) => v.key.replace(/^./, (c) => c.toUpperCase()));

const STEP_META = [
  { tag: "Step 1 of 3", title: "What's your\nvibe?", blurb: "Select all that apply — we'll personalise your picks." },
  { tag: "Step 2 of 3", title: "What's your\nbudget?", blurb: "We'll use this as your default outing budget." },
  { tag: "Step 3 of 3", title: "How big's\nyour crew?", blurb: "This sets your default party size for AI planning." },
];

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  const [step, setStep] = useState(0);
  const [vibes, setVibes] = useState<string[]>(["Cozy"]);
  const [budget, setBudget] = useState(50);
  const [people, setPeople] = useState(2);

  const translateX = useRef(new Animated.Value(0)).current;

  const animateToStep = (nextStep: number, direction: "forward" | "back") => {
    const outDir = direction === "forward" ? -SCREEN_W : SCREEN_W;
    const inDir = direction === "forward" ? SCREEN_W : -SCREEN_W;
    Animated.timing(translateX, { toValue: outDir, duration: 240, useNativeDriver: true }).start(() => {
      translateX.setValue(inDir);
      setStep(nextStep);
      Animated.timing(translateX, { toValue: 0, duration: 240, useNativeDriver: true }).start();
    });
  };

  const goNext = () => animateToStep(step + 1, "forward");
  const goBack = () => animateToStep(step - 1, "back");

  const finish = async (skip = false) => {
    await AsyncStorage.setItem(ONBOARDING_KEY, "true");
    if (!skip) {
      const prefs: UserPrefs = { vibes, budget, people };
      await AsyncStorage.setItem(USER_PREFS_KEY, JSON.stringify(prefs));
    }
    router.replace("/" as any);
  };

  const toggleVibe = (v: string) =>
    setVibes((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));

  const meta = STEP_META[step];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Brand header */}
      <View style={{ paddingTop: 70, paddingHorizontal: 28, alignItems: "center" }}>
        <BrandMark size={40} style={{ marginBottom: 12 }} />
        <Text style={{ fontFamily: serif, fontSize: 32, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.8 }}>
          We Outside
        </Text>
        <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 4 }}>
          Your city, planned beautifully.
        </Text>
      </View>

      {/* Progress dots */}
      <View style={{ flexDirection: "row", gap: 6, alignSelf: "center", paddingTop: 28 }}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{
              width: i === step ? 28 : 7,
              height: 7,
              borderRadius: RADIUS.pill,
              backgroundColor: i === step ? colors.accent : colors.border,
            }}
          />
        ))}
      </View>

      <Animated.View style={{ flex: 1, transform: [{ translateX }], paddingHorizontal: 24, paddingTop: 36 }}>
        <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.accent, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>
          {meta.tag}
        </Text>
        <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.6, marginBottom: 6 }}>
          {meta.title}
        </Text>
        <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginBottom: 30, lineHeight: 19 }}>
          {meta.blurb}
        </Text>

        {/* STEP 0 — vibes */}
        {step === 0 && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 12 }}
            showsVerticalScrollIndicator={false}
          >
            {VIBES.map((v) => {
              const active = vibes.includes(v);
              return (
                <PressableScale
                  key={v}
                  onPress={() => toggleVibe(v)}
                  style={{
                    borderRadius: RADIUS.pill,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    backgroundColor: active ? colors.accent : colors.surface,
                    ...(active ? { ...SOFT_SHADOW_SM, shadowColor: colors.accent, shadowOpacity: 0.35 } : SOFT_SHADOW_SM),
                  }}
                >
                  <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: active ? "#FFFFFF" : colors.textPrimary }}>
                    {v}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        )}

        {/* STEP 1 — budget */}
        {step === 1 && (
          <SoftCard contentStyle={{ padding: 28 }}>
            <Text style={{ fontFamily: serif, fontSize: 54, fontWeight: "600", color: colors.textPrimary, marginBottom: 18, letterSpacing: -1 }}>
              ${budget}
            </Text>
            <WebSafeSlider
              minimumValue={10}
              maximumValue={300}
              step={5}
              value={budget}
              onValueChange={(v: number) => setBudget(Math.round(v))}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.accent}
              style={{ width: "100%", height: 30 }}
            />
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
              <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>Easy does it</Text>
              <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>Treat yourself</Text>
            </View>
          </SoftCard>
        )}

        {/* STEP 2 — crew */}
        {step === 2 && (
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => {
              const active = people === n;
              return (
                <SoftCard
                  key={n}
                  onPress={() => setPeople(n)}
                  fill={active ? colors.accent : colors.surface}
                  style={{ flex: 1 }}
                  contentStyle={{ paddingVertical: 22, alignItems: "center" }}
                >
                  <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: active ? "#FFFFFF" : colors.textPrimary }}>
                    {n === 5 ? "5+" : String(n)}
                  </Text>
                </SoftCard>
              );
            })}
          </View>
        )}
      </Animated.View>

      {/* Nav row */}
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 24, paddingBottom: 52, paddingTop: 16, alignItems: "center" }}>
        {step > 0 && (
          <Pressable
            onPress={goBack}
            style={{
              paddingVertical: 16,
              paddingHorizontal: 20,
              borderRadius: RADIUS.soft,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Text style={{ fontFamily: sans, fontSize: 15, color: colors.textSecondary }}>←</Text>
          </Pressable>
        )}
        <Pressable
          onPress={step < 2 ? goNext : () => finish(false)}
          style={{
            flex: 1,
            borderRadius: RADIUS.xl,
            backgroundColor: colors.accent,
            paddingVertical: 17,
            alignItems: "center",
            ...SOFT_SHADOW_SM,
            shadowColor: colors.accent,
            shadowOpacity: 0.4,
          }}
        >
          <Text style={{ fontFamily: sans, fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>
            {step < 2 ? "Next →" : "Let's go →"}
          </Text>
        </Pressable>
        <Pressable onPress={() => finish(true)} style={{ paddingVertical: 16, paddingHorizontal: 12 }}>
          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary }}>Skip</Text>
        </Pressable>
      </View>
    </View>
  );
}
