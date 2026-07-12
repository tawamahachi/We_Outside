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

const LAST_UPDATED = "12 July 2026";

const sections = [
  {
    title: "Who We Are",
    body: "We Outside is operated from Harare, Zimbabwe, and is the data controller for the personal information described in this policy. We process personal information in line with Zimbabwe's Cyber and Data Protection Act [Chapter 12:07]. Questions or requests: hello@weoutside.co.zw.",
  },
  {
    title: "What We Collect",
    body: "Account identity: your email address, and if you sign in with Google, the name and profile picture Google shares. Content you create: saved plans, saved spots, reviews, poll votes, and photos you choose to upload. Service records: AI credit usage counts, visit history, and XP needed to run the app. Device data: a push notification token, only if you turn notifications on. We do not use third-party analytics or advertising trackers.",
  },
  {
    title: "Location",
    body: "If you grant location permission, your device position is used to centre the map and rank venues near you. Approximate coordinates may be included in an AI request when you ask for plans around your location. We do not build or store a history of your movements, and you can use the app with location denied.",
  },
  {
    title: "AI Processing",
    body: "When you generate a plan or chat with the concierge, your request and relevant venue data are sent to a third-party AI provider (DeepSeek) to produce the response. Please do not include sensitive personal information in AI chats. AI output is generated automatically and may be inaccurate.",
  },
  {
    title: "Processors We Use",
    body: "Supabase hosts our database, authentication, and functions. Resend delivers sign-in codes and welcome emails. DeepSeek processes AI requests. Google provides optional sign-in. Expo delivers push notifications. Vercel hosts the web app. Each provider receives only the data needed for its role.",
  },
  {
    title: "Cross-Border Transfers",
    body: "Our service providers store data on servers located outside Zimbabwe. By creating an account you consent to this transfer, as provided for under section 28 of the Cyber and Data Protection Act. We only use established providers that apply recognised security and confidentiality safeguards.",
  },
  {
    title: "How We Use Your Data",
    body: "To operate and personalise the service, remember your saved places and plans, enforce fair-use limits and moderation, prevent abuse, and send transactional email (sign-in codes and a one-time welcome email). We do not sell personal information and we do not send marketing email.",
  },
  {
    title: "Retention",
    body: "Your data is kept while your account is active. When you delete your account from settings, your personal data is removed from our systems; residual copies in encrypted backups are purged in the normal backup cycle.",
  },
  {
    title: "Your Rights",
    body: "Under the Cyber and Data Protection Act you may access, correct, or delete your personal information, object to processing, and withdraw consent. Settings includes self-service tools to export your data, reset AI planning memory, and permanently delete your account. You may also lodge a complaint with POTRAZ, Zimbabwe's data protection authority.",
  },
  {
    title: "Security",
    body: "Data is encrypted in transit. On your device, sessions are encrypted using the platform keychain or keystore. Access to production data is restricted. If a data breach occurs that affects you, we will notify the data protection authority and affected users as required by Zimbabwean law.",
  },
  {
    title: "Age Requirement",
    body: "We Outside features venues that serve alcohol and is intended for users aged 18 and over. We do not knowingly collect data from anyone under 18; if we learn we have, we will delete it.",
  },
  {
    title: "Changes & Contact",
    body: "We will update the date above when this policy changes and flag material changes in the app. Contact hello@weoutside.co.zw for any privacy request — we aim to respond within a reasonable time as required by law.",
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
          Last updated: {LAST_UPDATED}. This policy explains what personal data
          We Outside collects, how it is used, and your rights under Zimbabwe's
          Cyber and Data Protection Act [Chapter 12:07].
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
