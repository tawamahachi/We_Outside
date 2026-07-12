import {
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  Alert,
  Switch,
} from "react-native";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import type { ElementType, ReactNode } from "react";
import {
  ArrowLeft,
  Award,
  ChevronRight,
  Database,
  Download,
  FileText,
  LogIn,
  LogOut,
  RefreshCw,
  Shield,
  ShieldBan,
  Sliders,
  Trash2,
} from "lucide-react-native";
import Constants from "expo-constants";
import { Image } from "expo-image";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import {
  clearTemporaryAppData,
  deleteCurrentAccount,
  resetAiMemory,
  shareCurrentUserDataExport,
} from "@/lib/account";
import { clearSaved } from "@/lib/favourites";
import {
  getNotifPrefs,
  saveNotifPrefs,
  getNotificationPermissionStatus,
} from "@/lib/notifications";
import {
  getCalendarSyncEnabled,
  getPartnerLoyaltyWaitlistEnabled,
  setCalendarSyncEnabled,
} from "@/lib/user-settings";
import { SoftCard, DesktopContainer } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

const DANGER = "#D0534F";

// ponytail: Alert.alert is a no-op in react-native-web, so confirms/notices
// route through window.confirm/alert on web (same pattern as the admin screens).
function confirmDestructive(
  title: string,
  message: string,
  actionLabel: string,
  onConfirm: () => void,
) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: actionLabel, style: "destructive", onPress: onConfirm },
  ]);
}

function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

// ─── Section scaffolding ─────────────────────────────────────────────────────

function SectionTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
      <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary }}>
        {children}
      </Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <SectionTitle>{title}</SectionTitle>
      <SoftCard contentStyle={{ paddingHorizontal: 18, paddingVertical: 6 }}>{children}</SoftCard>
    </View>
  );
}

// ─── Rows ────────────────────────────────────────────────────────────────────

function IconTile({ icon: Icon }: { icon: ElementType }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: `${colors.accent}14`,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon size={16} color={colors.accent} />
    </View>
  );
}

interface RowProps {
  icon: ElementType;
  label: string;
  description?: string;
  onPress: () => void;
  isLast?: boolean;
  disabled?: boolean;
}

function ActionRow({ icon, label, description, onPress, isLast, disabled }: RowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        tapHaptic().catch(() => {});
        onPress();
      }}
      disabled={disabled}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 13,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.border,
        opacity: disabled ? 0.5 : pressed ? 0.6 : 1,
      })}
    >
      <IconTile icon={icon} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "600", color: colors.textPrimary }}>
          {label}
        </Text>
        {description ? (
          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 17 }}>
            {description}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={15} color={colors.textSecondary} />
    </Pressable>
  );
}

interface ToggleRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  isLast?: boolean;
}

function ToggleRow({ label, description, value, onValueChange, isLast }: ToggleRowProps) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 13,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "600", color: colors.textPrimary }}>
          {label}
        </Text>
        {description ? (
          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 17 }}>
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.accent }}
        thumbColor={colors.surface}
        style={{ transform: [{ scale: 0.85 }] }}
      />
    </View>
  );
}

// ─── Theme segmented control ─────────────────────────────────────────────────

const THEME_OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Auto" },
] as const;

function ThemeSegments() {
  const { colors, mode, setMode } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: colors.background,
        padding: 4,
        borderRadius: RADIUS.pill,
      }}
    >
      {THEME_OPTIONS.map((opt) => {
        const active = mode === opt.value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              tapHaptic().catch(() => {});
              setMode(opt.value);
            }}
            style={{
              flex: 1,
              paddingVertical: 9,
              alignItems: "center",
              borderRadius: RADIUS.pill,
              backgroundColor: active ? colors.surface : "transparent",
              ...(active ? SOFT_SHADOW_SM : {}),
            }}
          >
            <Text
              style={{
                fontFamily: sans,
                fontSize: 13,
                fontWeight: active ? "700" : "600",
                color: active ? colors.textPrimary : colors.textSecondary,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user, authLoading, signOut } = useAuth();
  const version = Constants.expoConfig?.version ?? "1.0.0";

  const [notifPicks, setNotifPicks] = useState(true);
  const [notifMatches, setNotifMatches] = useState(true);
  const [notifOffers, setNotifOffers] = useState(false);
  const [syncCalendar, setSyncCalendar] = useState(false);
  const [loyaltyJoined, setLoyaltyJoined] = useState(false);
  const [notifPermission, setNotifPermission] = useState<"granted" | "denied" | "undetermined">("undetermined");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getNotifPrefs().then((p) => {
      setNotifPicks(p.weeklyPicks);
      setNotifMatches(p.itineraryMatches);
      setNotifOffers(p.specialOffers);
    });
    getNotificationPermissionStatus().then(setNotifPermission);
    getCalendarSyncEnabled().then(setSyncCalendar);
    getPartnerLoyaltyWaitlistEnabled().then(setLoyaltyJoined);
  }, []);

  function requireSignedIn(message: string): boolean {
    if (user) return true;
    notify("Sign in required", message);
    return false;
  }

  function handleResetAiMemory() {
    confirmDestructive(
      "Reset AI memory?",
      "This clears your taste anchors, excluded places, and local planning caches.",
      "Reset",
      async () => {
        setBusy("reset");
        try {
          await resetAiMemory();
          notify("AI memory reset", "Your planning preferences and local AI cache have been cleared.");
        } finally {
          setBusy(null);
        }
      },
    );
  }

  function handleClearSaved() {
    confirmDestructive(
      "Clear saved spots?",
      "This removes all your saved venues. It can't be undone.",
      "Clear all",
      async () => {
        await clearSaved();
        notify("Done", "Saved spots cleared.");
      },
    );
  }

  function handleClearCache() {
    setBusy("cache");
    clearTemporaryAppData()
      .then(() => notify("Cache cleared", "Temporary venue and combo caches have been removed."))
      .finally(() => setBusy(null));
  }

  function handleExportData() {
    if (!requireSignedIn("Sign in to export your account data.")) return;
    setBusy("export");
    shareCurrentUserDataExport()
      .catch((error: Error) => notify("Export failed", error.message))
      .finally(() => setBusy(null));
  }

  function handleDeleteAccount() {
    if (!requireSignedIn("Sign in to permanently delete your account.")) return;
    confirmDestructive(
      "Delete account?",
      "This permanently deletes your We Outside account and its associated data.",
      "Delete",
      async () => {
        setBusy("delete");
        try {
          await deleteCurrentAccount();
          notify("Account deleted", "Your account has been deleted from We Outside.");
          router.replace("/");
        } catch (error: any) {
          notify("Delete failed", error?.message ?? "Could not delete your account.");
        } finally {
          setBusy(null);
        }
      },
    );
  }

  const provider =
    user?.app_metadata?.provider === "google" ? "Google account" : "Email code sign-in";
  const initials = (user?.user_metadata?.full_name ?? user?.email ?? "U")
    .charAt(0)
    .toUpperCase();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
    >
      <DesktopContainer maxWidth={680}>
        {/* Header */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            paddingHorizontal: 20,
            paddingTop: 60,
            paddingBottom: 24,
          }}
        >
          <Pressable
            onPress={() => {
              tapHaptic().catch(() => {});
              router.back();
            }}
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
          <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary }}>
            Settings
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, gap: 26 }}>
          {/* Account */}
          {user ? (
            <SoftCard contentStyle={{ padding: 18 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: "#C4956A",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                  }}
                >
                  {user.user_metadata?.avatar_url ? (
                    <Image
                      source={{ uri: user.user_metadata.avatar_url }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="cover"
                    />
                  ) : (
                    <Text style={{ fontFamily: serif, fontSize: 19, fontWeight: "700", color: "#FFFFFF" }}>
                      {initials}
                    </Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "600", color: colors.textPrimary }}>
                    {user.user_metadata?.full_name ?? "We Outside member"}
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                    {user.email}
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                    {provider}
                  </Text>
                </View>
              </View>
              <View style={{ height: 1, backgroundColor: colors.border, marginTop: 16, marginBottom: 4 }} />
              <Pressable
                onPress={() => {
                  tapHaptic().catch(() => {});
                  signOut();
                }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  paddingVertical: 10,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <LogOut size={14} color={colors.textSecondary} />
                <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textSecondary }}>
                  Sign out
                </Text>
              </Pressable>
            </SoftCard>
          ) : (
            <SoftCard contentStyle={{ alignItems: "center", padding: 28 }}>
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: RADIUS.soft,
                  backgroundColor: `${colors.accent}14`,
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 12,
                }}
              >
                <LogIn size={20} color={colors.accent} />
              </View>
              <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary, marginBottom: 6 }}>
                {authLoading ? "Checking your session…" : "You're not signed in"}
              </Text>
              <Text
                style={{
                  fontFamily: sans,
                  fontSize: 13,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 19,
                  marginBottom: 18,
                }}
              >
                Sign in to sync your plans, saved spots, and AI credits across devices.
              </Text>
              <Pressable
                onPress={() => {
                  tapHaptic().catch(() => {});
                  router.push("/(auth)/sign-in" as any);
                }}
                disabled={authLoading}
                style={{
                  borderRadius: RADIUS.xl,
                  backgroundColor: colors.accent,
                  paddingHorizontal: 24,
                  paddingVertical: 12,
                  width: "100%",
                  alignItems: "center",
                  opacity: authLoading ? 0.6 : 1,
                  ...SOFT_SHADOW_SM,
                  shadowColor: colors.accent,
                  shadowOpacity: 0.35,
                }}
              >
                <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
                  Sign in
                </Text>
              </Pressable>
            </SoftCard>
          )}

          {/* Appearance */}
          <View>
            <SectionTitle>Appearance</SectionTitle>
            <SoftCard contentStyle={{ padding: 16 }}>
              <Text
                style={{
                  fontFamily: sans,
                  fontSize: 12,
                  color: colors.textSecondary,
                  lineHeight: 18,
                  marginBottom: 14,
                }}
              >
                Pick a look, or let Auto follow your device.
              </Text>
              <ThemeSegments />
            </SoftCard>
          </View>

          {/* Notifications */}
          <View>
            <SectionTitle>Notifications</SectionTitle>
            <SoftCard contentStyle={{ paddingHorizontal: 18, paddingVertical: 6 }}>
              {notifPermission === "denied" && (
                <Text
                  style={{
                    fontFamily: sans,
                    fontSize: 12,
                    color: DANGER,
                    lineHeight: 17,
                    paddingTop: 12,
                    paddingBottom: 2,
                  }}
                >
                  Notifications are turned off for this device. Enable them in your system settings.
                </Text>
              )}
              <ToggleRow
                label="Weekly picks"
                description="Five curated venue suggestions every week"
                value={notifPicks}
                onValueChange={(v) => {
                  setNotifPicks(v);
                  saveNotifPrefs({ weeklyPicks: v });
                }}
              />
              <ToggleRow
                label="Itinerary matches"
                description="Alerts when an evening plan fits your vibe"
                value={notifMatches}
                onValueChange={(v) => {
                  setNotifMatches(v);
                  saveNotifPrefs({ itineraryMatches: v });
                }}
              />
              <ToggleRow
                label="Special offers"
                description="Partner deals and discounts around Harare"
                value={notifOffers}
                onValueChange={(v) => {
                  setNotifOffers(v);
                  saveNotifPrefs({ specialOffers: v });
                }}
                isLast
              />
            </SoftCard>
          </View>

          {/* AI curation */}
          <Section title="AI curation">
            <ActionRow
              icon={Sliders}
              label="Taste & budget defaults"
              description="Re-run the quick setup for budget, party size, and vibes"
              onPress={() => router.push("/onboarding")}
            />
            <ActionRow
              icon={ShieldBan}
              label="Excluded places"
              description="Venues the planner should skip"
              onPress={() => router.push("./exclusions")}
            />
            <ActionRow
              icon={RefreshCw}
              label={busy === "reset" ? "Resetting…" : "Reset AI memory"}
              description="Clear taste anchors, exclusions, and planning caches"
              onPress={handleResetAiMemory}
              disabled={busy === "reset"}
              isLast
            />
          </Section>

          {/* Connections */}
          <View>
            <SectionTitle>Connections</SectionTitle>
            <SoftCard contentStyle={{ paddingHorizontal: 18, paddingVertical: 6 }}>
              <ToggleRow
                label="Add plans to calendar"
                description="Export new date plans to your calendar automatically"
                value={syncCalendar}
                onValueChange={(value) => {
                  setSyncCalendar(value);
                  setCalendarSyncEnabled(value).catch(() => {
                    setSyncCalendar(!value);
                    notify("Calendar sync", "Could not update your calendar sync preference.");
                  });
                }}
              />
              <ActionRow
                icon={Award}
                label="Partner loyalty"
                description={
                  loyaltyJoined
                    ? "You're on the partner loyalty rollout list"
                    : "Join the partner loyalty rollout list"
                }
                onPress={() => router.push("./loyalty")}
                isLast
              />
            </SoftCard>
          </View>

          {/* Your data */}
          <Section title="Your data">
            <ActionRow
              icon={Download}
              label={busy === "export" ? "Exporting…" : "Export your data"}
              description="Get a copy of everything tied to your account"
              onPress={handleExportData}
              disabled={busy === "export"}
            />
            <ActionRow
              icon={Trash2}
              label="Clear saved spots"
              description="Remove all your saved venues"
              onPress={handleClearSaved}
            />
            <ActionRow
              icon={Database}
              label={busy === "cache" ? "Clearing…" : "Clear cache"}
              description="Free up space and refresh venue menus"
              onPress={handleClearCache}
              disabled={busy === "cache"}
              isLast
            />
          </Section>

          {/* Danger zone */}
          <SoftCard
            borderColor={`${DANGER}55`}
            borderWidth={1}
            contentStyle={{ padding: 18 }}
          >
            <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: DANGER }}>
              Delete account
            </Text>
            <Text
              style={{
                fontFamily: sans,
                fontSize: 12,
                color: colors.textSecondary,
                marginTop: 6,
                lineHeight: 18,
              }}
            >
              Permanently removes your account, plans, and saved data. This can't be undone.
            </Text>
            <Pressable
              onPress={handleDeleteAccount}
              disabled={busy === "delete"}
              style={({ pressed }) => ({
                marginTop: 14,
                borderRadius: RADIUS.soft,
                borderWidth: 1,
                borderColor: DANGER,
                paddingVertical: 11,
                alignItems: "center",
                opacity: busy === "delete" ? 0.5 : pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: DANGER }}>
                {busy === "delete" ? "Deleting…" : "Delete account"}
              </Text>
            </Pressable>
          </SoftCard>

          {/* About */}
          <Section title="About">
            <ActionRow
              icon={Shield}
              label="Privacy policy"
              onPress={() => router.push("/legal/privacy" as never)}
            />
            <ActionRow
              icon={FileText}
              label="Terms of service"
              onPress={() => router.push("/legal/terms" as never)}
              isLast
            />
          </Section>

          <Text
            style={{
              fontFamily: sans,
              fontSize: 11,
              color: colors.textSecondary,
              textAlign: "center",
              marginTop: 6,
              lineHeight: 17,
            }}
          >
            We Outside · v{version} · Made in Harare
          </Text>
        </View>
      </DesktopContainer>
    </ScrollView>
  );
}
