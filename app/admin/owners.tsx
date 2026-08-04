import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Check, UserCheck, X } from 'lucide-react-native';
import { serif, sans, RADIUS } from '@/lib/design';
import { AdminCard, AdminColumn, Badge, Btn, EmptyState, LoadingState, PageHeader, useAdminTheme } from '@/components/admin/ui';
import { listPendingClaims, moderateClaim, type VenueClaim } from '@/lib/promos';

/**
 * Venue-ownership claim queue.
 *
 * Approving here is the ONLY thing that turns owns_venue() true, which in turn
 * lets that account edit the venue's menu and post promos. There is no
 * automated proof of ownership — check the contact details against the venue
 * before approving.
 */
export default function AdminVenueClaimsScreen() {
  const { colors } = useAdminTheme();
  const admin = useAdminTheme();
  const [claims, setClaims] = useState<VenueClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    loadClaims();
  }, []);

  async function loadClaims() {
    setLoading(true);
    try {
      setClaims(await listPendingClaims());
    } finally {
      setLoading(false);
    }
  }

  async function handleModeration(claimId: string, status: 'approved' | 'rejected') {
    setProcessingId(claimId);
    try {
      await moderateClaim(claimId, status);
      await loadClaims();
    } finally {
      setProcessingId(null);
    }
  }

  if (loading) return <LoadingState label="Loading claim queue…" />;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <AdminColumn>
        <PageHeader
          title="Venue claims"
          subtitle="Approving grants this account menu editing and promo posting for that venue. Verify the contact before you approve."
        />

        {claims.length === 0 ? (
          <AdminCard>
            <EmptyState
              icon={<UserCheck size={36} color={colors.textSemi} />}
              title="Queue is clear"
              message="No ownership claims waiting."
            />
          </AdminCard>
        ) : (
          <View style={{ gap: 16 }}>
            {claims.map((claim) => (
              <AdminCard key={claim.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 18, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                    {claim.restaurants?.name ?? 'Venue'}
                  </Text>
                  <Badge label="pending" tone="warn" />
                </View>

                <Text style={{ fontFamily: sans, color: colors.textPrimary, fontSize: 14, marginTop: 10 }}>
                  {claim.contact_name || 'No name given'}
                  {claim.contact_phone ? ` · ${claim.contact_phone}` : ''}
                </Text>
                {claim.note ? (
                  <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, marginTop: 6, lineHeight: 20 }}>
                    “{claim.note}”
                  </Text>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                  <Btn
                    label="Approve"
                    onPress={() => handleModeration(claim.id, 'approved')}
                    loading={processingId === claim.id}
                    disabled={processingId === claim.id}
                    icon={<Check size={15} color="#0B100D" />}
                    style={{ flex: 1, borderRadius: RADIUS.soft }}
                  />
                  <Btn
                    label="Reject"
                    kind="danger"
                    onPress={() => handleModeration(claim.id, 'rejected')}
                    disabled={processingId === claim.id}
                    icon={<X size={15} color={admin.danger} />}
                    style={{ flex: 1, borderRadius: RADIUS.soft }}
                  />
                </View>
              </AdminCard>
            ))}
          </View>
        )}
      </AdminColumn>
    </ScrollView>
  );
}
