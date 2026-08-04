import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight, LogOut, Store } from 'lucide-react-native';
import { serif, sans, RADIUS } from '@/lib/design';
import { AdminCard, AdminColumn, Badge, Btn, EmptyState, LoadingState, PageHeader, useAdminTheme } from '@/components/admin/ui';
import { useAuth } from '@/context/AuthContext';
import { listMyVenues } from '@/lib/promos';

type Row = Awaited<ReturnType<typeof listMyVenues>>[number];

/** Landing page for a venue owner: their claims, and a way to file a new one. */
export default function MyVenuesScreen() {
  const router = useRouter();
  const { colors } = useAdminTheme();
  const { signOut } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Refetch on focus: coming back from claim.tsx should show the new pending row.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        setLoading(true);
        try {
          const data = await listMyVenues();
          if (active) { setRows(data); setError(null); }
        } catch (err: any) {
          if (active) setError(err.message ?? 'Failed to load your venues.');
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => { active = false; };
    }, []),
  );

  if (loading) return <LoadingState label="Loading your venues…" />;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <AdminColumn>
        <PageHeader
          title="My venues"
          subtitle="Keep your menu current and post the offers you're running. Live promos badge your venue and get quoted by the AI planner."
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Btn label="Claim a venue" small onPress={() => router.push('/venue/claim' as any)} />
              <Btn
                label="Sign out"
                kind="ghost"
                small
                onPress={() => signOut()}
                icon={<LogOut size={14} color={colors.textPrimary} />}
              />
            </View>
          }
        />

        {error ? (
          <AdminCard stripe={colors.accent}>
            <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13 }}>{error}</Text>
          </AdminCard>
        ) : rows.length === 0 ? (
          <AdminCard>
            <EmptyState
              icon={<Store size={36} color={colors.textSemi} />}
              title="No venues yet"
              message="Claim your venue and we'll verify it, usually within a day."
            />
            <Btn label="Claim a venue" onPress={() => router.push('/venue/claim' as any)} style={{ alignSelf: 'center' }} />
          </AdminCard>
        ) : (
          <View style={{ gap: 12 }}>
            {rows.map((row) => {
              const approved = row.status === 'approved';
              return (
                <AdminCard
                  key={row.restaurantId}
                  onPress={approved ? () => router.push(`/venue/${row.restaurantId}` as any) : undefined}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 18, fontWeight: '700' }} numberOfLines={1}>
                        {row.name}
                      </Text>
                      <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12.5, marginTop: 4 }}>
                        {approved
                          ? 'Tap to edit your menu and promos'
                          : row.status === 'pending'
                            ? 'Waiting on verification'
                            : 'Claim was not approved — get in touch'}
                      </Text>
                    </View>
                    <Badge
                      label={row.status}
                      tone={approved ? 'ok' : row.status === 'pending' ? 'warn' : 'danger'}
                    />
                    {approved ? <ChevronRight size={18} color={colors.textSemi} /> : null}
                  </View>
                </AdminCard>
              );
            })}
          </View>
        )}

        <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 11.5, marginTop: 20, lineHeight: 18, borderRadius: RADIUS.soft }}>
          Menu changes go live straight away. Promos are checked by our team first — usually the same day.
        </Text>
      </AdminColumn>
    </ScrollView>
  );
}
