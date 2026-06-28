import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Alert,
  Platform,
  Image,
  TextInput,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { supabase } from "@/lib/supabase";
import {
  getTierPrice,
  type TierKey,
  type BillingCycle,
} from "@/lib/subscription-tiers";
import { useTheme } from "@/context/ThemeContext";
import {
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Eye,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from "lucide-react-native";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

// ─── Types ────────────────────────────────────────────────────────────────────

type SubmissionStatus = "pending" | "approved" | "rejected";

type PaymentSubmission = {
  id: string;
  created_at: string;
  user_id: string | null;
  user_email: string | null;
  tier: string;
  billing_cycle: string;
  amount_usd: number;
  payment_method: string;
  ecocash_reference: string | null;
  proof_url: string | null;
  status: SubmissionStatus;
  admin_note: string | null;
  reviewed_at: string | null;
};

const STATUS_COLORS: Record<SubmissionStatus, string> = {
  pending: "#D97706",
  approved: "#059669",
  rejected: "#EF4444",
};

const STATUS_ICONS = {
  pending: Clock,
  approved: CheckCircle2,
  rejected: XCircle,
};

const TIER_LABELS: Record<string, string> = {
  explorer: "Free Trial",
  weekly_pass: "Weekly",
  vibe_pass: "Monthly",
};

// ─── Review Modal ─────────────────────────────────────────────────────────────

function ReviewModal({
  submission,
  visible,
  onClose,
  onDone,
}: {
  submission: PaymentSubmission | null;
  visible: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const { colors } = useTheme();
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [proofExpanded, setProofExpanded] = useState(true);
  const [proofUri, setProofUri] = useState<string | null>(null);

  // The payment-proofs bucket is private; resolve a short-lived signed URL for
  // whatever the submission stored (object path for new rows, or a full public
  // URL for legacy rows — we extract the in-bucket path from either form).
  useEffect(() => {
    let active = true;
    setProofUri(null);
    const raw = submission?.proof_url;
    if (!raw) return;
    const marker = "/payment-proofs/";
    const path = raw.includes(marker)
      ? raw.slice(raw.indexOf(marker) + marker.length)
      : raw;
    (async () => {
      const { data, error } = await supabase.storage
        .from("payment-proofs")
        .createSignedUrl(path, 3600);
      if (active && !error && data?.signedUrl) setProofUri(data.signedUrl);
    })();
    return () => {
      active = false;
    };
  }, [submission?.id, submission?.proof_url]);

  if (!submission) return null;

  const handleDecision = async (decision: "approved" | "rejected") => {
    setSaving(true);
    try {
      // Approval + activation happen atomically in a SECURITY DEFINER RPC that
      // verifies admin rights server-side. Errors now surface instead of being
      // swallowed (the old client-side upsert was silently RLS-blocked).
      const { error } = await (supabase as any).rpc("admin_review_payment", {
        p_submission_id: submission.id,
        p_decision: decision,
        p_note: note || null,
      });
      if (error) throw error;

      onDone();
      onClose();
    } catch (e: any) {
      const msg = e?.message ?? "Failed to update submission.";
      if (Platform.OS === "web") window.alert(msg);
      else Alert.alert("Error", msg);
    } finally {
      setSaving(false);
    }
  };

  const statusColor = STATUS_COLORS[submission.status];

  // Sanity-check the amount the user typed against our real tier pricing so an
  // admin can spot a mismatched/under-paid submission at a glance.
  const expectedPrice = getTierPrice(
    submission.tier as TierKey,
    submission.billing_cycle as BillingCycle,
  );
  const amountMatches =
    typeof submission.amount_usd === "number" &&
    Math.abs(submission.amount_usd - expectedPrice) < 0.01;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View
        style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.6)" }}
      >
        <View
          style={{
            backgroundColor: colors.background,
            borderTopWidth: 2,
            borderTopColor: statusColor,
            padding: 20,
            paddingBottom: 40,
            maxHeight: "92%",
          }}
        >
          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 14,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  letterSpacing: 1,
                }}
              >
                REVIEW SUBMISSION
              </Text>
              <TouchableOpacity
                onPress={onClose}
                style={{ padding: 4 }}
                accessibilityRole="button"
                accessibilityLabel="Close review"
              >
                <XCircle size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Meta */}
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                padding: 12,
                marginBottom: 12,
                gap: 6,
              }}
            >
              {[
                ["User", submission.user_email ?? submission.user_id ?? "Anonymous"],
                ["Tier", TIER_LABELS[submission.tier] ?? submission.tier],
                ["Billing", submission.billing_cycle],
                ["Amount", `$${submission.amount_usd?.toFixed(2)} USD`],
                [
                  "Expected",
                  `$${expectedPrice.toFixed(2)} ${amountMatches ? "✓" : "— MISMATCH"}`,
                ],
                ["Method", submission.payment_method || "EcoCash"],
                [
                  "Reference",
                  submission.ecocash_reference ?? "Not provided",
                ],
                [
                  "Submitted",
                  new Date(submission.created_at).toLocaleString(),
                ],
              ].map(([label, value]) => (
                <View
                  key={label}
                  style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      fontWeight: "700",
                      color: colors.textSecondary,
                      letterSpacing: 1,
                      width: 80,
                      paddingTop: 1,
                    }}
                  >
                    {label}:
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      color: colors.textPrimary,
                      flex: 1,
                    }}
                  >
                    {value}
                  </Text>
                </View>
              ))}

              {/* Status badge */}
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 9,
                    fontWeight: "700",
                    color: colors.textSecondary,
                    letterSpacing: 1,
                    width: 80,
                  }}
                >
                  Status:
                </Text>
                <View
                  style={{
                    backgroundColor: `${statusColor}20`,
                    borderWidth: 1,
                    borderColor: statusColor,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      fontWeight: "900",
                      color: statusColor,
                      letterSpacing: 1,
                    }}
                  >
                    {submission.status.toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>

            {/* Proof of payment */}
            {submission.proof_url ? (
              <View style={{ marginBottom: 12 }}>
                <TouchableOpacity
                  onPress={() => setProofExpanded(!proofExpanded)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: 10,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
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
                    PROOF OF PAYMENT
                  </Text>
                  {proofExpanded ? (
                    <ChevronUp size={16} color={colors.textSecondary} />
                  ) : (
                    <ChevronDown size={16} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>
                {proofExpanded &&
                  (proofUri ? (
                    <Image
                      source={{ uri: proofUri }}
                      style={{ width: "100%", height: 280, resizeMode: "contain" }}
                    />
                  ) : (
                    <View
                      style={{
                        height: 120,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <ActivityIndicator color={colors.textSecondary} />
                    </View>
                  ))}
              </View>
            ) : (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: "#EF444440",
                  backgroundColor: "#EF444410",
                  padding: 12,
                  marginBottom: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <AlertCircle size={14} color="#EF4444" />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: "#EF4444",
                    fontWeight: "700",
                  }}
                >
                  No proof of payment uploaded
                </Text>
              </View>
            )}

            {/* Admin note */}
            {submission.status === "pending" && (
              <>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    fontWeight: "700",
                    color: colors.textSecondary,
                    letterSpacing: 1,
                    marginBottom: 6,
                  }}
                >
                  ADMIN NOTE (OPTIONAL)
                </Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Reason for rejection, or confirmation ref..."
                  placeholderTextColor={colors.textSecondary}
                  multiline
                  numberOfLines={3}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                    fontFamily: mono,
                    fontSize: 12,
                    padding: 12,
                    marginBottom: 16,
                    height: 80,
                    textAlignVertical: "top",
                    backgroundColor: colors.surface,
                  }}
                />

                {/* Decision buttons */}
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <TouchableOpacity
                    onPress={() => handleDecision("rejected")}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="Reject payment"
                    style={{
                      flex: 1,
                      paddingVertical: 14,
                      alignItems: "center",
                      backgroundColor: "#EF444418",
                      borderWidth: 1,
                      borderColor: "#EF4444",
                    }}
                  >
                    {saving ? (
                      <ActivityIndicator color="#EF4444" />
                    ) : (
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 11,
                          fontWeight: "900",
                          color: "#EF4444",
                          letterSpacing: 1,
                        }}
                      >
                        REJECT
                      </Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDecision("approved")}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="Approve and activate subscription"
                    style={{
                      flex: 2,
                      paddingVertical: 14,
                      alignItems: "center",
                      backgroundColor: "#059669",
                    }}
                  >
                    {saving ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 11,
                          fontWeight: "900",
                          color: "#fff",
                          letterSpacing: 1,
                        }}
                      >
                        ✓ APPROVE & ACTIVATE
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* Already reviewed */}
            {submission.status !== "pending" && (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: statusColor,
                  backgroundColor: `${statusColor}10`,
                  padding: 12,
                  marginTop: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: statusColor,
                    fontWeight: "700",
                    letterSpacing: 1,
                    marginBottom: 4,
                  }}
                >
                  {submission.status === "approved"
                    ? "✓ APPROVED — SUBSCRIPTION ACTIVATED"
                    : "✗ REJECTED"}
                </Text>
                {submission.admin_note && (
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.textSecondary,
                    }}
                  >
                    Note: {submission.admin_note}
                  </Text>
                )}
                {submission.reviewed_at && (
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                      marginTop: 4,
                    }}
                  >
                    {new Date(submission.reviewed_at).toLocaleString()}
                  </Text>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ─── Main Admin Payments Screen ───────────────────────────────────────────────

export default function AdminPaymentsScreen() {
  const { colors } = useTheme();
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<SubmissionStatus | "all">("pending");
  const [selected, setSelected] = useState<PaymentSubmission | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  const fetchSubmissions = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      let query = (supabase as any)
        .from("payment_submissions")
        .select("*")
        .order("created_at", { ascending: false });

      if (filterStatus !== "all") {
        query = query.eq("status", filterStatus);
      }

      const { data, error } = await query;
      if (error) throw error;
      setSubmissions(data ?? []);
    } catch (e: any) {
      const msg = e?.message ?? "Failed to load submissions.";
      if (Platform.OS === "web") window.alert(msg);
      else Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useFocusEffect(
    useCallback(() => {
      fetchSubmissions();
    }, [fetchSubmissions]),
  );

  const pendingCount = submissions.filter((s) => s.status === "pending").length;

  const openReview = (submission: PaymentSubmission) => {
    setSelected(submission);
    setModalVisible(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 16,
              fontWeight: "900",
              color: colors.textPrimary,
              letterSpacing: 1,
            }}
          >
            PAYMENTS
          </Text>
          {pendingCount > 0 && (
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: "#D97706",
                fontWeight: "700",
                marginTop: 2,
              }}
            >
              {pendingCount} pending review
            </Text>
          )}
        </View>
        <TouchableOpacity
          onPress={() => fetchSubmissions(true)}
          accessibilityRole="button"
          accessibilityLabel="Refresh submissions"
          style={{
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 9,
            borderRadius: 8,
          }}
        >
          <RefreshCw size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Status filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexShrink: 0, maxHeight: 48 }}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingVertical: 8,
          gap: 8,
          alignItems: "center",
        }}
      >
        {(["all", "pending", "approved", "rejected"] as const).map((s) => {
          const active = filterStatus === s;
          const color =
            s === "all"
              ? colors.textPrimary
              : STATUS_COLORS[s as SubmissionStatus];
          return (
            <TouchableOpacity
              key={s}
              onPress={() => setFilterStatus(s)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 6,
                backgroundColor: active ? color : colors.surface,
                borderWidth: 1,
                borderColor: active ? color : colors.border,
                borderRadius: 999,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  fontWeight: "700",
                  color: active ? "#fff" : colors.textPrimary,
                }}
              >
                {s.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* List */}
      {loading ? (
        <ActivityIndicator
          size="large"
          color={colors.accent}
          style={{ marginTop: 40 }}
        />
      ) : submissions.length === 0 ? (
        <View style={{ alignItems: "center", marginTop: 60 }}>
          <AlertCircle size={40} color={colors.textSecondary} />
          <Text
            style={{
              fontFamily: mono,
              fontSize: 14,
              fontWeight: "700",
              color: colors.textSecondary,
              marginTop: 12,
            }}
          >
            No {filterStatus !== "all" ? filterStatus : ""} submissions
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 12, gap: 10 }}
          showsVerticalScrollIndicator={false}
        >
          {submissions.map((sub) => {
            const StatusIcon = STATUS_ICONS[sub.status];
            const statusColor = STATUS_COLORS[sub.status];
            return (
              <TouchableOpacity
                key={sub.id}
                onPress={() => openReview(sub)}
                style={{
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor:
                    sub.status === "pending" ? "#D97706" : colors.border,
                  borderRadius: 10,
                  padding: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                {/* Status icon */}
                <View
                  style={{
                    width: 36,
                    height: 36,
                    backgroundColor: `${statusColor}20`,
                    borderRadius: 18,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <StatusIcon size={18} color={statusColor} />
                </View>

                {/* Details */}
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 13,
                      fontWeight: "800",
                      color: colors.textPrimary,
                    }}
                  >
                    {TIER_LABELS[sub.tier] ?? sub.tier} · $
                    {sub.amount_usd}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.textSecondary,
                      marginTop: 2,
                    }}
                    numberOfLines={1}
                  >
                    {sub.user_email ?? sub.user_id ?? "Anonymous"}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                      marginTop: 2,
                    }}
                  >
                    {new Date(sub.created_at).toLocaleDateString()} ·{" "}
                    {sub.billing_cycle} · {sub.payment_method}
                  </Text>
                </View>

                {/* Proof indicator */}
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <View
                    style={{
                      backgroundColor: `${statusColor}20`,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 4,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 8,
                        fontWeight: "900",
                        color: statusColor,
                        letterSpacing: 1,
                      }}
                    >
                      {sub.status.toUpperCase()}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Eye
                      size={10}
                      color={sub.proof_url ? "#059669" : "#EF4444"}
                    />
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        color: sub.proof_url ? "#059669" : "#EF4444",
                      }}
                    >
                      {sub.proof_url ? "proof" : "no proof"}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* Review modal */}
      <ReviewModal
        submission={selected}
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onDone={() => fetchSubmissions(true)}
      />
    </View>
  );
}
