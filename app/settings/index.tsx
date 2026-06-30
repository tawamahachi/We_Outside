import {
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  Alert,
  Switch,
  LayoutAnimation,
  UIManager,
} from "react-native";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import type { ElementType, ReactNode } from "react";
import {
  ArrowLeft,
  LogIn,
  LogOut,
  ChevronDown,
  ChevronUp,
  Bell,
  Link as LinkIcon,
  User,
  Database,
  Info,
  Palette,
  Sliders,
  ShieldBan,
  Calendar,
  CreditCard,
  RefreshCw,
  Download,
  Trash2,
  Shield,
  Lock,
  Mail,
  ChevronRight,
} from "lucide-react-native";
import Constants from "expo-constants";
import { useAuth } from "@/context/AuthContext";
import {
  clearTemporaryAppData,
  deleteCurrentAccount,
  resetAiMemory,
  shareCurrentUserDataExport,
} from "@/lib/account";
import { clearSaved } from "@/lib/favourites";
import { useTheme } from "@/context/ThemeContext";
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
import { useSubscription } from "@/context/SubscriptionContext";
import { ExtrudedText, SoftCard } from "@/components/ui";
import { mono, sans, serif, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ─── Accordion ───────────────────────────────────────────────────────────────

interface AccordionProps {
  title: string;
  icon?: ElementType;
  children: ReactNode;
  initiallyExpanded?: boolean;
}

function Accordion({ title, icon: Icon, children, initiallyExpanded = false }: AccordionProps) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(initiallyExpanded);

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    tapHaptic().catch(() => {});
    setExpanded(!expanded);
  };

  return (
    <SoftCard style={{ marginBottom: 14 }} flat={false}>
      <Pressable
        onPress={toggle}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: 18,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {Icon && (
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: RADIUS.soft,
                backgroundColor: `${colors.accent}15`,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon size={16} color={colors.accent} />
            </View>
          )}
          <Text
            style={{
              fontFamily: mono,
              fontSize: 12,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 1.5,
            }}
          >
            {title}
          </Text>
        </View>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: RADIUS.pill,
            backgroundColor: expanded ? colors.accent : colors.border,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {expanded ? (
            <ChevronUp size={14} color={colors.surface} />
          ) : (
            <ChevronDown size={14} color={colors.textSecondary} />
          )}
        </View>
      </Pressable>

      {expanded && (
        <View style={{ paddingHorizontal: 18, paddingBottom: 18, paddingTop: 0 }}>
          <View style={{ height: 1, backgroundColor: colors.border, marginBottom: 16 }} />
          {children}
        </View>
      )}
    </SoftCard>
  );
}

// ─── Setting Switch ───────────────────────────────────────────────────────────

interface SettingSwitchProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  isLast?: boolean;
}

function SettingSwitch({ label, description, value, onValueChange, isLast = false }: SettingSwitchProps) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 14,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <View style={{ flex: 1, paddingRight: 16 }}>
        <Text
          style={{
            fontFamily: sans,
            fontSize: 14,
            fontWeight: "600",
            color: colors.textPrimary,
          }}
        >
          {label}
        </Text>
        {description && (
          <Text
            style={{
              fontFamily: sans,
              fontSize: 12,
              color: colors.textSecondary,
              marginTop: 3,
              lineHeight: 17,
            }}
          >
            {description}
          </Text>
        )}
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

// ─── Setting Action ───────────────────────────────────────────────────────────

interface SettingActionProps {
  label: string;
  description?: string;
  icon?: ElementType;
  onPress: () => void;
  isLast?: boolean;
  destructive?: boolean;
}

function SettingAction({
  label,
  description,
  icon: Icon,
  onPress,
  isLast = false,
  destructive = false,
}: SettingActionProps) {
  const { colors } = useTheme();
  const textColor = destructive ? "#D0534F" : colors.textPrimary;
  const iconBg = destructive ? "#D0534F18" : `${colors.accent}12`;
  const iconColor = destructive ? "#D0534F" : colors.accent;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 13,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
        {Icon && (
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: RADIUS.soft,
              backgroundColor: iconBg,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon size={16} color={iconColor} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: sans,
              fontSize: 14,
              fontWeight: "600",
              color: textColor,
            }}
          >
            {label}
          </Text>
          {description && (
            <Text
              style={{
                fontFamily: sans,
                fontSize: 12,
                color: colors.textSecondary,
                marginTop: 3,
                lineHeight: 17,
              }}
            >
              {description}
            </Text>
          )}
        </View>
      </View>
      {!destructive && (
        <ChevronRight size={15} color={colors.textSecondary} />
      )}
    </Pressable>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const router = useRouter();
  const { user, authLoading, signOut } = useAuth();
  const version = Constants.expoConfig?.version ?? "1.0.0";
  const { subscription, tierName } = useSubscription();

  const [notifPicks, setNotifPicks] = useState(true);
  const [notifMatches, setNotifMatches] = useState(true);
  const [notifOffers, setNotifOffers] = useState(false);
  const [syncCalendar, setSyncCalendar] = useState(false);
  const [partnerLoyaltyWaitlist, setPartnerLoyaltyWaitlist] = useState(false);
  const [notifPermission, setNotifPermission] = useState<"granted" | "denied" | "undetermined">("undetermined");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    getNotifPrefs().then((p) => {
      setNotifPicks(p.weeklyPicks);
      setNotifMatches(p.itineraryMatches);
      setNotifOffers(p.specialOffers);
    });
    getNotificationPermissionStatus().then(setNotifPermission);
    getCalendarSyncEnabled().then(setSyncCalendar);
    getPartnerLoyaltyWaitlistEnabled().then(setPartnerLoyaltyWaitlist);
  }, []);

  function handleClearSaved() {
    Alert.alert("Clear Saved Spots?", "This will remove all your saved restaurants. This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear All", style: "destructive", onPress: async () => { await clearSaved(); Alert.alert("Done", "Saved spots cleared."); } },
    ]);
  }

  function handleAuthAction() {
    Alert.alert(
      "Manage Sign-In",
      "Your sign-in is managed by your provider (Google or a one-time email code). To use a different email, sign out and sign in again with that address."
    );
  }

  function requireSignedIn(message: string): boolean {
    if (user) return true;
    Alert.alert("Sign in required", message);
    return false;
  }

  function handleResetAiMemory() {
    Alert.alert("Reset AI Memory?", "This clears your saved taste anchors, restaurant exclusions, and local planning caches.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reset",
        style: "destructive",
        onPress: async () => {
          setBusyAction("reset");
          try {
            await resetAiMemory();
            Alert.alert("AI memory reset", "Your saved planning preferences and local AI cache have been cleared.");
          } finally {
            setBusyAction(null);
          }
        },
      },
    ]);
  }

  function handleManageCache() {
    setBusyAction("cache");
    clearTemporaryAppData()
      .then(() => Alert.alert("Cache cleared", "Temporary restaurant and combo caches have been removed."))
      .finally(() => setBusyAction(null));
  }

  function handleExportData() {
    if (!requireSignedIn("Sign in to export your account data.")) return;
    setBusyAction("export");
    shareCurrentUserDataExport()
      .catch((error: Error) => Alert.alert("Export failed", error.message))
      .finally(() => setBusyAction(null));
  }

  function handleDeleteAccount() {
    if (!requireSignedIn("Sign in to permanently delete your account.")) return;
    Alert.alert("Delete account?", "This permanently deletes your We Outside account and its associated app data.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusyAction("delete");
          try {
            await deleteCurrentAccount();
            Alert.alert("Account deleted", "Your account has been deleted from We Outside.");
            router.replace("/");
          } catch (error: any) {
            Alert.alert("Delete failed", error?.message ?? "Could not delete your account.");
          } finally {
            setBusyAction(null);
          }
        },
      },
    ]);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 100 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 16,
          paddingHorizontal: 20,
          paddingTop: 60,
          paddingBottom: 28,
        }}
      >
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
          style={{
            width: 40,
            height: 40,
            borderRadius: RADIUS.soft,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
            ...SOFT_SHADOW_SM,
          }}
        >
          <ArrowLeft size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.accent,
              letterSpacing: 3,
              marginBottom: 6,
              textTransform: "uppercase",
            }}
          >
            // config
          </Text>
          <ExtrudedText color={colors.textPrimary} shadowColor={colors.accent} fontSize={26} depth={3} step={1.5}>
            SETTINGS
          </ExtrudedText>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 4 }}>

        {/* ── Curator Logic ─────────────────────────────────────── */}
        <Accordion title="Curator Logic" icon={Sliders} initiallyExpanded>
          <SettingAction
            label="Vibe & Price Anchors"
            description="Set your default budget and group preferences"
            icon={CreditCard}
            onPress={() => router.push("/onboarding")}
          />
          <SettingAction
            label="Restaurant Exclusions"
            description="Manage places the AI should skip"
            icon={ShieldBan}
            onPress={() => router.push("./exclusions")}
            isLast
          />
        </Accordion>

        {/* ── Subscription ──────────────────────────────────────── */}
        <Accordion title="Subscription" icon={CreditCard}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 2, textTransform: "uppercase" }}>
              Current Plan
            </Text>
            <View
              style={{
                backgroundColor: colors.accent,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: RADIUS.pill,
              }}
            >
              <Text style={{ fontFamily: mono, fontSize: 9, fontWeight: "900", color: "#FFFFFF", letterSpacing: 1 }}>
                {tierName.toUpperCase()}
              </Text>
            </View>
          </View>

          {subscription.currentPeriodEnd && (
            <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginBottom: 14 }}>
              {subscription.status === "active"
                ? `Renews ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`
                : `Expires ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`}
              {subscription.billingCycle !== "none" && ` · ${subscription.billingCycle}`}
            </Text>
          )}

          {subscription.creditBalance > 0 && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                marginBottom: 4,
                gap: 8,
              }}
            >
              <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: colors.textPrimary }}>
                {subscription.creditBalance} AI credits remaining
              </Text>
            </View>
          )}

          <SettingAction
            label={subscription.tier === "explorer" ? "Upgrade to Vibe Pass" : "Manage Subscription"}
            description={
              subscription.tier === "explorer"
                ? "Unlock unlimited AI plans, XP, badges & more"
                : "View plans, change billing, or cancel"
            }
            icon={CreditCard}
            onPress={() => router.push("/settings/upgrade" as never)}
            isLast
          />
        </Accordion>

        {/* ── Notifications ─────────────────────────────────────── */}
        <Accordion title="Notifications" icon={Bell}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14, gap: 10 }}>
            <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 2, textTransform: "uppercase" }}>
              Device status
            </Text>
            <View
              style={{
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                borderColor: notifPermission === "granted" ? colors.accent : "#D0534F",
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  fontWeight: "900",
                  color: notifPermission === "granted" ? colors.accent : "#D0534F",
                  letterSpacing: 1,
                  textTransform: "uppercase",
                }}
              >
                {notifPermission}
              </Text>
            </View>
          </View>
          <SettingSwitch
            label="Weekly AI Picks"
            description="5 curated venue suggestions delivered every week"
            value={notifPicks}
            onValueChange={(v) => { setNotifPicks(v); saveNotifPrefs({ weeklyPicks: v }); }}
          />
          <SettingSwitch
            label="Itinerary Matches"
            description="Alerts when a perfect multi-stop evening aligns with your vibe"
            value={notifMatches}
            onValueChange={(v) => { setNotifMatches(v); saveNotifPrefs({ itineraryMatches: v }); }}
          />
          <SettingSwitch
            label="Special Offers"
            description="Exclusive partner deals and discounts in Harare"
            value={notifOffers}
            onValueChange={(v) => { setNotifOffers(v); saveNotifPrefs({ specialOffers: v }); }}
            isLast
          />
        </Accordion>

        {/* ── Integrations ──────────────────────────────────────── */}
        <Accordion title="Integrations" icon={LinkIcon}>
          <SettingSwitch
            label="Sync to Calendar"
            description="Automatically export AI-generated date plans"
            value={syncCalendar}
            onValueChange={(value) => {
              setSyncCalendar(value);
              setCalendarSyncEnabled(value).catch(() => {
                setSyncCalendar(!value);
                Alert.alert("Calendar sync", "Could not update your calendar sync preference.");
              });
            }}
          />
          <SettingAction
            label="Connect Partner Loyalty"
            description={
              partnerLoyaltyWaitlist
                ? "You're on the partner loyalty rollout list"
                : "Join the partner loyalty rollout list"
            }
            icon={Shield}
            onPress={() => router.push("./loyalty")}
            isLast
          />
        </Accordion>

        {/* ── Account ───────────────────────────────────────────── */}
        <Accordion title="Account" icon={User}>
          {user ? (
            <>
              <View
                style={{
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                  marginBottom: 4,
                }}
              >
                <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, marginBottom: 4 }}>
                  {user.app_metadata?.provider === "google"
                    ? "Signed in with Google"
                    : "Signed in with email code"}
                </Text>
                <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "600", color: colors.textPrimary }}>
                  {user.email}
                </Text>
              </View>
              <SettingAction label="Manage Sign-In" icon={Mail} onPress={handleAuthAction} />
              <SettingAction label="Sign Out" icon={LogOut} onPress={signOut} destructive isLast />
            </>
          ) : (
            <SettingAction
              label={authLoading ? "Loading…" : "Sign in"}
              icon={LogIn}
              onPress={() => router.push("/(auth)/sign-in" as any)}
              isLast
            />
          )}
        </Accordion>

        {/* ── Data & Privacy ────────────────────────────────────── */}
        <Accordion title="Data & Privacy" icon={Database}>
          <SettingAction
            label="Reset AI Memory"
            description="Clear preference history and start fresh"
            icon={RefreshCw}
            onPress={handleResetAiMemory}
          />
          <SettingAction
            label="Clear Saved Spots"
            description="Remove all your saved bookmarks"
            icon={Trash2}
            onPress={handleClearSaved}
          />
          <SettingAction
            label={busyAction === "cache" ? "Clearing Cache…" : "Manage Cache"}
            description="Check for menu updates and clear temp files"
            icon={Database}
            onPress={handleManageCache}
          />
          <SettingAction
            label={busyAction === "export" ? "Exporting…" : "Export Your Data"}
            description="Request a copy of your personal data"
            icon={Download}
            onPress={handleExportData}
          />
          <SettingAction
            label={busyAction === "delete" ? "Deleting Account…" : "Delete Account"}
            description="Permanently erase your account and all data"
            icon={Trash2}
            onPress={handleDeleteAccount}
            destructive
            isLast
          />
        </Accordion>

        {/* ── App Theme ─────────────────────────────────────────── */}
        <Accordion title="App Theme" icon={Palette}>
          <Text
            style={{
              fontFamily: sans,
              fontSize: 13,
              color: colors.textSecondary,
              marginBottom: 18,
              lineHeight: 19,
            }}
          >
            Choose a default aesthetic or let your operating system decide.
          </Text>
          <View
            style={{
              flexDirection: "row",
              backgroundColor: colors.background,
              padding: 4,
              borderRadius: RADIUS.xl,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            {(["light", "dark", "system"] as const).map((opt) => {
              const isActive = mode === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => { tapHaptic().catch(() => {}); setMode(opt); }}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    alignItems: "center",
                    borderRadius: RADIUS.soft,
                    backgroundColor: isActive ? colors.accent : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color: isActive ? "#FFFFFF" : colors.textSecondary,
                      textTransform: "uppercase",
                      letterSpacing: 1,
                    }}
                  >
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Accordion>

        {/* ── App Info ──────────────────────────────────────────── */}
        <Accordion title="App Info" icon={Info}>
          <SettingAction
            label="Check for Updates"
            description={`Current version: ${version}`}
            icon={RefreshCw}
            onPress={() => Alert.alert("Up to date", "You are running the latest version of We Outside.")}
          />
          <SettingAction label="Privacy Policy" icon={Shield} onPress={() => router.push("/legal/privacy" as never)} />
          <SettingAction label="Terms of Service" icon={Info} onPress={() => router.push("/legal/terms" as never)} isLast />
        </Accordion>

        <Text
          style={{
            fontFamily: mono,
            fontSize: 10,
            color: colors.textSecondary,
            textAlign: "center",
            marginTop: 32,
            letterSpacing: 2,
            lineHeight: 18,
          }}
        >
          WE OUTSIDE // HARARE{"\n"}MADE WITH AI & INTENT
        </Text>
      </View>
    </ScrollView>
  );
}
