import { useState, useCallback, type ReactNode } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  ActivityIndicator, Platform,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import {
  getAdminDashboardMetrics, type DashboardMetrics,
} from '@/lib/admin-analytics';
import {
  RefreshCw, CreditCard, DollarSign, Users, TrendingUp,
  Activity, Building2, ChevronRight, AlertCircle,
  Image as ImageIcon, Sparkles,
} from 'lucide-react-native';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const TIER_META: Record<string, { label: string; color: string }> = {
  explorer:    { label: 'Free Trial', color: '#94a3b8' },
  weekly_pass: { label: 'Weekly',     color: '#38bdf8' },
  vibe_pass:   { label: 'Monthly',    color: '#a78bfa' },
  spot_partner:{ label: 'Spot Partner', color: '#34d399' },
  city_curator:{ label: 'City Curator', color: '#f59e0b' },
};

function money(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (v >= 1000) return `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
  return `$${v.toFixed(v % 1 === 0 ? 0 : 2)}`;
}

// ════════════════════════════════════════════════════════════════════════════
// Dashboard
// ════════════════════════════════════════════════════════════════════════════

export default function AdminDashboard() {
  const { colors } = useTheme();
  const router = useRouter();

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMetrics = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await getAdminDashboardMetrics();
      setMetrics(data);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchMetrics(true); }, [fetchMetrics]));

  // ─── Derived ───────────────────────────────────────────────────────────────

  const conversion = metrics && metrics.subscribers.total_users > 0
    ? Math.round((metrics.subscribers.active_paid / metrics.subscribers.total_users) * 100)
    : 0;

  const maxDaily = metrics?.revenue_daily?.reduce((m, d) => Math.max(m, d.amount), 0) ?? 0;
  const tierEntries = metrics ? Object.entries(metrics.subscribers.by_tier) : [];
  const maxTier = tierEntries.reduce((m, [, c]) => Math.max(m, Number(c)), 0);

  // ─── Sub-components ──────────────────────────────────────────────────────────

  const SectionLabel = ({ icon, children }: { icon?: ReactNode; children: ReactNode }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24, marginBottom: 12 }}>
      {icon}
      <Text style={{ fontFamily: mono, color: colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 }}>
        {children}
      </Text>
    </View>
  );

  const Kpi = ({ label, value, color, hint }: { label: string; value: string; color?: string; hint?: string }) => (
    <View style={{ flex: 1, minWidth: '46%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 14 }}>
      <Text style={{ color: color ?? colors.textPrimary, fontSize: 26, fontWeight: '900' }}>{value}</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 }}>{label}</Text>
      {hint ? <Text style={{ color: colors.textSemi, fontSize: 10, marginTop: 2 }}>{hint}</Text> : null}
    </View>
  );

  // ─── States ──────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={{ color: colors.textSecondary, marginTop: 12, fontWeight: '600' }}>Loading dashboard…</Text>
      </View>
    );
  }

  if (error || !metrics) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
        <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700', marginBottom: 6, textAlign: 'center' }}>Couldn't load metrics</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 13, textAlign: 'center', marginBottom: 16 }}>{error}</Text>
        <TouchableOpacity onPress={() => fetchMetrics()} style={{ backgroundColor: colors.accent, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12 }}>
          <Text style={{ color: colors.background, fontWeight: '800' }}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { revenue, subscribers, engagement, pending, catalog } = metrics;

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
       <View style={{ width: '100%', maxWidth: 820, alignSelf: 'center' }}>

        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <View>
            <Text style={{ fontFamily: mono, color: colors.textPrimary, fontSize: 20, fontWeight: '900', letterSpacing: 1 }}>DASHBOARD</Text>
            <Text style={{ color: colors.textSemi, fontSize: 11, marginTop: 2 }}>
              Updated {new Date(metrics.generated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
          <TouchableOpacity onPress={() => fetchMetrics(true)} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 10 }}>
            <RefreshCw size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* ── KPI grid ── */}
        <SectionLabel icon={<DollarSign size={14} color={colors.accent} />}>KEY METRICS</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Kpi label="Revenue (this month)" value={money(revenue.approved_mtd)} color="#22c55e" hint={`${money(revenue.approved_total)} all-time`} />
          <Kpi label="Active paid subs" value={String(subscribers.active_paid)} color={colors.accent} hint={`${subscribers.total_users} total users`} />
          <Kpi label="New subs (this month)" value={String(subscribers.new_mtd)} hint={subscribers.cancelled_mtd > 0 ? `${subscribers.cancelled_mtd} cancelled` : 'no cancellations'} />
          <Kpi label="Paid conversion" value={`${conversion}%`} color={conversion >= 10 ? '#22c55e' : '#f59e0b'} hint="active paid / total users" />
        </View>

        {/* ── Pending actions ── */}
        <SectionLabel icon={<Activity size={14} color="#f59e0b" />}>NEEDS ATTENTION</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity onPress={() => router.push('/admin/payments' as any)}
            style={{ flex: 1, backgroundColor: colors.surface, borderColor: pending.payments > 0 ? '#D97706' : colors.border, borderWidth: 1, borderRadius: 14, padding: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <CreditCard size={18} color={pending.payments > 0 ? '#D97706' : colors.textSecondary} />
              <ChevronRight size={16} color={colors.textSecondary} />
            </View>
            <Text style={{ color: pending.payments > 0 ? '#D97706' : colors.textPrimary, fontSize: 24, fontWeight: '900', marginTop: 8 }}>{pending.payments}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>Payments to review</Text>
            {revenue.pending_value > 0 && (
              <Text style={{ color: colors.textSemi, fontSize: 10, marginTop: 2 }}>{money(revenue.pending_value)} pending value</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.push('/admin/photos' as any)}
            style={{ flex: 1, backgroundColor: colors.surface, borderColor: pending.photos > 0 ? '#D97706' : colors.border, borderWidth: 1, borderRadius: 14, padding: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <ImageIcon size={18} color={pending.photos > 0 ? '#D97706' : colors.textSecondary} />
              <ChevronRight size={16} color={colors.textSecondary} />
            </View>
            <Text style={{ color: pending.photos > 0 ? '#D97706' : colors.textPrimary, fontSize: 24, fontWeight: '900', marginTop: 8 }}>{pending.photos}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>Photos to moderate</Text>
          </TouchableOpacity>
        </View>

        {/* ── Revenue trend ── */}
        <SectionLabel icon={<TrendingUp size={14} color="#22c55e" />}>REVENUE · LAST 14 DAYS</SectionLabel>
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 16 }}>
          {metrics.revenue_daily.length === 0 || maxDaily === 0 ? (
            <Text style={{ color: colors.textSemi, fontSize: 13, textAlign: 'center', paddingVertical: 16 }}>No approved revenue in the last 14 days.</Text>
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 4 }}>
                {metrics.revenue_daily.map((d) => (
                  <View key={d.day} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                    <View style={{ width: '70%', height: Math.max(4, (d.amount / maxDaily) * 96), backgroundColor: colors.accent, borderRadius: 3 }} />
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                <Text style={{ color: colors.textSemi, fontSize: 10 }}>{metrics.revenue_daily[0]?.day.slice(5)}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 10, fontWeight: '700' }}>peak {money(maxDaily)}/day</Text>
                <Text style={{ color: colors.textSemi, fontSize: 10 }}>{metrics.revenue_daily[metrics.revenue_daily.length - 1]?.day.slice(5)}</Text>
              </View>
            </>
          )}
        </View>

        {/* ── Subscribers by tier ── */}
        <SectionLabel icon={<Users size={14} color={colors.accent} />}>SUBSCRIBERS BY TIER</SectionLabel>
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 16, gap: 12 }}>
          {tierEntries.length === 0 ? (
            <Text style={{ color: colors.textSemi, fontSize: 13, textAlign: 'center' }}>No active subscriptions yet.</Text>
          ) : (
            tierEntries
              .sort((a, b) => Number(b[1]) - Number(a[1]))
              .map(([tier, count]) => {
                const meta = TIER_META[tier] ?? { label: tier, color: colors.textSecondary };
                const pct = maxTier > 0 ? (Number(count) / maxTier) * 100 : 0;
                return (
                  <View key={tier}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: '700' }}>{meta.label}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '700' }}>{String(count)}</Text>
                    </View>
                    <View style={{ height: 8, backgroundColor: colors.border, borderRadius: 4, overflow: 'hidden' }}>
                      <View style={{ width: `${pct}%`, height: 8, backgroundColor: meta.color, borderRadius: 4 }} />
                    </View>
                  </View>
                );
              })
          )}
        </View>

        {/* ── Engagement ── */}
        <SectionLabel icon={<Sparkles size={14} color="#a78bfa" />}>ENGAGEMENT</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Kpi label="AI plans (this month)" value={String(engagement.ai_plans_mtd)} color="#a78bfa" />
          <Kpi label="Plans saved (7 days)" value={String(engagement.saved_plans_7d)} hint={`${engagement.saved_plans_total} all-time`} />
          <Kpi label="Completed outings" value={String(engagement.completed_plans)} color="#22c55e" />
          <Kpi label="Total saved plans" value={String(engagement.saved_plans_total)} />
        </View>

        {/* ── Catalog health ── */}
        <SectionLabel icon={<Building2 size={14} color={colors.accent} />}>CATALOG HEALTH</SectionLabel>
        <TouchableOpacity activeOpacity={0.9} onPress={() => router.push('/admin/restaurants' as any)}
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 16 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {[
              { label: 'Venues', value: catalog.venues, color: colors.textPrimary },
              { label: 'Hidden', value: catalog.venues_hidden, color: catalog.venues_hidden > 0 ? '#f59e0b' : colors.textPrimary },
              { label: 'No menu', value: catalog.venues_no_menu, color: catalog.venues_no_menu > 0 ? '#ef4444' : '#22c55e' },
              { label: 'No coords', value: catalog.venues_no_coords, color: catalog.venues_no_coords > 0 ? '#f59e0b' : '#22c55e' },
              { label: 'Branches', value: catalog.branches, color: colors.textPrimary },
              { label: 'Menu items', value: catalog.menu_items, color: colors.textPrimary },
              { label: 'Approved photos', value: catalog.approved_photos, color: colors.textPrimary },
            ].map((c) => (
              <View key={c.label} style={{ width: '33%', paddingVertical: 8 }}>
                <Text style={{ color: c.color, fontSize: 20, fontWeight: '900' }}>{c.value}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '600' }}>{c.label}</Text>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 }}>
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>Manage restaurants</Text>
            <ChevronRight size={14} color={colors.accent} />
          </View>
        </TouchableOpacity>

       </View>
      </ScrollView>
    </View>
  );
}
