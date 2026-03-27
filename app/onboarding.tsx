import { useState, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  Platform,
  Dimensions,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTheme } from "@/context/ThemeContext";
import { WebSafeSlider } from "@/components/WebSafeSlider";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});
const { width: SCREEN_W } = Dimensions.get("window");

export const ONBOARDING_KEY = "@onboarding_complete";
export const USER_PREFS_KEY = "@user_prefs";

export interface UserPrefs {
  vibes: string[];
  budget: number;
  people: number;
}

const VIBES = [
  "COZY",
  "LIVELY",
  "ROMANTIC",
  "OUTDOOR",
  "FAMILY",
  "UPSCALE",
  "QUICK GRAB",
  "FINE DINING",
  "HIDDEN GEM",
  "CHAOTIC",
];

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  const [step, setStep] = useState(0);
  const [vibes, setVibes] = useState<string[]>(["COZY"]);
  const [budget, setBudget] = useState(50);
  const [people, setPeople] = useState(2);

  // Animate slide on step change
  const translateX = useRef(new Animated.Value(0)).current;
  const animateToStep = (nextStep: number, direction: "forward" | "back") => {
    const outDir = direction === "forward" ? -SCREEN_W : SCREEN_W;
    const inDir = direction === "forward" ? SCREEN_W : -SCREEN_W;
    Animated.timing(translateX, {
      toValue: outDir,
      duration: 250,
      useNativeDriver: true,
    }).start(() => {
      translateX.setValue(inDir);
      setStep(nextStep);
      Animated.timing(translateX, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start();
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
    setVibes((prev) =>
      prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v],
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Progress dots */}
      <View
        style={{
          flexDirection: "row",
          gap: 6,
          alignSelf: "center",
          paddingTop: 60,
        }}
      >
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{
              width: i === step ? 28 : 8,
              height: 8,
              backgroundColor: i === step ? colors.textPrimary : colors.border,
            }}
          />
        ))}
      </View>

      {/* Animated slide content */}
      <Animated.View
        style={{
          flex: 1,
          transform: [{ translateX }],
          paddingHorizontal: 24,
          paddingTop: 40,
        }}
      >
        {/* ── STEP 0: VIBES ── */}
        {step === 0 && (
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                letterSpacing: 4,
                marginBottom: 8,
              }}
            >
              STEP 1 / 3
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 30,
                fontWeight: "900",
                color: colors.textPrimary,
                textTransform: "uppercase",
                marginBottom: 4,
              }}
            >
              WHAT'S YOUR{"\n"}VIBE?
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
                marginBottom: 28,
                lineHeight: 18,
              }}
            >
              SELECT ALL THAT APPLY. WE'LL CUSTOMISE YOUR PICKS.
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {VIBES.map((v) => {
                const active = vibes.includes(v);
                return (
                  <Pressable
                    key={v}
                    onPress={() => toggleVibe(v)}
                    style={({ pressed }) => ({
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      backgroundColor: active
                        ? colors.textPrimary
                        : colors.background,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 11,
                        fontWeight: "700",
                        color: active ? colors.background : colors.textPrimary,
                      }}
                    >
                      {v}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* ── STEP 1: BUDGET ── */}
        {step === 1 && (
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                letterSpacing: 4,
                marginBottom: 8,
              }}
            >
              STEP 2 / 3
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 30,
                fontWeight: "900",
                color: colors.textPrimary,
                textTransform: "uppercase",
                marginBottom: 4,
              }}
            >
              WHAT'S YOUR{"\n"}BUDGET?
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
                marginBottom: 28,
                lineHeight: 18,
              }}
            >
              WE'LL USE THIS AS YOUR DEFAULT OUTING BUDGET.
            </Text>
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                padding: 24,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 52,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  marginBottom: 16,
                }}
              >
                ${budget}
              </Text>
              <WebSafeSlider
                minimumValue={10}
                maximumValue={300}
                step={5}
                value={budget}
                onValueChange={(v: number) => setBudget(Math.round(v))}
                minimumTrackTintColor={colors.textPrimary}
                maximumTrackTintColor={colors.border}
                thumbTintColor={colors.textPrimary}
                style={{ width: "100%", height: 30 }}
              />
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  marginTop: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                  }}
                >
                  $ BROKE
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                  }}
                >
                  $$$ BALLIN'
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* ── STEP 2: CREW SIZE ── */}
        {step === 2 && (
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                letterSpacing: 4,
                marginBottom: 8,
              }}
            >
              STEP 3 / 3
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 30,
                fontWeight: "900",
                color: colors.textPrimary,
                textTransform: "uppercase",
                marginBottom: 4,
              }}
            >
              HOW BIG'S{"\n"}YOUR CREW?
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
                marginBottom: 28,
                lineHeight: 18,
              }}
            >
              THIS SETS YOUR DEFAULT PARTY SIZE FOR AI PLANNING.
            </Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {[1, 2, 3, 4, 5].map((n) => {
                const active = people === n;
                return (
                  <Pressable
                    key={n}
                    onPress={() => setPeople(n)}
                    style={({ pressed }) => ({
                      flex: 1,
                      paddingVertical: 22,
                      alignItems: "center",
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      backgroundColor: active
                        ? colors.textPrimary
                        : colors.background,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 22,
                        fontWeight: "900",
                        color: active ? colors.background : colors.textPrimary,
                      }}
                    >
                      {n === 5 ? "5+" : String(n)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </Animated.View>

      {/* Nav row */}
      <View
        style={{
          flexDirection: "row",
          gap: 8,
          paddingHorizontal: 24,
          paddingBottom: 48,
          paddingTop: 16,
          alignItems: "center",
        }}
      >
        {step > 0 && (
          <Pressable
            onPress={goBack}
            style={{
              paddingVertical: 16,
              paddingHorizontal: 20,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 12,
                fontWeight: "900",
                color: colors.textSecondary,
              }}
            >
              ←
            </Text>
          </Pressable>
        )}
        <Pressable
          onPress={step < 2 ? goNext : () => finish(false)}
          style={({ pressed }) => ({
            flex: 1,
            paddingVertical: 16,
            alignItems: "center",
            borderWidth: 1,
            borderColor: colors.textPrimary,
            backgroundColor: colors.textPrimary,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 12,
              fontWeight: "900",
              color: colors.background,
              letterSpacing: 3,
            }}
          >
            {step < 2 ? "NEXT →" : "LET'S GO →"}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => finish(true)}
          style={{ paddingVertical: 16, paddingHorizontal: 16 }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
              letterSpacing: 2,
            }}
          >
            SKIP
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
