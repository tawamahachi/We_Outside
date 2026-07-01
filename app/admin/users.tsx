import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Modal, FlatList, Platform, Alert,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/ThemeContext';
import { TIERS, type TierKey } from '@/lib/subscription-tiers';
import { serif, sans, SOFT_SHADOW_SM } from '@/lib/design';
import { EmptyState, LoadingState, useAdminTheme } from '@/components/admin/ui';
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
  tier: string | null;
};

const ALL_TIERS: TierKey[] = ['explorer', 'weekly_pass', 'vibe_pass'];

// Warm Golden Hour tier palette: neutral taupe / sage-info / terracotta.
const TIER_COLORS: Record<TierKey, { bg: string; text: string; border: string }> = {
  explorer:    { bg: '#6A625820', text: '#6A6258', border: '#9E8F82' },
  weekly_pass: { bg: '#5A769920', text: '#5A7699', border: '#5A7699' },
  vibe_pass:   { bg: '#C96E3F20', text: '#C96E3F', border: '#C96E3F' },
};

const TIER_LABELS: Record<TierKey, string> = {
  explorer:    'Free Trial',
  weekly_pass: 'Weekly',
  vibe_pass:   'Monthly',
};

function TierBadge({ tier }: { tier: TierKey }) {
  const c = TIER_COLORS[tier];
  return (
    <View style={{ backgroundColor: c.bg, borderColor: c.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ fontFamily: sans, color: c.text, fontWeight: '700', fontSize: 11 }}>{TIER_LABELS[tier]}</Text>
    </View>
  );
}

function StatusBadge({ status }: { status: string }) {
  const isActive = status === 'active';
  return (
    <View style={{ backgroundColor: isActive ? '#3E7C4F20' : '#B4532E20', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ fontFamily: sans, color: isActive ? '#3E7C4F' : '#B4532E', fontWeight: '700', fontSize: 11 }}>{status.toUpperCase()}</Text>
    </View>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Main Component
// ════════════════════════════════════════════════════════════════════════════

export default function AdminUsers() {
  const { colors } = useTheme();
  const admin = useAdminTheme();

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
        .select('id, amount_usd, status, payment_method, created_at, tier')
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
      const end = new Date();
      end.setDate(end.getDate() + 30);

      // SECURITY DEFINER RPC: verifies admin rights, retires the old active
      // subscription and activates the new tier atomically (the old client-side
      // upsert was RLS-blocked and used a non-existent column).
      const { error } = await (supabase as any).rpc('admin_set_user_subscription', {
        p_user_id: selectedUser.user_id,
        p_tier: adjustingTier,
        p_billing_cycle: 'monthly',
        p_period_days: 30,
      });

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
      style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center', ...SOFT_SHADOW_SM }}>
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
        <View style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, alignItems: 'center', ...SOFT_SHADOW_SM }}>
          <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 28, fontWeight: '700' }}>{users.length}</Text>
          <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 }}>Total Users</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, alignItems: 'center', ...SOFT_SHADOW_SM }}>
          <Text style={{ fontFamily: serif, color: admin.green, fontSize: 28, fontWeight: '700' }}>{paidCount}</Text>
          <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 }}>Active Paid</Text>
        </View>
      </View>

      {/* Search */}
      <View style={{ paddingHorizontal: 16, marginBottom: 10 }}>
        <TextInput value={search} onChangeText={setSearch}
          style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 11, fontSize: 14, fontFamily: sans }}
          placeholder="Search by email…" placeholderTextColor={colors.textSemi} />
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
        <LoadingState label="Loading users…" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<User size={36} color={colors.textSemi} />}
          title="No users found"
          message={search ? 'Try a different search.' : 'Users with subscriptions or payment submissions will appear here.'}
        />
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
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '90%', width: '100%', maxWidth: 560, alignSelf: 'center' }}>
            {/* Modal header */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 19, fontWeight: '700' }} numberOfLines={1}>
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
                style={{ backgroundColor: adjustingTier !== selectedUser?.tier ? admin.green : colors.border, borderRadius: 999, padding: 14, alignItems: 'center', marginBottom: 28 }}>
                {saving ? <ActivityIndicator color="#FBFAF5" /> : (
                  <Text style={{ fontFamily: sans, color: adjustingTier !== selectedUser?.tier ? '#FBFAF5' : colors.textSecondary, fontWeight: '800', fontSize: 15 }}>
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
                        {p.tier ? TIER_LABELS[p.tier as TierKey] ?? p.tier : '—'}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                        {p.payment_method ?? '—'} · {new Date(p.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      {p.amount_usd != null && (
                        <Text style={{ color: colors.textPrimary, fontWeight: '800', fontSize: 14 }}>${p.amount_usd.toFixed(2)}</Text>
                      )}
                      <View style={{ backgroundColor: (p.status === 'approved' ? admin.ok : p.status === 'pending' ? admin.warn : admin.danger) + '20', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginTop: 4 }}>
                        <Text style={{ fontFamily: sans, color: p.status === 'approved' ? admin.ok : p.status === 'pending' ? admin.warn : admin.danger, fontSize: 11, fontWeight: '700' }}>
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
