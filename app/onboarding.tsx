import { useState, useRef } from "react";
import { View, Text, Pressable, Platform, Dimensions, Animated } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTheme } from "@/context/ThemeContext";
import { WebSafeSlider } from "@/components/WebSafeSlider";
import { OffsetShadowCard, PressableScale, ExtrudedText, ScanlineOverlay } from "@/components/ui";
import { mono, TRACK, DEPTH } from "@/lib/design";

const { width: SCREEN_W } = Dimensions.get("window");

export const ONBOARDING_KEY = "@onboarding_complete";
export const USER_PREFS_KEY = "@user_prefs";

export interface UserPrefs {
  vibes: string[];
  budget: number;
  people: number;
}

const VIBES = [
  "COZY", "LIVELY", "ROMANTIC", "OUTDOOR", "FAMILY",
  "UPSCALE", "QUICK GRAB", "FINE DINING", "HIDDEN GEM", "CHAOTIC",
];

const STEP_META = [
  { tag: "STEP 1 / 3", title: "WHAT'S YOUR\nVIBE?", blurb: "SELECT ALL THAT APPLY. WE'LL CUSTOMISE YOUR PICKS." },
  { tag: "STEP 2 / 3", title: "WHAT'S YOUR\nBUDGET?", blurb: "WE'LL USE THIS AS YOUR DEFAULT OUTING BUDGET." },
  { tag: "STEP 3 / 3", title: "HOW BIG'S\nYOUR CREW?", blurb: "THIS SETS YOUR DEFAULT PARTY SIZE FOR AI PLANNING." },
];

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  const [step, setStep] = useState(0);
  const [vibes, setVibes] = useState<string[]>(["COZY"]);
  const [budget, setBudget] = useState(50);
  const [people, setPeople] = useState(2);

  const translateX = useRef(new Animated.Value(0)).current;
  const animateToStep = (nextStep: number, direction: "forward" | "back") => {
    const outDir = direction === "forward" ? -SCREEN_W : SCREEN_W;
    const inDir = direction === "forward" ? SCREEN_W : -SCREEN_W;
    Animated.timing(translateX, { toValue: outDir, duration: 250, useNativeDriver: true }).start(() => {
      translateX.setValue(inDir);
      setStep(nextStep);
      Animated.timing(translateX, { toValue: 0, duration: 250, useNativeDriver: true }).start();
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
      <View style={{ paddingTop: 64, paddingHorizontal: 24, alignItems: "center" }}>
        <ExtrudedText color={colors.textPrimary} shadowColor={colors.accent} fontSize={28} depth={3} step={1.5}>
          WE OUTSIDE
        </ExtrudedText>
      </View>

      {/* Progress dots */}
      <View style={{ flexDirection: "row", gap: 6, alignSelf: "center", paddingTop: 22 }}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{
              width: i === step ? 30 : 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: i === step ? colors.accent : colors.border,
            }}
          />
        ))}
      </View>

      <Animated.View style={{ flex: 1, transform: [{ translateX }], paddingHorizontal: 24, paddingTop: 34 }}>
        <Text style={{ fontFamily: mono, fontSize: 9, color: colors.accent, letterSpacing: TRACK.wide, marginBottom: 8 }}>
          {meta.tag}
        </Text>
        <Text style={{ fontFamily: mono, fontSize: 30, fontWeight: "900", color: colors.textPrimary, textTransform: "uppercase", marginBottom: 6 }}>
          {meta.title}
        </Text>
        <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginBottom: 28, lineHeight: 18 }}>
          {meta.blurb}
        </Text>

        {/* STEP 0 — vibes */}
        {step === 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {VIBES.map((v) => {
              const active = vibes.includes(v);
              return (
                <PressableScale
                  key={v}
                  onPress={() => toggleVibe(v)}
                  style={{
                    borderWidth: 1.5,
                    borderColor: colors.textPrimary,
                    borderRadius: 4,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    backgroundColor: active ? colors.accent : colors.surface,
                  }}
                >
                  <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: "700", color: active ? colors.background : colors.textPrimary, letterSpacing: 1 }}>
                    {v}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        )}

        {/* STEP 1 — budget */}
        {step === 1 && (
          <OffsetShadowCard fill={colors.surface} contentStyle={{ padding: 24, overflow: "hidden" }}>
            <ScanlineOverlay opacity={0.04} />
            <Text style={{ fontFamily: mono, fontSize: 52, fontWeight: "900", color: colors.textPrimary, marginBottom: 16 }}>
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
              thumbTintColor={colors.textPrimary}
              style={{ width: "100%", height: 30 }}
            />
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>$ BROKE</Text>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>$$$ BALLIN'</Text>
            </View>
          </OffsetShadowCard>
        )}

        {/* STEP 2 — crew */}
        {step === 2 && (
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => {
              const active = people === n;
              return (
                <View key={n} style={{ flex: 1 }}>
                  <OffsetShadowCard
                    depth={DEPTH.sm}
                    fill={active ? colors.accent : colors.surface}
                    onPress={() => setPeople(n)}
                    contentStyle={{ paddingVertical: 22, alignItems: "center" }}
                  >
                    <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: "900", color: active ? colors.background : colors.textPrimary }}>
                      {n === 5 ? "5+" : String(n)}
                    </Text>
                  </OffsetShadowCard>
                </View>
              );
            })}
          </View>
        )}
      </Animated.View>

      {/* Nav row */}
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 24, paddingBottom: 48, paddingTop: 16, alignItems: "center" }}>
        {step > 0 && (
          <Pressable onPress={goBack} style={{ paddingVertical: 16, paddingHorizontal: 20, borderWidth: 1.5, borderColor: colors.border, borderRadius: 4 }}>
            <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: "900", color: colors.textSecondary }}>←</Text>
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          <OffsetShadowCard
            depth={DEPTH.sm}
            fill={colors.textPrimary}
            shadowColor={colors.accent}
            onPress={step < 2 ? goNext : () => finish(false)}
            contentStyle={{ paddingVertical: 16, alignItems: "center" }}
          >
            <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: "900", color: colors.background, letterSpacing: 3 }}>
              {step < 2 ? "NEXT →" : "LET'S GO →"}
            </Text>
          </OffsetShadowCard>
        </View>
        <Pressable onPress={() => finish(true)} style={{ paddingVertical: 16, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>SKIP</Text>
        </Pressable>
      </View>
    </View>
  );
}
