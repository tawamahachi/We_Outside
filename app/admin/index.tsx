import { useState, useCallback, type ReactNode } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { sans, mono } from '@/lib/design';
import {
  getAdminDashboardMetrics,
  type DashboardMetrics, type RevenueMetrics, type SignupDailyPoint,
} from '@/lib/admin-analytics';
import {
  AdminCard, AdminColumn, AreaChart, BarMeter, Btn, DonutChart, ErrorState,
  LoadingState, PageHeader, Reveal, SectionHeading, Sparkbars, StatCard, Badge,
  useAdminTheme,
} from '@/components/admin/ui';
import { PressableScale } from '@/components/ui';
import { useAdminRole } from '@/lib/admin';
import {
  RefreshCw, CreditCard, DollarSign, Users, TrendingUp,
  Activity, Building2, ChevronRight, Image as ImageIcon,
  Sparkles, CalendarClock, Trophy, Filter,
  Archive, ChevronDown, ChevronUp,
} from 'lucide-react-native';

const TIER_LABEL: Record<string, string> = {
  explorer: 'Free Trial',
  weekly_pass: 'Weekly',
  vibe_pass: 'Monthly',
  spot_partner: 'Spot Partner',
  city_curator: 'City Curator',
};

const METHOD_LABEL: Record<string, string> = {
  ecocash: 'EcoCash',
  paynow: 'Paynow',
  innbucks: 'InnBucks',
  onemoney: 'OneMoney',
  card: 'Visa / Mastercard',
};

function money(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (v >= 1000) return `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
  return `$${v.toFixed(v % 1 === 0 ? 0 : 2)}`;
}

/** "+38% MoM" / "−12% MoM" from this month vs last month; null when last month was 0. */
function momDelta(current: number, previous: number | undefined): { text: string; positive: boolean } | null {
  if (previous === undefined || previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return { text: `${pct >= 0 ? '+' : '−'}${Math.abs(pct)}% MoM`, positive: pct >= 0 };
}

/** A titled 14-day sparkbar card — shared by the growth/AI-activity series. */
function DailyBars({ title, icon, points, colors }: {
  title: string;
  icon: ReactNode;
  points: SignupDailyPoint[];
  colors: ReturnType<typeof useAdminTheme>['colors'];
}) {
  const total = points.reduce((s, d) => s + d.count, 0);
  return (
    <>
      <SectionHeading
        icon={icon}
        right={<Text style={{ fontFamily: mono, color: colors.textSecondary, fontSize: 12, fontWeight: '700' }}>{total} in 14 days</Text>}
      >
        {title}
      </SectionHeading>
      <AdminCard>
        <Sparkbars data={points.map((d) => d.count)} height={84} showValues emptyLabel={`No ${title.toLowerCase()} in the last 14 days.`} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
          <Text style={{ fontFamily: mono, color: colors.textSemi, fontSize: 10 }}>{points[0]?.day.slice(5)}</Text>
          <Text style={{ fontFamily: mono, color: colors.textSemi, fontSize: 10 }}>{points[points.length - 1]?.day.slice(5)}</Text>
        </View>
      </AdminCard>
    </>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Dashboard
// ════════════════════════════════════════════════════════════════════════════

export default function AdminDashboard() {
  const admin = useAdminTheme();
  const { colors } = admin;
  const router = useRouter();
  const fullAdmin = useAdminRole() === 'admin';

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [legacyOpen, setLegacyOpen] = useState(false);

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

  if (loading) return <LoadingState label="Loading dashboard…" />;
  if (error || !metrics) {
    return <ErrorState message={error ?? 'No dashboard metrics returned.'} onRetry={() => fetchMetrics()} />;
  }

  const { subscribers, engagement, pending, catalog } = metrics;

  // Editors get a payload with the money stripped out (migration 20260805020000).
  // Everything derived from `revenue` below feeds admin-only UI; the zeros just
  // keep the derivations total instead of scattering `?.` through them.
  const revenue: RevenueMetrics = metrics.revenue ?? {
    approved_total: 0,
    approved_mtd: 0,
    approved_30d: 0,
    pending_value: 0,
  };

  // ─── Derived ───────────────────────────────────────────────────────────────

  // Prefer the true auth.users count (v2); fall back to the legacy union count.
  const usersTotal = subscribers.users_total ?? subscribers.total_users;
  const conversion = usersTotal > 0
    ? Math.round((subscribers.active_paid / usersTotal) * 100)
    : 0;
  const delta = momDelta(revenue.approved_mtd, revenue.approved_prev_month);
  const everPaid = subscribers.ever_paid;
  const arppu = everPaid && everPaid > 0 ? revenue.approved_total / everPaid : null;

  const revenueDays = metrics.revenue_daily ?? [];
  const revenue30dTotal = revenueDays.reduce((s, d) => s + d.amount, 0);
  const peakDay = revenueDays.reduce((m, d) => Math.max(m, d.amount), 0);

  const signups = subscribers.signups_daily ?? [];
  const signups14d = signups.reduce((s, d) => s + d.count, 0);

  const aiGen = metrics.ai_generations_daily ?? [];
  const aiGen14d = aiGen.reduce((s, d) => s + d.count, 0);
  const activeUsers = metrics.active_users_daily ?? [];
  const activeUsers14d = activeUsers.reduce((s, d) => s + d.count, 0);
  const savedPlansDaily = metrics.saved_plans_daily ?? [];

  const tierEntries = Object.entries(subscribers.by_tier ?? {})
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  const tierTotal = tierEntries.reduce((s, [, c]) => s + Number(c), 0);
  const tierColor: Record<string, string> = {
    explorer: colors.textSemi,
    weekly_pass: admin.info,
    vibe_pass: admin.gold,
    spot_partner: admin.green,
    city_curator: admin.warn,
  };

  const methodEntries = Object.entries(revenue.by_method ?? {})
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  const maxMethod = methodEntries.reduce((m, [, v]) => Math.max(m, Number(v)), 0);

  const topVenues = metrics.top_venues ?? [];
  const maxVenueSignal = topVenues.reduce((m, v) => Math.max(m, v.saves + v.reviews), 0);

  const expiring = subscribers.expiring_list ?? [];

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <AdminColumn>

          <Reveal>
            <PageHeader
              title="Dashboard"
              subtitle={`Updated ${new Date(metrics.generated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
              right={
                <PressableScale
                  onPress={() => fetchMetrics(true)}
                  style={{
                    backgroundColor: colors.surfaceRaised,
                    borderColor: colors.borderStrong,
                    borderWidth: 1,
                    borderRadius: 999,
                    padding: 11,
                  }}
                >
                  <RefreshCw size={17} color={colors.textSecondary} />
                </PressableScale>
              }
            />
          </Reveal>

          {/* ── Hero KPIs ── */}
          {/* The app is free (paid model archived 2026-07-07), so the headline
              numbers are usage and catalog health. Revenue/subscriber metrics
              still exist under "Legacy (dormant)" at the bottom. */}
          <Reveal index={1}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <StatCard
                label="Active users (14 days)"
                value={String(activeUsers14d)}
                color={admin.info}
                spark={activeUsers.map((d) => d.count)}
                hint={`${usersTotal} registered · ${signups14d} new in 14 days`}
              />
              <StatCard
                label="AI plans (this month)"
                value={String(engagement.ai_plans_mtd)}
                color={admin.green}
                spark={aiGen.map((d) => d.count)}
                hint={`${aiGen14d} generations in 14 days`}
              />
              <StatCard
                label="Plans saved (7 days)"
                value={String(engagement.saved_plans_7d)}
                color={admin.gold}
                hint={`${engagement.saved_plans_total} all-time · ${engagement.completed_plans} completed`}
              />
              <StatCard
                label="Venues live"
                value={String(catalog.venues - catalog.venues_hidden)}
                color={catalog.venues_no_menu > 0 ? admin.warn : admin.ok}
                hint={`${catalog.venues} total · ${catalog.venues_no_menu} without a menu`}
              />
            </View>
          </Reveal>

          {/* ── Needs attention ── */}
          <Reveal index={2}>
            <SectionHeading icon={<Activity size={15} color={admin.warn} />}>Needs attention</SectionHeading>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {fullAdmin && (
              <AdminCard
                onPress={() => router.push('/admin/payments' as any)}
                stripe={pending.payments > 0 ? admin.warn : undefined}
                style={{ flex: 1, minWidth: '30%' }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <CreditCard size={17} color={pending.payments > 0 ? admin.warn : colors.textSecondary} />
                  <ChevronRight size={15} color={colors.textSemi} />
                </View>
                <Text style={{ fontFamily: mono, color: pending.payments > 0 ? admin.warn : colors.textPrimary, fontSize: 24, fontWeight: '700', marginTop: 8 }}>
                  {pending.payments}
                </Text>
                <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>Payments to review</Text>
                {revenue.pending_value > 0 && (
                  <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 10, marginTop: 2 }}>{money(revenue.pending_value)} pending value</Text>
                )}
              </AdminCard>
              )}

              <AdminCard
                onPress={() => router.push('/admin/photos' as any)}
                stripe={pending.photos > 0 ? admin.warn : undefined}
                style={{ flex: 1, minWidth: '30%' }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <ImageIcon size={17} color={pending.photos > 0 ? admin.warn : colors.textSecondary} />
                  <ChevronRight size={15} color={colors.textSemi} />
                </View>
                <Text style={{ fontFamily: mono, color: pending.photos > 0 ? admin.warn : colors.textPrimary, fontSize: 24, fontWeight: '700', marginTop: 8 }}>
                  {pending.photos}
                </Text>
                <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>Photos to moderate</Text>
              </AdminCard>

              {fullAdmin && subscribers.expiring_7d !== undefined && (
                <AdminCard
                  onPress={() => router.push('/admin/users' as any)}
                  stripe={subscribers.expiring_7d > 0 ? admin.danger : undefined}
                  style={{ flex: 1, minWidth: '30%' }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <CalendarClock size={17} color={subscribers.expiring_7d > 0 ? admin.danger : colors.textSecondary} />
                    <ChevronRight size={15} color={colors.textSemi} />
                  </View>
                  <Text style={{ fontFamily: mono, color: subscribers.expiring_7d > 0 ? admin.danger : colors.textPrimary, fontSize: 24, fontWeight: '700', marginTop: 8 }}>
                    {subscribers.expiring_7d}
                  </Text>
                  <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>Subs expiring in 7 days</Text>
                </AdminCard>
              )}
            </View>

            {/* Renewal risk list — payer emails, so admins only */}
            {fullAdmin && expiring.length > 0 && (
              <AdminCard style={{ marginTop: 10, gap: 10 }}>
                {expiring.map((e, i) => (
                  <View key={`${e.email ?? 'user'}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: sans, color: colors.textPrimary, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                        {e.email ?? 'Unknown user'}
                      </Text>
                      <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 11, marginTop: 1 }}>
                        ends {e.ends_on}
                      </Text>
                    </View>
                    <Badge label={TIER_LABEL[e.tier] ?? e.tier} tone="warn" />
                  </View>
                ))}
              </AdminCard>
            )}
          </Reveal>

          {/* ── Growth ── */}
          {signups.length > 0 && (
            <Reveal index={4}>
              <SectionHeading
                icon={<Users size={15} color={admin.green} />}
                right={<Text style={{ fontFamily: mono, color: colors.textSecondary, fontSize: 12, fontWeight: '700' }}>{signups14d} in 14 days</Text>}
              >
                New signups
              </SectionHeading>
              <AdminCard>
                <Sparkbars data={signups.map((d) => d.count)} height={84} showValues emptyLabel="No signups in the last 14 days." />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={{ fontFamily: mono, color: colors.textSemi, fontSize: 10 }}>{signups[0]?.day.slice(5)}</Text>
                  <Text style={{ fontFamily: mono, color: colors.textSemi, fontSize: 10 }}>{signups[signups.length - 1]?.day.slice(5)}</Text>
                </View>
              </AdminCard>
            </Reveal>
          )}

          {/* ── AI activity ── */}
          {aiGen.length > 0 && (
            <Reveal index={4}>
              <DailyBars title="AI generations" icon={<Sparkles size={15} color={admin.green} />} points={aiGen} colors={colors} />
            </Reveal>
          )}
          {activeUsers.length > 0 && (
            <Reveal index={4}>
              <DailyBars title="Active users" icon={<Activity size={15} color={admin.info} />} points={activeUsers} colors={colors} />
            </Reveal>
          )}
          {savedPlansDaily.length > 0 && (
            <Reveal index={4}>
              <DailyBars title="Saved itineraries" icon={<Users size={15} color={admin.gold} />} points={savedPlansDaily} colors={colors} />
            </Reveal>
          )}

          {/* ── Top venues ── */}
          {topVenues.length > 0 && (
            <Reveal index={6}>
              <SectionHeading icon={<Trophy size={15} color={admin.warn} />}>Top venues by engagement</SectionHeading>
              <AdminCard style={{ gap: 12 }}>
                {topVenues.map((v) => (
                  <BarMeter
                    key={v.name}
                    label={v.name}
                    value={v.saves + v.reviews}
                    max={maxVenueSignal}
                    display={`${v.saves} saves · ${v.reviews} reviews${v.avg_rating != null ? ` · ★${v.avg_rating}` : ''}`}
                    color={admin.warn}
                  />
                ))}
              </AdminCard>
            </Reveal>
          )}

          {/* ── Engagement ── */}
          <Reveal index={6}>
            <SectionHeading icon={<Sparkles size={15} color={admin.green} />}>Engagement</SectionHeading>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <StatCard label="AI plans (this month)" value={String(engagement.ai_plans_mtd)} color={admin.green} />
              <StatCard label="Plans saved (7 days)" value={String(engagement.saved_plans_7d)} hint={`${engagement.saved_plans_total} all-time`} />
              <StatCard label="Completed outings" value={String(engagement.completed_plans)} color={admin.ok} />
              <StatCard
                label="Reviews"
                value={String(engagement.reviews_total ?? engagement.saved_plans_total)}
                hint={engagement.avg_rating != null ? `★ ${engagement.avg_rating} average` : undefined}
              />
            </View>
          </Reveal>

          {/* ── Catalog health ── */}
          <Reveal index={6}>
            <SectionHeading icon={<Building2 size={15} color={admin.green} />}>Catalog health</SectionHeading>
            <AdminCard onPress={() => router.push('/admin/restaurants' as any)}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {[
                  { label: 'Venues', value: catalog.venues, color: colors.textPrimary },
                  { label: 'Hidden', value: catalog.venues_hidden, color: catalog.venues_hidden > 0 ? admin.warn : colors.textPrimary },
                  { label: 'No menu', value: catalog.venues_no_menu, color: catalog.venues_no_menu > 0 ? admin.danger : admin.ok },
                  { label: 'No coords', value: catalog.venues_no_coords, color: catalog.venues_no_coords > 0 ? admin.warn : admin.ok },
                  { label: 'Branches', value: catalog.branches, color: colors.textPrimary },
                  { label: 'Menu items', value: catalog.menu_items, color: colors.textPrimary },
                  { label: 'Approved photos', value: catalog.approved_photos, color: colors.textPrimary },
                ].map((c) => (
                  <View key={c.label} style={{ width: '33%', paddingVertical: 8 }}>
                    <Text style={{ fontFamily: mono, color: c.color, fontSize: 20, fontWeight: '700' }}>{c.value}</Text>
                    <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 11, fontWeight: '600' }}>{c.label}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 }}>
                <Text style={{ fontFamily: sans, color: admin.green, fontSize: 12, fontWeight: '700' }}>Manage restaurants</Text>
                <ChevronRight size={14} color={admin.green} />
              </View>
            </AdminCard>
          </Reveal>

          {/* ── Legacy (dormant) ────────────────────────────────────────────
              Subscriptions were archived on 2026-07-07 (legacy/paid-subscriptions).
              The tables are still deployed, so the historical numbers stay
              reachable — just not competing with live usage for the fold. */}
          {/* Revenue, subscribers and payer history — admins only. The server
              strips these keys for editors too (migration 20260805020000). */}
          {fullAdmin && (
          <Reveal index={6}>
            <SectionHeading
              icon={<Archive size={15} color={colors.textSemi} />}
              right={
                <Btn
                  label={legacyOpen ? 'Hide' : 'Show'}
                  kind="ghost"
                  small
                  onPress={() => setLegacyOpen((v) => !v)}
                  icon={legacyOpen
                    ? <ChevronUp size={14} color={colors.textPrimary} />
                    : <ChevronDown size={14} color={colors.textPrimary} />}
                />
              }
            >
              Legacy (dormant)
            </SectionHeading>

            {!legacyOpen ? (
              <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12, lineHeight: 18 }}>
                Revenue, subscribers and payment history from the paid model. The app has
                been free since 7 July 2026 — these numbers no longer move.
              </Text>
            ) : (
              <>
                {/* Revenue trend */}
                <SectionHeading
                  icon={<TrendingUp size={15} color={admin.gold} />}
                  right={<Text style={{ fontFamily: mono, color: colors.textSecondary, fontSize: 12, fontWeight: '700' }}>{money(revenue30dTotal)} / 30d</Text>}
                >
                  Revenue · last {revenueDays.length || 30} days
                </SectionHeading>
                <AdminCard>
                  <AreaChart
                    data={revenueDays.map((d) => d.amount)}
                    color={admin.gold}
                    emptyLabel="No approved revenue yet."
                  />
                  {revenueDays.length > 0 && peakDay > 0 && (
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                      <Text style={{ fontFamily: mono, color: colors.textSemi, fontSize: 10 }}>{revenueDays[0]?.day.slice(5)}</Text>
                      <Text style={{ fontFamily: mono, color: colors.textSecondary, fontSize: 10, fontWeight: '700' }}>peak {money(peakDay)}/day</Text>
                      <Text style={{ fontFamily: mono, color: colors.textSemi, fontSize: 10 }}>{revenueDays[revenueDays.length - 1]?.day.slice(5)}</Text>
                    </View>
                  )}
                </AdminCard>

                {/* Headline paid KPIs */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
                  <StatCard
                    label="Revenue (this month)"
                    value={money(revenue.approved_mtd)}
                    color={admin.gold}
                    delta={delta?.text}
                    deltaPositive={delta?.positive}
                    hint={`${money(revenue.approved_total)} all-time · ${money(revenue.pending_value)} pending`}
                  />
                  <StatCard
                    label="Active paid subs"
                    value={String(subscribers.active_paid)}
                    color={admin.green}
                    hint={`${usersTotal} registered users`}
                  />
                  <StatCard
                    label="New subs (this month)"
                    value={String(subscribers.new_mtd)}
                    hint={subscribers.cancelled_mtd > 0 ? `${subscribers.cancelled_mtd} cancelled` : 'no cancellations'}
                  />
                  <StatCard
                    label="Paid conversion"
                    value={`${conversion}%`}
                    color={conversion >= 10 ? admin.ok : admin.warn}
                    hint={arppu != null ? `ARPPU ${money(arppu)}` : 'active paid / registered users'}
                  />
                </View>

                {/* Conversion funnel */}
                {everPaid !== undefined && (
                  <>
                    <SectionHeading icon={<Filter size={15} color={admin.info} />}>Conversion funnel</SectionHeading>
                    <AdminCard style={{ gap: 12 }}>
                      <BarMeter label="Registered users" value={usersTotal} max={usersTotal} color={admin.info} />
                      <BarMeter
                        label="Ever paid"
                        value={everPaid}
                        max={usersTotal}
                        display={`${everPaid}${usersTotal > 0 ? ` · ${Math.round((everPaid / usersTotal) * 100)}%` : ''}`}
                        color={admin.gold}
                      />
                      <BarMeter
                        label="Currently paying"
                        value={subscribers.active_paid}
                        max={usersTotal}
                        display={`${subscribers.active_paid}${usersTotal > 0 ? ` · ${conversion}%` : ''}`}
                        color={admin.green}
                      />
                    </AdminCard>
                  </>
                )}

                {/* Subscribers by tier */}
                <SectionHeading icon={<Users size={15} color={admin.green} />}>Subscribers by tier</SectionHeading>
                <AdminCard>
                  {tierEntries.length === 0 ? (
                    <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 13, textAlign: 'center', paddingVertical: 12 }}>
                      No active subscriptions yet.
                    </Text>
                  ) : (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20 }}>
                      <DonutChart
                        segments={tierEntries.map(([tier, count]) => ({
                          value: Number(count),
                          color: tierColor[tier] ?? colors.textSecondary,
                          label: TIER_LABEL[tier] ?? tier,
                        }))}
                        centerValue={String(tierTotal)}
                        centerLabel="SUBS"
                      />
                      <View style={{ flex: 1, minWidth: 220, gap: 12 }}>
                        {tierEntries.map(([tier, count]) => (
                          <BarMeter
                            key={tier}
                            label={TIER_LABEL[tier] ?? tier}
                            value={Number(count)}
                            max={tierTotal}
                            color={tierColor[tier] ?? colors.textSecondary}
                          />
                        ))}
                      </View>
                    </View>
                  )}
                </AdminCard>

                {/* Revenue by payment method */}
                {methodEntries.length > 0 && (
                  <>
                    <SectionHeading icon={<DollarSign size={15} color={admin.gold} />}>Revenue by payment method</SectionHeading>
                    <AdminCard style={{ gap: 12 }}>
                      {methodEntries.map(([method, amount]) => (
                        <BarMeter
                          key={method}
                          label={METHOD_LABEL[method] ?? method}
                          value={Number(amount)}
                          max={maxMethod}
                          display={money(Number(amount))}
                          color={admin.gold}
                        />
                      ))}
                    </AdminCard>
                  </>
                )}

                {/* Recent payments */}
                {(metrics.recent_payments ?? []).length > 0 && (
                  <>
                    <SectionHeading icon={<CreditCard size={15} color={colors.textSecondary} />}>Recent payments</SectionHeading>
                    <AdminCard style={{ gap: 12 }}>
                      {(metrics.recent_payments ?? []).map((p) => (
                        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: sans, color: colors.textPrimary, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                              {p.user_email ?? 'Unknown user'}
                            </Text>
                            <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 11, marginTop: 1 }}>
                              {TIER_LABEL[p.tier ?? ''] ?? p.tier ?? '—'} · {new Date(p.created_at).toLocaleDateString()}
                            </Text>
                          </View>
                          <Text style={{ fontFamily: mono, color: admin.gold, fontSize: 14, fontWeight: '700' }}>
                            {money(p.amount_usd)}
                          </Text>
                          <Badge
                            label={p.status}
                            tone={p.status === 'approved' ? 'ok' : p.status === 'pending' ? 'warn' : 'danger'}
                          />
                        </View>
                      ))}
                      <Btn label="Review payments" kind="ghost" small onPress={() => router.push('/admin/payments' as any)} />
                    </AdminCard>
                  </>
                )}
              </>
            )}
          </Reveal>
          )}

        </AdminColumn>
      </ScrollView>
    </View>
  );
}
