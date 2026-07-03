import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Info } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { ExtrudedText } from "@/components/ui";

const mono = {
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
} as const;

const sections = [
  {
    title: "Service Use",
    body: "We Outside provides restaurant discovery, planning, and social coordination tools. Availability, pricing, and popularity indicators can change and should be confirmed before visiting.",
  },
  {
    title: "User Content",
    body: "Reviews, poll votes, uploads, and profile details you submit may appear in the product where applicable. Photo uploads are moderated before public display.",
  },
  {
    title: "Account Actions",
    body: "You are responsible for activity on your account. You can sign out, export your data, or delete your account directly from settings.",
  },
];

export default function TermsOfServiceScreen() {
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
            Terms Of Service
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
        <Info size={16} color={colors.accent} />
        <Text
          style={{
            flex: 1,
            fontFamily: mono.default,
            fontSize: 11,
            color: colors.textSecondary,
            lineHeight: 18,
          }}
        >
          This screen summarizes the current in-app terms for using the product
          and participating in community features.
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
