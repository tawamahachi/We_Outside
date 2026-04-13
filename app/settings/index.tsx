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

// Enable LayoutAnimation for Android to make accordions smooth natively
if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

interface AccordionProps {
  title: string;
  icon?: ElementType;
  children: ReactNode;
  initiallyExpanded?: boolean;
}

function Accordion({
  title,
  icon: Icon,
  children,
  initiallyExpanded = false,
}: AccordionProps) {
  const { colors, isDark } = useTheme();
  const [expanded, setExpanded] = useState(initiallyExpanded);

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(!expanded);
  };

  return (
    <View
      style={{
        marginBottom: 16,
        backgroundColor: colors.background,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: colors.textPrimary,
        shadowColor: colors.textPrimary,
        shadowOffset: { width: 4, height: 4 },
        shadowOpacity: 1,
        shadowRadius: 0,
        elevation: 3,
      }}
    >
      <Pressable
        onPress={toggle}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: 16,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {Icon && <Icon size={18} color={colors.textPrimary} />}
          <Text
            style={{
              fontFamily: mono,
              fontSize: 13,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            {title}
          </Text>
        </View>
        <View
          style={{
            width: 28,
            height: 28,
            backgroundColor: expanded ? colors.textPrimary : "transparent",
            alignItems: "center",
            justifyContent: "center",
            borderLeftWidth: expanded ? 0 : 0,
          }}
        >
          {expanded ? (
            <ChevronUp size={18} color={colors.background} />
          ) : (
            <ChevronDown size={18} color={colors.textSecondary} />
          )}
        </View>
      </Pressable>
      {expanded && (
        <View style={{ padding: 16, paddingTop: 0 }}>
          <View
            style={{
              height: 1,
              backgroundColor: colors.textPrimary,
              marginBottom: 16,
            }}
          />
          {children}
        </View>
      )}
    </View>
  );
}

interface SettingSwitchProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  isLast?: boolean;
}

function SettingSwitch({
  label,
  description,
  value,
  onValueChange,
  isLast = false,
}: SettingSwitchProps) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 14,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.textPrimary,
      }}
    >
      <View style={{ flex: 1, paddingRight: 16 }}>
        <Text
          style={{
            fontFamily: mono,
            fontSize: 14,
            fontWeight: "700",
            color: colors.textPrimary,
            textTransform: "uppercase",
          }}
        >
          {label}
        </Text>
        {description && (
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
              marginTop: 4,
            }}
          >
            {description}
          </Text>
        )}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.background, true: colors.textPrimary }}
        thumbColor={value ? colors.background : colors.textPrimary}
        style={{ transform: [{ scale: 0.8 }] }}
      />
    </View>
  );
}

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
  const textColor = destructive ? "#E05A5A" : colors.textPrimary;
  const iconColor = destructive ? "#E05A5A" : colors.textSecondary;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 12,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.textPrimary,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}
      >
        {Icon && (
          <View
            style={{
              width: 32,
              height: 32,
              backgroundColor: colors.background,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: colors.textPrimary,
            }}
          >
            <Icon size={16} color={iconColor} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 13,
              fontWeight: "700",
              color: textColor,
              textTransform: "uppercase",
            }}
          >
            {label}
          </Text>
          {description && (
            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                marginTop: 2,
              }}
            >
              {description}
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const router = useRouter();
  const { user, authLoading, signInWithGoogle, signOut } = useAuth();
  const version = Constants.expoConfig?.version ?? "1.0.0";
  const { subscription, tierName } = useSubscription();

  // Local states for UI toggles
  const [notifPicks, setNotifPicks] = useState(true);
  const [notifMatches, setNotifMatches] = useState(true);
  const [notifOffers, setNotifOffers] = useState(false);
  const [syncCalendar, setSyncCalendar] = useState(false);
  const [partnerLoyaltyWaitlist, setPartnerLoyaltyWaitlist] = useState(false);
  const [notifPermission, setNotifPermission] = useState<
    "granted" | "denied" | "undetermined"
  >("undetermined");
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
    Alert.alert(
      "Clear Saved Spots?",
      "This will remove all your saved restaurants. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear All",
          style: "destructive",
          onPress: async () => {
            await clearSaved();
            Alert.alert("Done", "Saved spots cleared.");
          },
        },
      ],
    );
  }

  function handleAuthAction() {
    Alert.alert(
      "Manage Account",
      "Your authentication details are managed securely by Google. Please handle password or email changes directly via your Google Account settings.",
    );
  }

  function requireSignedIn(message: string): boolean {
    if (user) return true;
    Alert.alert("Sign in required", message);
    return false;
  }

  function handleResetAiMemory() {
    Alert.alert(
      "Reset AI Memory?",
      "This clears your saved taste anchors, restaurant exclusions, and local planning caches.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            setBusyAction("reset");
            try {
              await resetAiMemory();
              Alert.alert(
                "AI memory reset",
                "Your saved planning preferences and local AI cache have been cleared.",
              );
            } finally {
              setBusyAction(null);
            }
          },
        },
      ],
    );
  }

  function handleManageCache() {
    setBusyAction("cache");
    clearTemporaryAppData()
      .then(() =>
        Alert.alert(
          "Cache cleared",
          "Temporary restaurant and combo caches have been removed.",
        ),
      )
      .finally(() => setBusyAction(null));
  }

  function handleExportData() {
    if (!requireSignedIn("Sign in to export your account data.")) return;

    setBusyAction("export");
    shareCurrentUserDataExport()
      .catch((error: Error) => {
        Alert.alert("Export failed", error.message);
      })
      .finally(() => setBusyAction(null));
  }

  function handleDeleteAccount() {
    if (!requireSignedIn("Sign in to permanently delete your account.")) return;

    Alert.alert(
      "Delete account?",
      "This permanently deletes your We Outside account and its associated app data.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setBusyAction("delete");
            try {
              await deleteCurrentAccount();
              Alert.alert(
                "Account deleted",
                "Your account has been deleted from We Outside.",
              );
              router.replace("/");
            } catch (error: any) {
              Alert.alert(
                "Delete failed",
                error?.message ?? "Could not delete your account.",
              );
            } finally {
              setBusyAction(null);
            }
          },
        },
      ],
    );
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
          paddingBottom: 24,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          style={{
            width: 40,
            height: 40,
            borderWidth: 1,
            borderColor: colors.textPrimary,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.background,
            shadowColor: colors.textPrimary,
            shadowOffset: { width: 2, height: 2 },
            shadowOpacity: 1,
            shadowRadius: 0,
          }}
        >
          <ArrowLeft size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
              letterSpacing: 3,
              marginBottom: 4,
            }}
          >
            // config
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 24,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            SETTINGS_
          </Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 12 }}>
        {/* 1. CURATOR LOGIC */}
        <Accordion
          title="Curator Logic"
          icon={Sliders}
          initiallyExpanded={true}
        >
          <SettingAction
            label="Vibe & Price Anchors"
            description="Set default budget & group sizes"
            icon={CreditCard}
            onPress={() => router.push("/onboarding")}
          />
          <SettingAction
            label="Restaurant Exclusions"
            description="Manage places AI should ignore"
            icon={ShieldBan}
            onPress={() => router.push("./exclusions")}
            isLast={true}
          />
        </Accordion>

        {/* 1b. SUBSCRIPTION */}
        <Accordion title="Subscription" icon={CreditCard}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              marginBottom: 12,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                letterSpacing: 2,
              }}
            >
              CURRENT PLAN
            </Text>
            <View
              style={{
                backgroundColor: colors.textPrimary,
                paddingHorizontal: 8,
                paddingVertical: 3,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  fontWeight: "900",
                  color: colors.background,
                  letterSpacing: 1,
                }}
              >
                {tierName.toUpperCase()}
              </Text>
            </View>
          </View>

          {subscription.currentPeriodEnd && (
            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                marginBottom: 12,
              }}
            >
              {subscription.status === "active"
                ? `Renews ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`
                : `Expires ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`}
              {subscription.billingCycle !== "none" &&
                ` • ${subscription.billingCycle.toUpperCase()}`}
            </Text>
          )}

          {subscription.creditBalance > 0 && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderBottomColor: colors.textPrimary,
                marginBottom: 4,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  fontWeight: "700",
                  color: colors.textPrimary,
                }}
              >
                {subscription.creditBalance} AI CREDITS REMAINING
              </Text>
            </View>
          )}

          <SettingAction
            label={
              subscription.tier === "explorer"
                ? "Upgrade to Vibe Pass"
                : "Manage Subscription"
            }
            description={
              subscription.tier === "explorer"
                ? "Unlock unlimited AI plans, XP, badges & more"
                : "View plans, change billing, or cancel"
            }
            icon={CreditCard}
            onPress={() => router.push("/settings/upgrade" as never)}
            isLast={true}
          />
        </Accordion>

        {/* 2. NOTIFICATIONS */}
        <Accordion title="Notifications" icon={Bell}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginBottom: 12,
              gap: 8,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                letterSpacing: 2,
              }}
            >
              DEVICE NOTIFICATIONS
            </Text>
            <View
              style={{
                borderWidth: 1,
                borderColor:
                  notifPermission === "granted"
                    ? colors.textPrimary
                    : "#e05a5a",
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  fontWeight: "900",
                  color:
                    notifPermission === "granted"
                      ? colors.textPrimary
                      : "#e05a5a",
                  letterSpacing: 1,
                }}
              >
                {notifPermission.toUpperCase()}
              </Text>
            </View>
          </View>
          <SettingSwitch
            label="Weekly AI Picks"
            description="Get 5 curated venue suggestions every week"
            value={notifPicks}
            onValueChange={(v: boolean) => {
              setNotifPicks(v);
              saveNotifPrefs({ weeklyPicks: v });
            }}
          />
          <SettingSwitch
            label="Itinerary Matches"
            description="Alerts when a perfect multi-stop date aligns with your vibe"
            value={notifMatches}
            onValueChange={(v: boolean) => {
              setNotifMatches(v);
              saveNotifPrefs({ itineraryMatches: v });
            }}
          />
          <SettingSwitch
            label="Special Offers"
            description="Exclusive partner deals and discounts in Harare"
            value={notifOffers}
            onValueChange={(v: boolean) => {
              setNotifOffers(v);
              saveNotifPrefs({ specialOffers: v });
            }}
            isLast={true}
          />
        </Accordion>

        {/* 3. SYNC & INTEGRATIONS */}
        <Accordion title="Integrations" icon={LinkIcon}>
          <SettingSwitch
            label="Sync to Calendar"
            description="Automatically export AI generated dates"
            value={syncCalendar}
            onValueChange={(value: boolean) => {
              setSyncCalendar(value);
              setCalendarSyncEnabled(value).catch(() => {
                setSyncCalendar(!value);
                Alert.alert(
                  "Calendar sync",
                  "Could not update your calendar sync preference.",
                );
              });
            }}
          />
          <SettingAction
            label="Connect Partner Loyalty"
            description={
              partnerLoyaltyWaitlist
                ? "You are on the partner loyalty rollout list"
                : "Join the partner loyalty rollout list"
            }
            icon={Shield}
            onPress={() => router.push("./loyalty")}
            isLast={true}
          />
        </Accordion>

        {/* 4. ACCOUNT */}
        <Accordion title="Account" icon={User}>
          {user ? (
            <>
              <View
                style={{
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.textPrimary,
                  marginBottom: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                    marginBottom: 4,
                  }}
                >
                  SIGNED IN SECURELY WITH GOOGLE
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 13,
                    fontWeight: "900",
                    color: colors.textPrimary,
                  }}
                >
                  {user.email?.toUpperCase()}
                </Text>
              </View>
              <SettingAction
                label="Manage Connected Google Account"
                icon={Mail}
                onPress={() => handleAuthAction()}
              />
              <SettingAction
                label="Sign Out"
                icon={LogOut}
                onPress={signOut}
                destructive={true}
                isLast={true}
              />
            </>
          ) : (
            <SettingAction
              label={authLoading ? "Signing in..." : "[ Sign in with Google ]"}
              icon={LogIn}
              onPress={signInWithGoogle}
              isLast={true}
            />
          )}
        </Accordion>

        {/* 5. DATA PRIVACY */}
        <Accordion title="Data & Privacy" icon={Database}>
          <SettingAction
            label="Reset AI Memory"
            description="Clear preference history and start with a blank slate"
            icon={RefreshCw}
            onPress={handleResetAiMemory}
          />
          <SettingAction
            label="Clear Saved Spots"
            description="Removes your bookmarks"
            icon={Trash2}
            onPress={handleClearSaved}
          />
          <SettingAction
            label={
              busyAction === "cache" ? "Managing Cache..." : "Manage Cache"
            }
            description="Check for Menu Updates & clear temp files"
            icon={Database}
            onPress={handleManageCache}
          />
          <SettingAction
            label={
              busyAction === "export" ? "Exporting..." : "Export Your Data"
            }
            description="Request a copy of your personal data"
            icon={Download}
            onPress={handleExportData}
          />
          <SettingAction
            label={
              busyAction === "delete" ? "Deleting Account..." : "Delete Account"
            }
            description="Permanently erase your account and data"
            icon={Trash2}
            onPress={handleDeleteAccount}
            destructive={true}
            isLast={true}
          />
        </Accordion>

        {/* 6. THEME (Segmented Control) */}
        <Accordion title="App Theme" icon={Palette}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 9,
              color: colors.textSecondary,
              marginBottom: 16,
              lineHeight: 14,
            }}
          >
            CHOOSE A DEFAULT AESTHETIC OR LET YOUR OPERATING SYSTEM DECIDE
            DYNAMICALLY.
          </Text>
          <View
            style={{
              flexDirection: "row",
              backgroundColor: colors.background,
              padding: 2,
              borderWidth: 1,
              borderColor: colors.textPrimary,
            }}
          >
            {(["light", "dark", "system"] as const).map((opt) => {
              const isActive = mode === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => setMode(opt)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    alignItems: "center",
                    backgroundColor: isActive
                      ? colors.textPrimary
                      : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color: isActive
                        ? colors.background
                        : colors.textSecondary,
                      textTransform: "uppercase",
                    }}
                  >
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Accordion>

        {/* 7. APP INFO */}
        <Accordion title="App Info" icon={Info}>
          <SettingAction
            label="Check for Updates"
            description={`Current Version: ${version}`}
            icon={RefreshCw}
            onPress={() =>
              Alert.alert(
                "Up to Date",
                "You are running the latest version of We Outside.",
              )
            }
          />
          <SettingAction
            label="Privacy Policy"
            icon={Shield}
            onPress={() => router.push("/legal/privacy" as never)}
          />
          <SettingAction
            label="Terms of Service"
            icon={Info}
            onPress={() => router.push("/legal/terms" as never)}
            isLast={true}
          />
        </Accordion>

        <Text
          style={{
            fontFamily: mono,
            fontSize: 10,
            color: colors.textSecondary,
            textAlign: "center",
            marginTop: 32,
            letterSpacing: 2,
          }}
        >
          WE OUTSIDE // HARARE{"\n"}MADE WITH AI & INTENT
        </Text>
      </View>
    </ScrollView>
  );
}
