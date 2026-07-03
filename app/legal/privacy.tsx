import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Shield } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { ExtrudedText } from "@/components/ui";

const mono = {
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
} as const;

const sections = [
  {
    title: "What We Store",
    body: "We store your account identity, saved plans, saved spots, reviews, visits, push token preferences, and optional uploaded photos needed to operate the app.",
  },
  {
    title: "How It Is Used",
    body: "Your data is used to personalize recommendations, power saved history, support social sharing, and maintain safety features such as moderation and rate limits.",
  },
  {
    title: "Your Controls",
    body: "From settings you can export your data, reset local planning memory, clear caches, manage exclusions, and permanently delete your account.",
  },
];

export default function PrivacyPolicyScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
    >
      <ExtrudedText
        fontSize={16}
        depth={3}
        letterSpacing={-1}
        color={colors.textPrimary}
        shadowColor={colors.accent}
        style={{ marginTop: 36 }}
      >
        WE OUTSIDE
      </ExtrudedText>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          marginTop: 20,
          marginBottom: 20,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          style={{
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: colors.textPrimary,
          }}
        >
          <ArrowLeft size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: mono.default,
              fontSize: 10,
              color: colors.accent,
              letterSpacing: 2,
            }}
          >
            // legal
          </Text>
          <Text
            style={{
              fontFamily: mono.default,
              fontSize: 22,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            Privacy Policy
          </Text>
        </View>
      </View>

      <View
        style={{
          borderWidth: 1.5,
          borderColor: colors.textPrimary,
          borderRadius: 8,
          backgroundColor: colors.surface,
          padding: 16,
          marginBottom: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <Shield size={16} color={colors.accent} />
        <Text
          style={{
            flex: 1,
            fontFamily: mono.default,
            fontSize: 11,
            color: colors.textSecondary,
            lineHeight: 18,
          }}
        >
          This in-app summary explains the core data handling behaviors exposed
          by the current product build.
        </Text>
      </View>

      <View style={{ gap: 12 }}>
        {sections.map((section) => (
          <View
            key={section.title}
            style={{
              borderWidth: 1.5,
              borderColor: colors.textPrimary,
              borderRadius: 8,
              backgroundColor: colors.surface,
              padding: 16,
            }}
          >
            <Text
              style={{
                fontFamily: mono.default,
                fontSize: 12,
                fontWeight: "900",
                color: colors.accent,
                textTransform: "uppercase",
                marginBottom: 8,
                letterSpacing: 1,
              }}
            >
              {section.title}
            </Text>
            <Text
              style={{
                fontFamily: mono.default,
                fontSize: 11,
                color: colors.textSecondary,
                lineHeight: 18,
              }}
            >
              {section.body}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
