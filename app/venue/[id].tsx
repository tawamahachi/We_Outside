import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, TicketPercent, Trash2 } from 'lucide-react-native';
import { serif, sans, RADIUS } from '@/lib/design';
import {
  AdminCard, AdminColumn, BackBtn, Badge, Btn, Chip, EmptyState, Field,
  LoadingState, PageHeader, SectionHeading, useAdminTheme,
} from '@/components/admin/ui';
import { MenuEditor } from '@/components/MenuEditor';
import {
  PROMO_DAY_LABELS, createPromo, deletePromo, describePromoWindow,
  listMyVenues, listVenuePromos, type VenuePromo,
} from '@/lib/promos';

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

/** yyyy-mm-dd for today and today+`days`, the format the date columns want. */
function isoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const EMPTY_FORM = {
  title: '',
  details: '',
  startsAt: isoDate(),
  endsAt: isoDate(30),
  startTime: '',
  endTime: '',
};

/**
 * A venue owner's one screen: post promos, edit the menu.
 *
 * Everything here is also gated server-side (owns_venue in RLS), so the local
 * ownership check is only about showing a useful message instead of a wall of
 * failed writes.
 */
export default function VenueOwnerScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const restaurantId = Array.isArray(id) ? id[0] : id;
  const { colors } = useAdminTheme();

  const [venueName, setVenueName] = useState<string | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [promos, setPromos] = useState<VenuePromo[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [days, setDays] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    try {
      const [mine, rows] = await Promise.all([listMyVenues(), listVenuePromos(restaurantId)]);
      const match = mine.find((v) => v.restaurantId === restaurantId && v.status === 'approved');
      setVenueName(match?.name ?? null);
      setAllowed(Boolean(match));
      setPromos(rows);
    } catch (err: any) {
      showAlert('Error', err.message ?? 'Failed to load this venue.');
      setAllowed(false);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => { load(); }, [load]);

  function toggleDay(day: number) {
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()));
  }

  async function submitPromo() {
    if (!restaurantId) return;
    if (form.title.trim().length < 3) {
      showAlert('Add a title', 'Give the promo a short name, e.g. "Two-for-one cocktails".');
      return;
    }
    setSaving(true);
    try {
      await createPromo({
        restaurantId,
        title: form.title,
        details: form.details,
        startsAt: form.startsAt,
        endsAt: form.endsAt,
        daysOfWeek: days.length ? days : null,
        startTime: form.startTime.trim() || null,
        endTime: form.endTime.trim() || null,
      });
      setForm(EMPTY_FORM);
      setDays([]);
      setFormOpen(false);
      await load();
    } catch (err: any) {
      showAlert('Could not save promo', err.message ?? 'Check the dates and try again.');
    } finally {
      setSaving(false);
    }
  }

  async function removePromo(promoId: string) {
    const confirmMsg = 'Delete this promo?';
    const run = async () => {
      try {
        await deletePromo(promoId);
        await load();
      } catch (err: any) {
        showAlert('Error', err.message ?? 'Failed to delete promo.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(confirmMsg)) run();
    } else {
      Alert.alert('Delete', confirmMsg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: run },
      ]);
    }
  }

  if (loading) return <LoadingState label="Loading your venue…" />;

  if (!allowed) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, padding: 16 }}>
        <AdminColumn>
          <AdminCard>
            <EmptyState
              title="Not your venue yet"
              message="You don't have an approved claim on this venue. Send one from My venues and we'll verify it."
            />
            <Btn label="Back to my venues" onPress={() => router.replace('/venue' as any)} style={{ alignSelf: 'center' }} />
          </AdminCard>
        </AdminColumn>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
      <AdminColumn>
        <BackBtn to="/venue" style={{ alignSelf: 'flex-start', marginBottom: 14 }} />
        <PageHeader
          title={venueName ?? 'Your venue'}
          subtitle="What you put here is what the app shows and what the AI plans from."
        />

        {/* ── Promos ─────────────────────────────────────────────────────── */}
        <SectionHeading
          icon={<TicketPercent size={17} color={colors.accent} />}
          right={
            <Btn
              label={formOpen ? 'Cancel' : 'New promo'}
              kind={formOpen ? 'ghost' : 'primary'}
              small
              onPress={() => setFormOpen((v) => !v)}
              icon={formOpen ? undefined : <Plus size={14} color="#0B100D" />}
            />
          }
          style={{ marginTop: 8 }}
        >
          Promos
        </SectionHeading>

        {formOpen ? (
          <AdminCard style={{ gap: 14, marginBottom: 16 }}>
            <Field
              label="Title"
              placeholder="e.g. Two-for-one cocktails"
              maxLength={60}
              value={form.title}
              onChangeText={(t) => setForm({ ...form, title: t })}
            />
            <Field
              label="Details (optional)"
              placeholder="e.g. On all house cocktails, dine-in only"
              maxLength={160}
              multiline
              style={{ height: 76, textAlignVertical: 'top' }}
              value={form.details}
              onChangeText={(t) => setForm({ ...form, details: t })}
            />

            <View>
              <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginBottom: 7, textTransform: 'uppercase' }}>
                Days (none = every day)
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                {PROMO_DAY_LABELS.map((label, day) => (
                  <Chip key={label} label={label} active={days.includes(day)} onPress={() => toggleDay(day)} />
                ))}
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Field label="From (HH:MM)" placeholder="17:00" value={form.startTime} onChangeText={(t) => setForm({ ...form, startTime: t })} containerStyle={{ flex: 1 }} />
              <Field label="To (HH:MM)" placeholder="19:00" value={form.endTime} onChangeText={(t) => setForm({ ...form, endTime: t })} containerStyle={{ flex: 1 }} />
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Field label="Starts" placeholder="YYYY-MM-DD" value={form.startsAt} onChangeText={(t) => setForm({ ...form, startsAt: t })} containerStyle={{ flex: 1 }} />
              <Field label="Ends" placeholder="YYYY-MM-DD" value={form.endsAt} onChangeText={(t) => setForm({ ...form, endsAt: t })} containerStyle={{ flex: 1 }} />
            </View>

            <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 11.5, lineHeight: 17 }}>
              Leave the times blank for an all-day offer. A promo can run for up to 90 days — re-post it after that so nothing stale reaches customers.
            </Text>

            <Btn label="Submit for review" onPress={submitPromo} loading={saving} disabled={saving} />
          </AdminCard>
        ) : null}

        {promos.length === 0 ? (
          <AdminCard>
            <EmptyState
              icon={<TicketPercent size={34} color={colors.textSemi} />}
              title="No promos yet"
              message="Post what you're running this week — it shows on your venue card and the AI planner mentions it."
            />
          </AdminCard>
        ) : (
          <View style={{ gap: 12 }}>
            {promos.map((promo) => (
              <AdminCard key={promo.id}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: sans, color: colors.textPrimary, fontSize: 15, fontWeight: '700' }}>
                      {promo.title}
                    </Text>
                    {promo.details ? (
                      <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, marginTop: 4, lineHeight: 19 }}>
                        {promo.details}
                      </Text>
                    ) : null}
                    <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12, marginTop: 7 }}>
                      {describePromoWindow(promo)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 10 }}>
                    <Badge
                      label={promo.status}
                      tone={promo.status === 'approved' ? 'ok' : promo.status === 'pending' ? 'warn' : 'danger'}
                    />
                    <Btn
                      label="Delete"
                      kind="danger"
                      small
                      onPress={() => removePromo(promo.id)}
                      icon={<Trash2 size={13} color="#F27D66" />}
                      style={{ borderRadius: RADIUS.soft }}
                    />
                  </View>
                </View>
              </AdminCard>
            ))}
          </View>
        )}

        {/* ── Menu ───────────────────────────────────────────────────────── */}
        <SectionHeading>Menu</SectionHeading>
        <Text style={{ fontFamily: serif, color: colors.textSemi, fontSize: 12.5, marginBottom: 14, lineHeight: 19 }}>
          Menu edits go live immediately and feed straight into AI meal suggestions — keep prices honest.
        </Text>
        {restaurantId ? <MenuEditor restaurantId={restaurantId} /> : null}
      </AdminColumn>
    </ScrollView>
  );
}
