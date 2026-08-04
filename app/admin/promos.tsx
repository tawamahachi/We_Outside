import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Check, TicketPercent, X } from 'lucide-react-native';
import { serif, sans, RADIUS } from '@/lib/design';
import { AdminCard, AdminColumn, Badge, Btn, EmptyState, LoadingState, PageHeader, useAdminTheme } from '@/components/admin/ui';
import { describePromoWindow, listPendingPromos, moderatePromo, type VenuePromo } from '@/lib/promos';

export default function AdminPromoModerationScreen() {
  const { colors } = useAdminTheme();
  const admin = useAdminTheme();
  const [promos, setPromos] = useState<VenuePromo[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    loadPromos();
  }, []);

  async function loadPromos() {
    setLoading(true);
    try {
      setPromos(await listPendingPromos());
    } finally {
      setLoading(false);
    }
  }

  async function handleModeration(promoId: string, status: 'approved' | 'rejected') {
    setProcessingId(promoId);
    try {
      await moderatePromo(promoId, status);
      await loadPromos();
    } finally {
      setProcessingId(null);
    }
  }

  if (loading) return <LoadingState label="Loading promo queue…" />;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <AdminColumn>
        <PageHeader
          title="Promo queue"
          subtitle="Venue-written offers. Approved promos badge the venue, nudge itinerary ranking and are quoted by the AI — read them properly."
        />

        {promos.length === 0 ? (
          <AdminCard>
            <EmptyState
              icon={<TicketPercent size={36} color={colors.textSemi} />}
              title="Queue is clear"
              message="No promos waiting for review."
            />
          </AdminCard>
        ) : (
          <View style={{ gap: 16 }}>
            {promos.map((promo) => (
              <AdminCard key={promo.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 18, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                    {promo.restaurants?.name ?? 'Venue'}
                  </Text>
                  <Badge label="pending" tone="warn" />
                </View>

                <Text style={{ fontFamily: sans, color: colors.textPrimary, fontSize: 15, fontWeight: '700', marginTop: 10 }}>
                  {promo.title}
                </Text>
                {promo.details ? (
                  <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, marginTop: 5, lineHeight: 20 }}>
                    {promo.details}
                  </Text>
                ) : null}
                <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12, marginTop: 8 }}>
                  {describePromoWindow(promo)}
                </Text>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                  <Btn
                    label="Approve"
                    onPress={() => handleModeration(promo.id, 'approved')}
                    loading={processingId === promo.id}
                    disabled={processingId === promo.id}
                    icon={<Check size={15} color="#0B100D" />}
                    style={{ flex: 1, borderRadius: RADIUS.soft }}
                  />
                  <Btn
                    label="Reject"
                    kind="danger"
                    onPress={() => handleModeration(promo.id, 'rejected')}
                    disabled={processingId === promo.id}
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
