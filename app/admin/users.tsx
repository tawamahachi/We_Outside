import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Modal, FlatList, Platform, Alert,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/ThemeContext';
import { TIERS, type TierKey } from '@/lib/subscription-tiers';
import { X, ChevronRight, User } from 'lucide-react-native';

// ─── Types ───────────────────────────────────────────────────────────────────

type UserRow = {
  user_id: string;
  email: string | null;
  tier: TierKey;
  status: string;
  billing_cycle: string | null;
  current_period_end: string | null;
  plan_count: number;
  payment_count: number;
};

type PaymentRow = {
  id: string;
  amount_usd: number | null;
  status: string;
  payment_method: string | null;
  created_at: string;
  tier_requested: string | null;
};

const ALL_TIERS: TierKey[] = ['explorer', 'vibe_pass', 'spot_partner', 'city_curator'];

const TIER_COLORS: Record<TierKey, { bg: string; text: string; border: string }> = {
  explorer:      { bg: '#64748b20', text: '#94a3b8', border: '#64748b' },
  vibe_pass:     { bg: '#7c3aed20', text: '#a78bfa', border: '#7c3aed' },
  spot_partner:  { bg: '#ea580c20', text: '#fb923c', border: '#ea580c' },
  city_curator:  { bg: '#b4520820', text: '#fbbf24', border: '#b45208' },
};

const TIER_LABELS: Record<TierKey, string> = {
  explorer:     'Explorer',
  vibe_pass:    'Vibe Pass',
  spot_partner: 'Spot Partner',
  city_curator: 'City Curator',
};

function TierBadge({ tier }: { tier: TierKey }) {
  const c = TIER_COLORS[tier];
  return (
    <View style={{ backgroundColor: c.bg, borderColor: c.border, borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: c.text, fontWeight: '700', fontSize: 11 }}>{TIER_LABELS[tier]}</Text>
    </View>
  );
}

function StatusBadge({ status }: { status: string }) {
  const isActive = status === 'active';
  return (
    <View style={{ backgroundColor: isActive ? '#22c55e20' : '#ef444420', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: isActive ? '#22c55e' : '#ef4444', fontWeight: '700', fontSize: 11 }}>{status.toUpperCase()}</Text>
    </View>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Main Component
// ════════════════════════════════════════════════════════════════════════════

export default function AdminUsers() {
  const { colors } = useTheme();

  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [filterTier, setFilterTier] = useState<TierKey | 'all'>('all');
  const [search, setSearch] = useState('');

  // Detail modal
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [adjustingTier, setAdjustingTier] = useState<TierKey | null>(null);
  const [saving, setSaving] = useState(false);

  // ─── Fetch ─────────────────────────────────────────────────────────────────

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch subscription rows
      const { data: subs, error: subErr } = await (supabase as any)
        .from('user_subscriptions')
        .select('user_id, tier, status, billing_cycle, current_period_end')
        .order('current_period_end', { ascending: false, nullsFirst: false });

      if (subErr) throw subErr;

      // Fetch payment submissions (for emails + counts)
      const { data: pays } = await (supabase as any)
        .from('payment_submissions')
        .select('user_id, user_email, status');

      // Fetch AI usage for current month
      const monthKey = new Date().toISOString().slice(0, 7); // "YYYY-MM"
      const { data: usage } = await (supabase as any)
        .from('ai_plan_usage')
        .select('user_id, plan_count')
        .eq('month_key', monthKey);

      // Build index maps
      const emailMap: Record<string, string> = {};
      const payCountMap: Record<string, number> = {};
      for (const p of pays ?? []) {
        if (p.user_email && !emailMap[p.user_id]) emailMap[p.user_id] = p.user_email;
        payCountMap[p.user_id] = (payCountMap[p.user_id] ?? 0) + 1;
      }
      const usageMap: Record<string, number> = {};
      for (const u of usage ?? []) usageMap[u.user_id] = u.plan_count;

      // Merge into UserRow list
      const seen = new Set<string>();
      const merged: UserRow[] = [];
      for (const s of (subs ?? []) as any[]) {
        if (seen.has(s.user_id)) continue;
        seen.add(s.user_id);
        merged.push({
          user_id: s.user_id,
          email: emailMap[s.user_id] ?? null,
          tier: (s.tier ?? 'explorer') as TierKey,
          status: s.status ?? 'inactive',
          billing_cycle: s.billing_cycle ?? null,
          current_period_end: s.current_period_end ?? null,
          plan_count: usageMap[s.user_id] ?? 0,
          payment_count: payCountMap[s.user_id] ?? 0,
        });
      }

      // Append users who only have payments (no sub row yet)
      for (const p of pays ?? []) {
        if (seen.has(p.user_id)) continue;
        seen.add(p.user_id);
        if (p.user_email) {
          merged.push({
            user_id: p.user_id,
            email: p.user_email,
            tier: 'explorer',
            status: 'inactive',
            billing_cycle: null,
            current_period_end: null,
            plan_count: usageMap[p.user_id] ?? 0,
            payment_count: payCountMap[p.user_id] ?? 0,
          });
        }
      }

      setUsers(merged);
    } catch (e: any) {
      if (Platform.OS === 'web') window.alert('Error: ' + e.message);
      else Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  // ─── Open user detail ──────────────────────────────────────────────────────

  async function openUser(user: UserRow) {
    setSelectedUser(user);
    setAdjustingTier(user.tier);
    setPayments([]);
    setLoadingPayments(true);
    try {
      const { data } = await (supabase as any)
        .from('payment_submissions')
        .select('id, amount_usd, status, payment_method, created_at, tier_requested')
        .eq('user_id', user.user_id)
        .order('created_at', { ascending: false });
      setPayments(data ?? []);
    } finally {
      setLoadingPayments(false);
    }
  }

  // ─── Adjust tier ──────────────────────────────────────────────────────────

  async function saveTierAdjustment() {
    if (!selectedUser || !adjustingTier) return;
    setSaving(true);
    try {
      const now = new Date();
      const end = new Date(now);
      end.setDate(end.getDate() + 30);

      const { error } = await (supabase as any).from('user_subscriptions').upsert({
        user_id: selectedUser.user_id,
        tier: adjustingTier,
        status: 'active',
        billing_cycle: 'monthly',
        started_at: now.toISOString(),
        current_period_end: end.toISOString(),
      } as any, { onConflict: 'user_id' });

      if (error) throw error;

      // Update local state
      setUsers(prev => prev.map(u => u.user_id === selectedUser.user_id ? { ...u, tier: adjustingTier!, status: 'active', current_period_end: end.toISOString() } : u));
      setSelectedUser(u => u ? { ...u, tier: adjustingTier!, status: 'active', current_period_end: end.toISOString() } : u);
    } catch (e: any) {
      if (Platform.OS === 'web') window.alert('Error: ' + e.message);
      else Alert.alert('Error', e.message);
    } finally {
      setSaving(false);
    }
  }

  // ─── Filter / search ───────────────────────────────────────────────────────

  const filtered = users.filter(u => {
    if (filterTier !== 'all' && u.tier !== filterTier) return false;
    if (search) {
      const q = search.toLowerCase();
      const email = (u.email ?? u.user_id).toLowerCase();
      if (!email.includes(q)) return false;
    }
    return true;
  });

  const paidCount = users.filter(u => u.tier !== 'explorer' && u.status === 'active').length;

  // ─── Render ───────────────────────────────────────────────────────────────

  const renderUser = ({ item: u }: { item: UserRow }) => (
    <TouchableOpacity onPress={() => openUser(u)}
      style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
      {/* Avatar */}
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: TIER_COLORS[u.tier].bg, borderWidth: 1, borderColor: TIER_COLORS[u.tier].border, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Text style={{ color: TIER_COLORS[u.tier].text, fontWeight: '800', fontSize: 16 }}>
          {(u.email ?? u.user_id)[0].toUpperCase()}
        </Text>
      </View>
      {/* Info */}
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
          {u.email ?? u.user_id.slice(0, 18) + '…'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
          <TierBadge tier={u.tier} />
          <StatusBadge status={u.status} />
          {u.plan_count > 0 && (
            <View style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '600' }}>🤖 {u.plan_count} plans</Text>
            </View>
          )}
        </View>
        {u.current_period_end && (
          <Text style={{ color: colors.textSemi, fontSize: 11, marginTop: 4 }}>
            Expires {new Date(u.current_period_end).toLocaleDateString()}
          </Text>
        )}
      </View>
      <ChevronRight size={16} color={colors.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
     <View style={{ flex: 1, width: '100%', maxWidth: 820, alignSelf: 'center' }}>

      {/* Stats header */}
      <View style={{ flexDirection: 'row', padding: 16, gap: 10 }}>
        <View style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, alignItems: 'center' }}>
          <Text style={{ color: colors.textPrimary, fontSize: 28, fontWeight: '900' }}>{users.length}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 }}>Total Users</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, alignItems: 'center' }}>
          <Text style={{ color: colors.accent, fontSize: 28, fontWeight: '900' }}>{paidCount}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 }}>Active Paid</Text>
        </View>
      </View>

      {/* Search */}
      <View style={{ paddingHorizontal: 16, marginBottom: 10 }}>
        <TextInput value={search} onChangeText={setSearch}
          style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14 }}
          placeholder="Search by email…" placeholderTextColor={colors.textSecondary} />
      </View>

      {/* Tier filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, marginBottom: 12 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
        {(['all', ...ALL_TIERS] as const).map(t => {
          const active = filterTier === t;
          const col = t === 'all' ? colors.textPrimary : TIER_COLORS[t].border;
          return (
            <TouchableOpacity key={t} onPress={() => setFilterTier(t as any)}
              style={{ backgroundColor: active ? col : colors.surface, borderColor: col, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
              <Text style={{ color: active ? (t === 'all' ? colors.background : '#fff') : col, fontWeight: '700', fontSize: 13 }}>
                {t === 'all' ? 'All' : TIER_LABELS[t]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* List */}
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={{ color: colors.textSecondary, marginTop: 12, fontWeight: '600' }}>Loading users…</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <User size={36} color={colors.textSecondary} style={{ marginBottom: 12 }} />
          <Text style={{ color: colors.textSecondary, fontWeight: '700', fontSize: 16 }}>No users found</Text>
          <Text style={{ color: colors.textSemi, fontSize: 13, marginTop: 6, textAlign: 'center' }}>
            {search ? 'Try a different search.' : 'Users with subscriptions or payment submissions will appear here.'}
          </Text>
        </View>
      ) : (
        <FlatList data={filtered} keyExtractor={u => u.user_id}
          renderItem={renderUser}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false} />
      )}
     </View>

      {/* ── User detail modal ──────────────────────────────────────────────── */}
      <Modal visible={!!selectedUser} animationType="slide" transparent onRequestClose={() => setSelectedUser(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%' }}>
            {/* Modal header */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '800' }} numberOfLines={1}>
                  {selectedUser?.email ?? selectedUser?.user_id ?? ''}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                  {selectedUser && <TierBadge tier={selectedUser.tier} />}
                  {selectedUser && <StatusBadge status={selectedUser.status} />}
                </View>
              </View>
              <TouchableOpacity onPress={() => setSelectedUser(null)} style={{ padding: 6 }}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>

              {/* Subscription info */}
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 10 }}>SUBSCRIPTION</Text>
              <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 16, marginBottom: 24 }}>
                {[
                  ['Billing Cycle', selectedUser?.billing_cycle ?? '—'],
                  ['Renews / Expires', selectedUser?.current_period_end ? new Date(selectedUser.current_period_end).toLocaleDateString() : '—'],
                  ['AI Plans (this month)', String(selectedUser?.plan_count ?? 0)],
                  ['Payments submitted', String(selectedUser?.payment_count ?? 0)],
                ].map(([k, v]) => (
                  <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ color: colors.textSecondary, fontSize: 14 }}>{k}</Text>
                    <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14 }}>{v}</Text>
                  </View>
                ))}
              </View>

              {/* Manual tier adjustment */}
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 10 }}>MANUAL TIER ADJUSTMENT</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {ALL_TIERS.map(t => {
                  const selected = adjustingTier === t;
                  const c = TIER_COLORS[t];
                  return (
                    <TouchableOpacity key={t} onPress={() => setAdjustingTier(t)}
                      style={{ backgroundColor: selected ? c.border : colors.surface, borderColor: c.border, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 }}>
                      <Text style={{ color: selected ? '#fff' : c.text, fontWeight: '700', fontSize: 13 }}>{TIER_LABELS[t]}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={{ color: colors.textSemi, fontSize: 12, marginBottom: 16 }}>
                Sets tier to active with a 30-day period starting now. Use for manual overrides and support adjustments.
              </Text>
              <TouchableOpacity onPress={saveTierAdjustment} disabled={saving || adjustingTier === selectedUser?.tier}
                style={{ backgroundColor: adjustingTier !== selectedUser?.tier ? colors.textPrimary : colors.border, borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 28 }}>
                {saving ? <ActivityIndicator color={colors.background} /> : (
                  <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>
                    {adjustingTier === selectedUser?.tier ? 'No Change' : `Set to ${TIER_LABELS[adjustingTier ?? 'explorer']}`}
                  </Text>
                )}
              </TouchableOpacity>

              {/* Payment history */}
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 10 }}>PAYMENT HISTORY</Text>
              {loadingPayments ? (
                <ActivityIndicator color={colors.accent} style={{ marginVertical: 16 }} />
              ) : payments.length === 0 ? (
                <Text style={{ color: colors.textSemi, fontSize: 14, paddingVertical: 12 }}>No payment submissions yet.</Text>
              ) : (
                payments.map(p => (
                  <View key={p.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14 }}>
                        {p.tier_requested ? TIER_LABELS[p.tier_requested as TierKey] ?? p.tier_requested : '—'}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                        {p.payment_method ?? '—'} · {new Date(p.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      {p.amount_usd != null && (
                        <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 14 }}>${p.amount_usd.toFixed(2)}</Text>
                      )}
                      <View style={{ backgroundColor: p.status === 'approved' ? '#22c55e20' : p.status === 'pending' ? '#f59e0b20' : '#ef444420', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, marginTop: 4 }}>
                        <Text style={{ color: p.status === 'approved' ? '#22c55e' : p.status === 'pending' ? '#f59e0b' : '#ef4444', fontSize: 11, fontWeight: '700' }}>
                          {p.status.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))
              )}

            </ScrollView>
          </View>
        </View>
      </Modal>

    </View>
  );
}
