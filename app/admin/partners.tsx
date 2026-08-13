import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, FileText, Link2, Store, X } from 'lucide-react-native';
import { serif, sans, mono, RADIUS } from '@/lib/design';
import {
  AdminCard,
  AdminColumn,
  Badge,
  Btn,
  Chip,
  EmptyState,
  Field,
  LoadingState,
  PageHeader,
  useAdminTheme,
} from '@/components/admin/ui';
import { supabase } from '@/lib/supabase';
import { fileExt, isImageFile } from '@/lib/partner-intake';
import {
  approvePartnerInvite,
  createPartnerInvite,
  listPartnerInvites,
  partnerInviteUrl,
  partnerPhotoUrl,
  rejectPartnerInvite,
  type PartnerInvite,
} from '@/lib/partners';

/**
 * Partner onboarding queue.
 *
 * Two jobs on one screen because they are two ends of one pipe: generate a link
 * to send a restaurant, and review what comes back. Approving writes the real
 * restaurants + locations + restaurant_photos rows and drops you in the venue
 * editor — where the menu photos they uploaded sit in the PHOTOS tab, next to
 * the CSV importer you'll type them into.
 *
 * Admin-only (see ADMIN_ONLY_TABS in lib/auth-validation.ts): a link is write
 * access to the catalogue, so editors don't get to hand them out.
 */

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

const inviteUrl = (invite: PartnerInvite) => partnerInviteUrl(invite.token);

export default function AdminPartnersScreen() {
  const router = useRouter();
  const { colors } = useAdminTheme();
  const admin = useAdminTheme();

  const [invites, setInvites] = useState<PartnerInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Existing-venue picker: leaving it unset means the link creates a new venue,
  // picking one means the link updates that listing (see approvePartnerInvite).
  const [venues, setVenues] = useState<Array<{ id: string; name: string }>>([]);
  const [venueQuery, setVenueQuery] = useState('');
  const [venueId, setVenueId] = useState<string | null>(null);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const [inviteRows, { data: venueRows }] = await Promise.all([
        listPartnerInvites(),
        supabase.from('restaurants').select('id, name').order('name'),
      ]);
      setInvites(inviteRows);
      setVenues((venueRows ?? []) as Array<{ id: string; name: string }>);
    } catch (err: any) {
      showAlert('Error', err.message ?? 'Failed to load invites.');
    } finally {
      setLoading(false);
    }
  }

  // ~200 venues — filtering in memory beats a query per keystroke (same call as
  // app/venue/claim.tsx). Only render matches once they've typed something.
  const venueMatches = useMemo(() => {
    const q = venueQuery.trim().toLowerCase();
    if (!q) return [];
    return venues.filter((v) => v.name.toLowerCase().includes(q)).slice(0, 8);
  }, [venueQuery, venues]);

  const selectedVenue = venues.find((v) => v.id === venueId) ?? null;

  function pickVenue(venue: { id: string; name: string }) {
    const next = venueId === venue.id ? null : venue.id;
    setVenueId(next);
    // The label is what the partner sees at the top of their form, so default it
    // to the venue they'll recognise. Still editable.
    if (next) { setLabel(venue.name); setVenueQuery(''); }
  }

  async function generate() {
    if (!label.trim()) { showAlert('Name it', "Type the venue's name so they recognise the form."); return; }
    setCreating(true);
    try {
      const invite = await createPartnerInvite({ venueLabel: label, restaurantId: venueId });
      await copy(invite);
      setLabel('');
      setVenueId(null);
      setVenueQuery('');
      await load();
    } catch (err: any) {
      showAlert('Could not create link', err.message ?? 'Try again.');
    } finally {
      setCreating(false);
    }
  }

  async function copy(invite: PartnerInvite) {
    await Clipboard.setStringAsync(inviteUrl(invite));
    setCopiedId(invite.id);
    setTimeout(() => setCopiedId((id) => (id === invite.id ? null : id)), 2000);
  }

  async function approve(invite: PartnerInvite) {
    setProcessingId(invite.id);
    try {
      const restaurantId = await approvePartnerInvite(invite);
      await load();
      router.push(`/admin/restaurant/${restaurantId}` as any);
    } catch (err: any) {
      showAlert('Could not approve', err.message ?? 'Try again.');
    } finally {
      setProcessingId(null);
    }
  }

  async function reject(invite: PartnerInvite) {
    setProcessingId(invite.id);
    try {
      await rejectPartnerInvite(invite.id);
      await load();
    } catch (err: any) {
      showAlert('Could not reject', err.message ?? 'Try again.');
    } finally {
      setProcessingId(null);
    }
  }

  if (loading) return <LoadingState label="Loading partner queue…" />;

  const submitted = invites.filter((i) => i.status === 'submitted');
  const waiting = invites.filter((i) => i.status === 'sent');

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <AdminColumn>
        <PageHeader
          title="Partners"
          subtitle="Generate a link, send it to the venue, review what they send back. Approving creates the venue and takes you to its editor."
        />

        <AdminCard style={{ gap: 12 }}>
          <Field
            label="New link for"
            placeholder="Venue name, e.g. The Fat Cat"
            value={label}
            onChangeText={setLabel}
            onSubmitEditing={generate}
          />

          <View>
            <Field
              label="Already listed? (optional)"
              placeholder="Search existing venues to update instead…"
              value={venueQuery}
              onChangeText={setVenueQuery}
            />
            <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 11.5, marginTop: 6, lineHeight: 17 }}>
              {selectedVenue
                ? `Updates “${selectedVenue.name}” on approval — no new venue is created.`
                : 'Leave empty to create a brand-new venue.'}
            </Text>

            {selectedVenue || venueMatches.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                {selectedVenue ? (
                  <Chip label={selectedVenue.name} active onPress={() => pickVenue(selectedVenue)} />
                ) : null}
                {venueMatches
                  .filter((v) => v.id !== venueId)
                  .map((v) => (
                    <Chip key={v.id} label={v.name} onPress={() => pickVenue(v)} />
                  ))}
              </View>
            ) : null}

            {venueQuery.trim() && !venueMatches.length ? (
              <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12.5, marginTop: 10 }}>
                No venue matches that — the link will create a new one.
              </Text>
            ) : null}
          </View>

          <Btn
            label={selectedVenue ? 'Generate update link & copy' : 'Generate link & copy'}
            onPress={generate}
            loading={creating}
            disabled={creating}
            icon={<Link2 size={15} color="#0B100D" />}
            style={{ borderRadius: RADIUS.soft }}
          />
        </AdminCard>

        {/* ─── Waiting on the venue ─────────────────────────────────────── */}
        {waiting.length ? (
          <View style={{ marginTop: 22, gap: 10 }}>
            <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>
              Sent — waiting on them ({waiting.length})
            </Text>
            {waiting.map((invite) => (
              <AdminCard key={invite.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 16, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
                        {invite.venue_label}
                      </Text>
                      {invite.restaurant_id ? <Badge label="update" tone="neutral" /> : null}
                    </View>
                    <Text style={{ fontFamily: mono, color: colors.textSemi, fontSize: 11, marginTop: 3 }} numberOfLines={1}>
                      {inviteUrl(invite)}
                    </Text>
                  </View>
                  <Btn
                    label={copiedId === invite.id ? 'Copied' : 'Copy'}
                    kind="ghost"
                    small
                    onPress={() => copy(invite)}
                    icon={copiedId === invite.id
                      ? <Check size={14} color={colors.textPrimary} />
                      : <Copy size={14} color={colors.textPrimary} />}
                  />
                </View>
              </AdminCard>
            ))}
          </View>
        ) : null}

        {/* ─── Needs review ─────────────────────────────────────────────── */}
        <View style={{ marginTop: 22, gap: 12 }}>
          <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>
            Needs review ({submitted.length})
          </Text>

          {submitted.length === 0 ? (
            <AdminCard>
              <EmptyState
                icon={<Store size={36} color={colors.textSemi} />}
                title="Nothing to review"
                message="Submissions from venues land here."
              />
            </AdminCard>
          ) : (
            submitted.map((invite) => {
              const p = invite.payload;
              const menuCount = p?.photos.filter((x) => x.kind === 'menu').length ?? 0;
              return (
                <AdminCard key={invite.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 18, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                      {p?.name || invite.venue_label}
                    </Text>
                    <Badge label={invite.restaurant_id ? 'update' : 'new'} tone={invite.restaurant_id ? 'neutral' : 'warn'} />
                  </View>

                  {p ? (
                    <View style={{ gap: 4, marginTop: 10 }}>
                      <Row colors={colors} label="Type" value={`${p.category || '—'}${p.priceRange ? ` · ${p.priceRange}` : ''}`} />
                      <Row colors={colors} label="Address" value={p.address || '—'} />
                      <Row
                        colors={colors}
                        label="Pin"
                        value={p.latitude !== null ? `${p.latitude}, ${p.longitude}` : 'not set'}
                      />
                      <Row colors={colors} label="Contact" value={`${p.contactName || '—'}${p.contactPhone ? ` · ${p.contactPhone}` : ''}`} />
                      <Row colors={colors} label="Phone" value={p.phone || '—'} />
                      <Row colors={colors} label="Web" value={p.website || '—'} />
                      <Row colors={colors} label="Tags" value={[...p.cuisines, ...p.vibes, ...p.activities].join(', ') || '—'} />
                      <Row colors={colors} label="Menu" value={menuCount ? `${menuCount} file(s) — tap a tile to open, then type them in` : 'none sent'} />

                      {p.description ? (
                        <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, marginTop: 6, lineHeight: 20 }}>
                          “{p.description}”
                        </Text>
                      ) : null}

                      {p.photos.length ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 10 }}>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            {p.photos.map((photo) => (
                              <Pressable
                                key={photo.path}
                                onPress={() => Linking.openURL(partnerPhotoUrl(photo.path))}
                              >
                                {isImageFile(photo.path) ? (
                                  <Image
                                    source={{ uri: partnerPhotoUrl(photo.path) }}
                                    style={{ width: 96, height: 96, borderRadius: RADIUS.soft, backgroundColor: colors.surface }}
                                  />
                                ) : (
                                  // Menu PDFs/spreadsheets never become
                                  // restaurant_photos rows (see approvePartnerInvite)
                                  // — this tile is where you open them to type up.
                                  <View
                                    style={{
                                      width: 96, height: 96, borderRadius: RADIUS.soft, backgroundColor: colors.surface,
                                      borderWidth: 1, borderColor: colors.border,
                                      alignItems: 'center', justifyContent: 'center', gap: 6,
                                    }}
                                  >
                                    <FileText size={24} color={colors.textSemi} />
                                    <Text style={{ fontFamily: mono, color: colors.textSecondary, fontSize: 11, fontWeight: '700' }}>
                                      {fileExt(photo.path).toUpperCase() || 'FILE'}
                                    </Text>
                                  </View>
                                )}
                              </Pressable>
                            ))}
                          </View>
                        </ScrollView>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                    <Btn
                      label="Approve & open"
                      onPress={() => approve(invite)}
                      loading={processingId === invite.id}
                      disabled={processingId === invite.id}
                      icon={<Check size={15} color="#0B100D" />}
                      style={{ flex: 1, borderRadius: RADIUS.soft }}
                    />
                    <Btn
                      label="Reject"
                      kind="danger"
                      onPress={() => reject(invite)}
                      disabled={processingId === invite.id}
                      icon={<X size={15} color={admin.danger} />}
                      style={{ flex: 1, borderRadius: RADIUS.soft }}
                    />
                  </View>
                </AdminCard>
              );
            })
          )}
        </View>
      </AdminColumn>
    </ScrollView>
  );
}

function Row({ label, value, colors }: { label: string; value: string; colors: any }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12.5, width: 66 }}>{label}</Text>
      <Text style={{ fontFamily: sans, color: colors.textPrimary, fontSize: 12.5, flex: 1 }}>{value}</Text>
    </View>
  );
}
