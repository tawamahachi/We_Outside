import { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, Text, View, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { serif, sans } from '@/lib/design';
import { AdminCard, AdminColumn, BackBtn, Btn, Chip, Field, LoadingState, PageHeader, useAdminTheme } from '@/components/admin/ui';
import { requestVenueClaim } from '@/lib/promos';

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

/** Ask to manage a venue. An admin approves it in app/admin/owners.tsx. */
export default function ClaimVenueScreen() {
  const router = useRouter();
  const { colors } = useAdminTheme();
  const [venues, setVenues] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('restaurants').select('id, name').order('name');
      if (error) showAlert('Error', error.message);
      setVenues((data ?? []) as Array<{ id: string; name: string }>);
      setLoading(false);
    })();
  }, []);

  // ~200 venues — filtering in memory beats a query per keystroke.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return venues.slice(0, 12);
    return venues.filter((v) => v.name.toLowerCase().includes(q)).slice(0, 12);
  }, [query, venues]);

  async function submit() {
    if (!selectedId) { showAlert('Pick a venue', 'Choose the venue you manage first.'); return; }
    setSaving(true);
    try {
      await requestVenueClaim({ restaurantId: selectedId, contactName, contactPhone, note });
      showAlert('Claim sent', "We'll verify it and get back to you.");
      router.replace('/venue' as any);
    } catch (err: any) {
      showAlert('Could not send claim', err.message ?? 'Try again.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading venues…" />;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <AdminColumn>
        <BackBtn to="/venue" style={{ alignSelf: 'flex-start', marginBottom: 14 }} />
        <PageHeader
          title="Claim your venue"
          subtitle="Tell us which venue you manage and how to reach you. We verify every claim before granting access."
        />

        <AdminCard>
          <Field
            label="Find your venue"
            placeholder="Start typing the name…"
            value={query}
            onChangeText={(t) => { setQuery(t); setSelectedId(null); }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            {matches.map((v) => (
              <Chip key={v.id} label={v.name} active={selectedId === v.id} onPress={() => setSelectedId(v.id)} />
            ))}
            {matches.length === 0 ? (
              <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 13 }}>
                No venue matches that. Contact us and we'll add it.
              </Text>
            ) : null}
          </View>
        </AdminCard>

        <AdminCard style={{ marginTop: 14, gap: 14 }}>
          <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
            How do we reach you?
          </Text>
          <Field label="Your name" placeholder="e.g. Rudo Moyo" value={contactName} onChangeText={setContactName} />
          <Field label="Phone" placeholder="e.g. 077 000 0000" keyboardType="phone-pad" value={contactPhone} onChangeText={setContactPhone} />
          <Field
            label="Anything that helps us verify"
            placeholder="Your role, a work email, the venue's socials…"
            multiline
            style={{ height: 90, textAlignVertical: 'top' }}
            value={note}
            onChangeText={setNote}
          />
        </AdminCard>

        <Btn
          label="Send claim"
          onPress={submit}
          loading={saving}
          disabled={saving || !selectedId}
          style={{ marginTop: 18 }}
        />
      </AdminColumn>
    </ScrollView>
  );
}
