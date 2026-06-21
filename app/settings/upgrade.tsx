import {
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  Alert,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from "react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import {
  ArrowLeft,
  Check,
  Crown,
  Zap,
  Building2,
  Star,
  Sparkles,
  Gift,
  Smartphone,
  Copy,
  Upload,
  X,
  CheckCircle,
} from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { useSubscription } from "@/context/SubscriptionContext";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import {
  TIERS,
  TIER_ORDER,
  CREDIT_PACKS,
  getAnnualDiscount,
  getAnnualMonthlyEquivalent,
  type TierKey,
  type BillingCycle,
} from "@/lib/subscription-tiers";
import { ExtrudedText } from "@/components/ui";
import { DEPTH } from "@/lib/design";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

// ─── EcoCash merchant details ─────────────────────────────────────────────────
const ECOCASH_NUMBER = "0783322331";
const ECOCASH_NAME = "Tawanda Mahachi";

const TIER_ICONS: Record<TierKey, typeof Zap> = {
  explorer: Star,
  vibe_pass: Zap,
  spot_partner: Building2,
  city_curator: Crown,
};

const TIER_ACCENTS: Record<TierKey, string> = {
  explorer: "#6B7280",
  vibe_pass: "#8B5CF6",
  spot_partner: "#059669",
  city_curator: "#D97706",
};

interface TierFeatureLabel {
  text: string;
  highlight?: boolean;
}

const TIER_FEATURE_LABELS: Record<TierKey, TierFeatureLabel[]> = {
  explorer: [
    { text: "Browse & discover venues" },
    { text: "Interactive map view" },
    { text: "Read reviews & menus" },
    { text: "Vibe engine browsing" },
    { text: "2 AI date plans / month" },
    { text: "Save up to 5 favourites" },
    { text: "No live pulse data" },
    { text: "No XP/badges" },
  ],
  vibe_pass: [
    { text: "Unlimited AI date planning", highlight: true },
    { text: "Full offline plan mode", highlight: true },
    { text: "Live Pulse — real-time busyness", highlight: true },
    { text: "Best-time recommendations" },
    { text: "XP & badges system", highlight: true },
    { text: "Unlimited favourites" },
    { text: "Share plans with partner" },
    { text: "Taxi fare estimates" },
    { text: "Write reviews & polls" },
    { text: "Priority push notifications" },
  ],
  spot_partner: [
    { text: "Verified venue badge", highlight: true },
    { text: "Featured placement in app", highlight: true },
    { text: "Manage menu & photos" },
    { text: "Occupancy analytics dashboard" },
    { text: "AI recommends your venue", highlight: true },
    { text: "Reply to reviews" },
    { text: "Push promos to nearby users" },
    { text: "Check-in scan (QR)" },
    { text: "Monthly performance report" },
  ],
  city_curator: [
    { text: "Multi-venue management", highlight: true },
    { text: "Event curation & promotion" },
    { text: "Group plan sharing (10+ people)", highlight: true },
    { text: "App-wide banner placement", highlight: true },
    { text: "AI routes to your venues" },
    { text: "Advanced analytics" },
    { text: '"Powered by" badge', highlight: true },
    { text: "Dedicated onboarding support" },
  ],
};

// ─── EcoCash Payment Modal ────────────────────────────────────────────────────

interface EcoCashModalProps {
  visible: boolean;
  tier: string;
  itemName: string;
  accent: string;
  billingCycle: string;
  amount: number;
  onClose: () => void;
  onSuccess: () => void;
}

function EcoCashModal({
  visible,
  tier,
  itemName,
  accent,
  billingCycle,
  amount,
  onClose,
  onSuccess,
}: EcoCashModalProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [proofUri, setProofUri] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (Platform.OS === "web" && typeof navigator !== "undefined") {
      navigator.clipboard?.writeText(ECOCASH_NUMBER).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePickProof = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.length) {
      setProofUri(result.assets[0].uri);
    }
  };

  const handleSubmit = async () => {
    if (!proofUri) {
      Alert.alert("Missing Proof", "Please upload your EcoCash payment screenshot first.");
      return;
    }
    setUploading(true);
    try {
      // Upload image to Supabase storage
      const ext = proofUri.split(".").pop() ?? "jpg";
      const fileName = `proof_${Date.now()}.${ext}`;
      const filePath = `payment_proofs/${fileName}`;

      let publicUrl = "";

      if (Platform.OS === "web") {
        const response = await fetch(proofUri);
        const blob = await response.blob();
        const { error: uploadError } = await supabase.storage
          .from("payment-proofs")
          .upload(filePath, blob, { contentType: blob.type });
        if (uploadError) throw uploadError;
      } else {
        const formData = new FormData();
        formData.append("file", {
          uri: proofUri,
          name: fileName,
          type: `image/${ext}`,
        } as any);
        const { error: uploadError } = await supabase.storage
          .from("payment-proofs")
          .upload(filePath, formData as any, { contentType: `image/${ext}` });
        if (uploadError) throw uploadError;
      }

      const { data: urlData } = supabase.storage
        .from("payment-proofs")
        .getPublicUrl(filePath);
      publicUrl = urlData?.publicUrl ?? "";

      // Insert submission record
      const { error: insertError } = await (supabase as any)
        .from("payment_submissions")
        .insert({
          user_id: user?.id ?? null,
          user_email: user?.email ?? null,
          tier,
          billing_cycle: billingCycle,
          amount_usd: amount,
          payment_method: "ecocash",
          ecocash_reference: null,
          proof_url: publicUrl,
          status: "pending",
        });

      if (insertError) throw insertError;

      setSubmitted(true);
      setTimeout(() => {
        onSuccess();
      }, 2500);
    } catch (err: any) {
      Alert.alert("Submission Failed", err?.message ?? "Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    setProofUri(null);
    setSubmitted(false);
    setCopied(false);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "rgba(0,0,0,0.7)",
        }}
      >
        <View
          style={{
            backgroundColor: colors.background,
            borderTopWidth: 2,
            borderTopColor: accent,
            paddingHorizontal: 24,
            paddingTop: 24,
            paddingBottom: 48,
            maxHeight: "90%",
          }}
        >
          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: 20,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    backgroundColor: "#059669",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Smartphone size={18} color="#fff" />
                </View>
                <View>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 14,
                      fontWeight: "900",
                      color: colors.textPrimary,
                      letterSpacing: 1,
                    }}
                  >
                    ECOCASH PAYMENT
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    {itemName.toUpperCase()} ·{" "}
                    {billingCycle === "annual" ? "ANNUAL" : "MONTHLY"} · ${amount.toFixed(2)}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleClose} style={{ padding: 4 }}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {submitted ? (
              /* ── Success state ── */
              <View style={{ alignItems: "center", paddingVertical: 32 }}>
                <CheckCircle size={52} color="#059669" />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 16,
                    fontWeight: "900",
                    color: colors.textPrimary,
                    marginTop: 16,
                    letterSpacing: 1,
                  }}
                >
                  SUBMISSION RECEIVED
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                    textAlign: "center",
                    marginTop: 8,
                    lineHeight: 16,
                  }}
                >
                  We'll review your proof and activate your plan within 24 hours.
                  You'll receive a notification when it's done.
                </Text>
              </View>
            ) : (
              <>
                {/* Step 1 */}
                <View
                  style={{
                    borderWidth: 1,
                    borderColor: "#059669",
                    backgroundColor: "#05966910",
                    padding: 16,
                    marginBottom: 12,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color: "#059669",
                      letterSpacing: 2,
                      marginBottom: 12,
                    }}
                  >
                    STEP 1 — SEND TO THIS NUMBER
                  </Text>

                  {/* Amount */}
                  <View
                    style={{
                      backgroundColor: colors.background,
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      padding: 12,
                      marginBottom: 10,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        color: colors.textSecondary,
                        letterSpacing: 2,
                        marginBottom: 4,
                      }}
                    >
                      AMOUNT TO SEND
                    </Text>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 28,
                        fontWeight: "900",
                        color: colors.textPrimary,
                      }}
                    >
                      ${amount.toFixed(2)}
                    </Text>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        color: colors.textSecondary,
                        marginTop: 2,
                      }}
                    >
                      USD
                    </Text>
                  </View>

                  {/* Receiving number */}
                  <View
                    style={{
                      backgroundColor: colors.background,
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      padding: 14,
                      marginBottom: 10,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        color: colors.textSecondary,
                        letterSpacing: 2,
                        marginBottom: 6,
                      }}
                    >
                      RECEIVING NUMBER
                    </Text>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 24,
                          fontWeight: "900",
                          color: colors.textPrimary,
                          letterSpacing: 2,
                        }}
                      >
                        {ECOCASH_NUMBER}
                      </Text>
                      <TouchableOpacity
                        onPress={handleCopy}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          backgroundColor: copied ? "#05966920" : colors.background,
                          borderWidth: 1,
                          borderColor: copied ? "#059669" : colors.textPrimary,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                        }}
                      >
                        <Copy size={12} color={copied ? "#059669" : colors.textPrimary} />
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 9,
                            fontWeight: "700",
                            color: copied ? "#059669" : colors.textPrimary,
                            letterSpacing: 1,
                          }}
                        >
                          {copied ? "COPIED!" : "COPY"}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 11,
                        color: colors.textSecondary,
                        marginTop: 6,
                      }}
                    >
                      Account name: {ECOCASH_NAME}
                    </Text>
                  </View>

                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                      lineHeight: 14,
                    }}
                  >
                    Open your EcoCash app → Send Money → Enter number above → Enter exact amount → Confirm.
                  </Text>
                </View>

                {/* Step 2 */}
                <View
                  style={{
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    padding: 16,
                    marginBottom: 16,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color: colors.textPrimary,
                      letterSpacing: 2,
                      marginBottom: 12,
                    }}
                  >
                    STEP 2 — UPLOAD PROOF OF PAYMENT
                  </Text>

                  {proofUri ? (
                    <View>
                      <Image
                        source={{ uri: proofUri }}
                        style={{
                          width: "100%",
                          height: 180,
                          resizeMode: "cover",
                          marginBottom: 10,
                        }}
                      />
                      <TouchableOpacity
                        onPress={handlePickProof}
                        style={{
                          borderWidth: 1,
                          borderColor: colors.textPrimary,
                          paddingVertical: 10,
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            fontWeight: "700",
                            color: colors.textPrimary,
                            letterSpacing: 1,
                          }}
                        >
                          CHANGE IMAGE
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={handlePickProof}
                      style={{
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        borderStyle: "dashed",
                        paddingVertical: 32,
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <Upload size={24} color={colors.textSecondary} />
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 11,
                          fontWeight: "700",
                          color: colors.textPrimary,
                          letterSpacing: 1,
                        }}
                      >
                        TAP TO UPLOAD SCREENSHOT
                      </Text>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 9,
                          color: colors.textSecondary,
                        }}
                      >
                        EcoCash confirmation SMS or app screenshot
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Submit */}
                <TouchableOpacity
                  onPress={handleSubmit}
                  disabled={uploading || !proofUri}
                  style={{
                    backgroundColor: proofUri ? "#059669" : "#6B7280",
                    paddingVertical: 16,
                    alignItems: "center",
                    opacity: uploading ? 0.7 : 1,
                  }}
                >
                  {uploading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 13,
                        fontWeight: "900",
                        color: "#fff",
                        letterSpacing: 2,
                      }}
                    >
                      SUBMIT PAYMENT PROOF
                    </Text>
                  )}
                </TouchableOpacity>

                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 9,
                    color: colors.textSecondary,
                    textAlign: "center",
                    marginTop: 10,
                    lineHeight: 14,
                  }}
                >
                  Your plan will be activated within 24 hours after verification.
                </Text>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

export default function UpgradeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { subscription, tierName } = useSubscription();
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("annual");
  const [selectedTier, setSelectedTier] = useState<TierKey>("vibe_pass");
  const [ecocashModalVisible, setEcocashModalVisible] = useState(false);
  const [purchaseTier, setPurchaseTier] = useState<string>("vibe_pass");
  const [purchaseName, setPurchaseName] = useState<string>("Vibe Pass");
  const [purchaseAccent, setPurchaseAccent] = useState<string>("#8B5CF6");
  const [purchaseAmount, setPurchaseAmount] = useState<number>(0);
  const [purchaseCycle, setPurchaseCycle] = useState<string>("annual");
  const [processing, setProcessing] = useState(false);

  const accent = TIER_ACCENTS[selectedTier];
  const price =
    billingCycle === "annual"
      ? TIERS[selectedTier].pricing.annual_usd
      : TIERS[selectedTier].pricing.monthly_usd;

  const handleSubscribe = () => {
    setPurchaseTier(selectedTier);
    setPurchaseName(TIERS[selectedTier].name);
    setPurchaseAccent(TIER_ACCENTS[selectedTier]);
    setPurchaseAmount(price);
    setPurchaseCycle(billingCycle);
    setEcocashModalVisible(true);
  };

  const handleCreditPack = async (packKey: string) => {
    const pack = CREDIT_PACKS.find(p => p.key === packKey);
    if (!pack) return;
    setPurchaseTier(packKey);
    setPurchaseName(pack.label);
    setPurchaseAccent(colors.textPrimary);
    setPurchaseAmount(pack.price_usd);
    setPurchaseCycle("one-off");
    setEcocashModalVisible(true);
  };

  return (
    <>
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
            paddingBottom: 8,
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
                color: colors.accent,
                letterSpacing: 3,
                marginBottom: 6,
              }}
            >
              // monetize
            </Text>
            <ExtrudedText color={colors.textPrimary} shadowColor={colors.accent} fontSize={24} depth={3} step={1.5}>
              UPGRADE
            </ExtrudedText>
          </View>
        </View>

        {/* Current tier */}
        <View style={{ paddingHorizontal: 20, marginTop: 12, marginBottom: 20 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              paddingHorizontal: 12,
              paddingVertical: 8,
              backgroundColor: colors.background,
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
              CURRENT PLAN:
            </Text>
            <View
              style={{
                backgroundColor: TIER_ACCENTS[subscription.tier],
                paddingHorizontal: 8,
                paddingVertical: 3,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  fontWeight: "900",
                  color: "#fff",
                  letterSpacing: 1,
                }}
              >
                {tierName.toUpperCase()}
              </Text>
            </View>
            {subscription.creditBalance > 0 && (
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                }}
              >
                • {subscription.creditBalance} credits
              </Text>
            )}
          </View>
        </View>

        {/* Billing toggle */}
        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
          <View
            style={{
              flexDirection: "row",
              borderWidth: 1,
              borderColor: colors.textPrimary,
              backgroundColor: colors.background,
            }}
          >
            {(["annual", "monthly"] as const).map((cycle) => {
              const isActive = billingCycle === cycle;
              return (
                <Pressable
                  key={cycle}
                  onPress={() => setBillingCycle(cycle)}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    alignItems: "center",
                    backgroundColor: isActive ? colors.textPrimary : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color: isActive ? colors.background : colors.textSecondary,
                      textTransform: "uppercase",
                      letterSpacing: 1,
                    }}
                  >
                    {cycle === "annual" ? "ANNUAL (SAVE 30%)" : "MONTHLY"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {billingCycle === "annual" && (
            <View
              style={{
                marginTop: 8,
                borderWidth: 1,
                borderColor: "#059669",
                backgroundColor: "#05966910",
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: "#059669",
                  letterSpacing: 1,
                }}
              >
                💡 ONE ECOCASH PAYMENT — NO RECURRING ANXIETY
              </Text>
            </View>
          )}
        </View>

        {/* Tier Cards */}
        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          {TIER_ORDER.map((tierKey) => {
            const tier = TIERS[tierKey];
            const Icon = TIER_ICONS[tierKey];
            const ac = TIER_ACCENTS[tierKey];
            const features = TIER_FEATURE_LABELS[tierKey];
            const isSelected = selectedTier === tierKey;
            const isCurrent = subscription.tier === tierKey;
            const p =
              billingCycle === "annual"
                ? tier.pricing.annual_usd
                : tier.pricing.monthly_usd;
            const monthlyEquiv =
              billingCycle === "annual" ? getAnnualMonthlyEquivalent(tierKey) : null;
            const isMostPopular = tierKey === "vibe_pass";

            return (
              <Pressable
                key={tierKey}
                onPress={() => setSelectedTier(tierKey)}
                style={{
                  borderWidth: isSelected ? 2.5 : 1.5,
                  borderColor: isSelected ? ac : colors.textPrimary,
                  borderRadius: 10,
                  backgroundColor: colors.surface,
                  shadowColor: isSelected ? ac : colors.hardShadow,
                  shadowOffset: { width: DEPTH.md, height: DEPTH.md },
                  shadowOpacity: isSelected ? 1 : 0.5,
                  shadowRadius: 0,
                  elevation: isSelected ? 7 : 3,
                  overflow: "hidden",
                }}
              >
                {isMostPopular && (
                  <View
                    style={{
                      backgroundColor: ac,
                      paddingVertical: 4,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        fontWeight: "900",
                        color: "#fff",
                        letterSpacing: 2,
                      }}
                    >
                      ★ MOST POPULAR
                    </Text>
                  </View>
                )}

                <View style={{ padding: 16 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 12,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View
                        style={{
                          width: 32,
                          height: 32,
                          backgroundColor: ac,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Icon size={16} color="#fff" />
                      </View>
                      <View>
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 14,
                            fontWeight: "900",
                            color: colors.textPrimary,
                            textTransform: "uppercase",
                            letterSpacing: 1,
                          }}
                        >
                          {tier.name}
                        </Text>
                        {tier.isB2B && (
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 8,
                              color: ac,
                              letterSpacing: 1,
                              marginTop: 2,
                            }}
                          >
                            {tierKey === "spot_partner" ? "VENUES" : "EVENTS & GROUPS"}
                          </Text>
                        )}
                      </View>
                    </View>

                    <View style={{ alignItems: "flex-end" }}>
                      {p === 0 ? (
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 18,
                            fontWeight: "900",
                            color: colors.textPrimary,
                          }}
                        >
                          Free
                        </Text>
                      ) : (
                        <>
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 18,
                              fontWeight: "900",
                              color: colors.textPrimary,
                            }}
                          >
                            ${p.toFixed(2)}
                          </Text>
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 8,
                              color: colors.textSecondary,
                            }}
                          >
                            {billingCycle === "annual" ? "/year" : "/month"}
                            {billingCycle === "annual" &&
                              monthlyEquiv !== null &&
                              ` ($${monthlyEquiv}/mo)`}
                          </Text>
                        </>
                      )}
                    </View>
                  </View>

                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.textSecondary,
                      lineHeight: 16,
                      marginBottom: 12,
                    }}
                  >
                    {tier.tagline}
                  </Text>

                  <View
                    style={{
                      height: 1,
                      backgroundColor: colors.textPrimary,
                      opacity: 0.2,
                      marginBottom: 12,
                    }}
                  />

                  <View style={{ gap: 6 }}>
                    {features.map((f, i) => (
                      <View
                        key={i}
                        style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}
                      >
                        <Check
                          size={12}
                          color={f.highlight ? ac : colors.textSecondary}
                          style={{ marginTop: 2 }}
                        />
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            color: f.highlight ? colors.textPrimary : colors.textSecondary,
                            fontWeight: f.highlight ? "700" : "400",
                            flex: 1,
                            lineHeight: 16,
                          }}
                        >
                          {f.text}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {isCurrent && (
                    <View
                      style={{
                        marginTop: 12,
                        borderWidth: 1,
                        borderColor: ac,
                        paddingVertical: 8,
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          fontWeight: "900",
                          color: ac,
                          letterSpacing: 2,
                        }}
                      >
                        CURRENT PLAN
                      </Text>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Payment section — EcoCash only */}
        {selectedTier !== "explorer" && selectedTier !== subscription.tier && (
          <View style={{ paddingHorizontal: 20, marginTop: 24 }}>
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: colors.background,
                shadowColor: colors.textPrimary,
                shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 0,
                padding: 16,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                  marginBottom: 4,
                }}
              >
                PAYMENT METHOD
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                  marginBottom: 16,
                  lineHeight: 14,
                }}
              >
                PAY VIA ECOCASH — NO CARD REQUIRED.
              </Text>

              {/* EcoCash pill — always selected, not interactive */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  padding: 14,
                  borderWidth: 2,
                  borderColor: "#059669",
                  backgroundColor: "#05966910",
                  marginBottom: 16,
                }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderWidth: 2,
                    borderColor: "#059669",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{ width: 10, height: 10, backgroundColor: "#059669" }}
                  />
                </View>
                <Smartphone size={18} color="#059669" />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 13,
                      fontWeight: "900",
                      color: colors.textPrimary,
                    }}
                  >
                    EcoCash
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    Send to {ECOCASH_NUMBER} · {ECOCASH_NAME}
                  </Text>
                </View>
              </View>

              {/* Subscribe CTA */}
              <Pressable
                onPress={handleSubscribe}
                style={{
                  backgroundColor: accent,
                  paddingVertical: 16,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 12,
                    fontWeight: "900",
                    color: "#fff",
                    letterSpacing: 2,
                  }}
                >
                  SUBSCRIBE TO {TIERS[selectedTier].name.toUpperCase()}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Credit Pack Alternative */}
        <View style={{ paddingHorizontal: 20, marginTop: 24 }}>
          <View
            style={{
              borderWidth: 1.5,
              borderColor: colors.textPrimary,
              borderRadius: 8,
              backgroundColor: colors.surface,
              shadowColor: colors.hardShadow,
              shadowOffset: { width: DEPTH.md, height: DEPTH.md },
              shadowOpacity: 1,
              shadowRadius: 0,
              elevation: 6,
              padding: 16,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 }}
            >
              <Gift size={16} color={colors.textPrimary} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                }}
              >
                AI CREDIT PACKS
              </Text>
            </View>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                marginBottom: 16,
                lineHeight: 14,
              }}
            >
              ONE-OFF AI PLAN CREDITS. NO SUBSCRIPTION NEEDED.
            </Text>

            <View style={{ gap: 8 }}>
              {CREDIT_PACKS.map((pack) => (
                <Pressable
                  key={pack.key}
                  onPress={() => handleCreditPack(pack.key)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: 12,
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Sparkles size={14} color={colors.textSecondary} />
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 12,
                        fontWeight: "700",
                        color: colors.textPrimary,
                      }}
                    >
                      {pack.label}
                    </Text>
                  </View>
                  <View
                    style={{
                      backgroundColor: colors.textPrimary,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 11,
                        fontWeight: "900",
                        color: colors.background,
                      }}
                    >
                      ${pack.price_usd.toFixed(2)}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* EcoCash modal */}
      <EcoCashModal
        visible={ecocashModalVisible}
        tier={purchaseTier}
        itemName={purchaseName}
        accent={purchaseAccent}
        billingCycle={purchaseCycle}
        amount={purchaseAmount}
        onClose={() => setEcocashModalVisible(false)}
        onSuccess={() => {
          setEcocashModalVisible(false);
          router.back();
        }}
      />
    </>
  );
}
