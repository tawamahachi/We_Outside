import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import type { ElementType } from "react";
import { useTheme } from "@/context/ThemeContext";
import { DesktopContainer } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

export interface LegalSection {
  title: string;
  body: string;
}

interface LegalPageProps {
  title: string;
  icon: ElementType;
  intro: string;
  sections: LegalSection[];
}

/** Shared Golden Hour layout for the public legal pages (privacy / terms). */
export function LegalPage({ title, icon: Icon, intro, sections }: LegalPageProps) {
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 60 }}
      showsVerticalScrollIndicator={false}
    >
      <DesktopContainer maxWidth={680}>
        <View style={{ paddingHorizontal: 20 }}>
          {/* Header */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 60, marginBottom: 20 }}>
            <Pressable
              onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
              style={{
                width: 36,
                height: 36,
                borderRadius: RADIUS.soft,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.surface,
                ...SOFT_SHADOW_SM,
              }}
            >
              <ArrowLeft size={16} color={colors.textPrimary} />
            </Pressable>
            <Text style={{ flex: 1, fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary }}>
              {title}
            </Text>
          </View>

          {/* Intro note */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              backgroundColor: colors.surface,
              borderRadius: RADIUS.xl,
              padding: 16,
              marginBottom: 28,
              ...SOFT_SHADOW_SM,
            }}
          >
            <Icon size={16} color={colors.accent} />
            <Text style={{ flex: 1, fontFamily: sans, fontSize: 12, color: colors.textSecondary, lineHeight: 18 }}>
              {intro}
            </Text>
          </View>

          {/* Sections as editorial prose */}
          <View style={{ gap: 24 }}>
            {sections.map((section) => (
              <View key={section.title}>
                <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "600", color: colors.textPrimary, marginBottom: 6 }}>
                  {section.title}
                </Text>
                <Text style={{ fontFamily: sans, fontSize: 14, color: colors.textSecondary, lineHeight: 21 }}>
                  {section.body}
                </Text>
              </View>
            ))}
          </View>

          <Text
            style={{
              fontFamily: sans,
              fontSize: 11,
              color: colors.textSecondary,
              textAlign: "center",
              marginTop: 36,
            }}
          >
            We Outside · Harare
          </Text>
        </View>
      </DesktopContainer>
    </ScrollView>
  );
}
