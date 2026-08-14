import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Check, ChevronLeft, ChevronRight, FileText, ImagePlus, PartyPopper, Upload, X } from 'lucide-react-native';
import { serif, sans, RADIUS } from '@/lib/design';
import {
  AdminCard,
  AdminColumn,
  Btn,
  Chip,
  EmptyState,
  Field,
  LoadingState,
  PageHeader,
  useAdminTheme,
} from '@/components/admin/ui';
import { LocationPicker } from '@/components/LocationPicker';
import { AddressField } from '@/components/AddressField';
import { CUISINE_COUNTRY, ACTIVITY_KEYS } from '@/lib/venue-tags';
import { VIBE_CATEGORIES, VIBES_BY_CATEGORY } from '@/lib/vibes';
import {
  fileExt,
  isImageFile,
  MAX_PARTNER_PHOTOS,
  PARTNER_PRICE_RANGES,
  validatePartnerPayload,
  type PartnerPhotoKind,
} from '@/lib/partner-intake';
import {
  loadPartnerInvite,
  partnerPhotoUrl,
  submitPartnerInvite,
  uploadPartnerPhoto,
  type PartnerUpload,
} from '@/lib/partners';

/**
 * Public venue-onboarding form — the top of the partner funnel.
 *
 * An admin generates a link in app/admin/partners.tsx and sends it over
 * WhatsApp; the restaurant fills this in with no account and no sign-in. The
 * token in the URL is the credential, and every call goes through the
 * `partner-intake` edge function (see lib/partners.ts).
 *
 * Tags are the FIXED taxonomy only — no TagPicker here. That component writes
 * to `custom_tags`, which needs a session, and letting an anonymous partner
 * invent taxonomy keys would quietly break the venue matching that depends on
 * them. Anything they can't find they can put in the description.
 */

const STEPS = ['ABOUT', 'TAGS', 'LOCATION', 'PHOTOS', 'REVIEW'] as const;

/** Same vocabulary as CATEGORY_GROUPS in components/admin/AddVenueWizard.tsx. */
const CATEGORIES = [
  'Restaurant', 'Fine Dining', 'Family Restaurant', 'Grill / Steakhouse', 'Fast Food',
  'Café / Coffee Shop', 'Takeaway', 'Bar / Pub', 'Lounge', 'Rooftop Bar', 'Nightclub',
  'Cinema / Movie Theatre', 'Bowling Alley', 'Park / Gardens', 'Entertainment Venue',
  'Hotel Restaurant',
];

/**
 * What the OS file picker offers for a menu. Deliberately broader than images:
 * mirrors DOC_EXTS in lib/partner-intake.ts, which is what the server accepts.
 */
const MENU_FILE_TYPES = [
  'image/*',
  'application/pdf',
  'text/csv',
  'text/plain',
  'application/rtf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
];

const CUISINE_KEYS = Object.keys(CUISINE_COUNTRY);
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

interface Photo {
  path: string;
  kind: PartnerPhotoKind;
}

export default function PartnerIntakeScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { colors, danger } = useAdminTheme();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [venueLabel, setVenueLabel] = useState('');
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  /** Null when idle, otherwise the label to show on the button ("Uploading 2 of 5…"). */
  const [uploading, setUploading] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceRange, setPriceRange] = useState('');
  const [category, setCategory] = useState('');
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [vibes, setVibes] = useState<string[]>([]);
  const [activities, setActivities] = useState<string[]>([]);
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  // Bumped when an address suggestion is picked, to remount LocationPicker on it.
  const [pinKey, setPinKey] = useState(0);
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);

  useEffect(() => {
    if (!token) { setLoadError('This link is missing its code.'); setLoading(false); return; }
    (async () => {
      try {
        const state = await loadPartnerInvite(token);
        setVenueLabel(state.venueLabel);
        // Prefill from a venue we already list, or from a previous submission.
        const draft = state.draft;
        if (draft) {
          setName(draft.name ?? '');
          setDescription(draft.description ?? '');
          setPriceRange(draft.priceRange ?? '');
          setCategory(draft.category ?? '');
          setCuisines(draft.cuisines ?? []);
          setVibes(draft.vibes ?? []);
          setActivities(draft.activities ?? []);
          setAddress(draft.address ?? '');
          setLatitude(draft.latitude ?? null);
          setLongitude(draft.longitude ?? null);
          setPhone(draft.phone ?? '');
          setWebsite(draft.website ?? '');
          setContactName(draft.contactName ?? '');
          setContactPhone(draft.contactPhone ?? '');
          setPhotos((draft.photos as Photo[]) ?? []);
        }
        if (!draft?.name) setName(state.venueLabel);
      } catch (err: any) {
        setLoadError(err.message ?? 'This link is no longer active.');
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const payload = useMemo(
    () => ({
      name, description, priceRange, category, cuisines, vibes, activities,
      address, latitude, longitude, phone, website, contactName, contactPhone, photos,
    }),
    [name, description, priceRange, category, cuisines, vibes, activities, address,
      latitude, longitude, phone, website, contactName, contactPhone, photos],
  );

  // Same validator the edge function runs, so the button state and the server's
  // answer can never disagree.
  const validation = useMemo(() => validatePartnerPayload(payload), [payload]);

  const toggle = useCallback(
    (list: string[], set: (next: string[]) => void, key: string) => {
      set(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
    },
    [],
  );

  /**
   * Upload a batch one at a time, committing each path as it lands, so a
   * failure on file four keeps the three already uploaded.
   */
  async function addFiles(kind: PartnerPhotoKind, files: PartnerUpload[]) {
    const room = MAX_PARTNER_PHOTOS - photos.length;
    if (room <= 0) {
      showAlert("That's plenty", `You can upload up to ${MAX_PARTNER_PHOTOS} files.`);
      return;
    }
    const batch = files.slice(0, room);

    try {
      for (let i = 0; i < batch.length; i++) {
        setUploading(batch.length > 1 ? `Uploading ${i + 1} of ${batch.length}…` : 'Uploading…');
        const path = await uploadPartnerPhoto(token!, batch[i]);
        // One hero only — a second cover pick replaces the first.
        setPhotos((prev) => [
          ...(kind === 'hero' ? prev.filter((p) => p.kind !== 'hero') : prev),
          { path, kind },
        ]);
      }
      if (files.length > batch.length) {
        showAlert('Some were skipped', `We took the first ${room} — that's the ${MAX_PARTNER_PHOTOS}-file limit.`);
      }
    } catch (err: any) {
      showAlert('Upload failed', err.message ?? 'Try again.');
    } finally {
      setUploading(null);
    }
  }

  async function pickPhoto(kind: 'hero' | 'ambiance') {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsMultipleSelection: kind !== 'hero',
      selectionLimit: kind === 'hero' ? 1 : Math.max(1, MAX_PARTNER_PHOTOS - photos.length),
    });
    if (result.canceled || !result.assets?.length) return;
    await addFiles(
      kind,
      result.assets.map((a) => ({ uri: a.uri, name: a.fileName, mimeType: a.mimeType })),
    );
  }

  /**
   * Menus come as whatever the venue already has — a designer's PDF, a price
   * spreadsheet, a Word doc, or photos of the printed card. The document picker
   * covers all of it; the image picker can't see a PDF at all.
   */
  async function pickMenuFiles() {
    const result = await DocumentPicker.getDocumentAsync({
      type: MENU_FILE_TYPES,
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) return;
    await addFiles(
      'menu',
      result.assets.map((a) => ({ uri: a.uri, name: a.name, mimeType: a.mimeType })),
    );
  }

  async function submit() {
    if (!validation.ok) { showAlert('Almost there', validation.error); return; }
    setSubmitting(true);
    try {
      await submitPartnerInvite(token!, payload);
      setDone(true);
    } catch (err: any) {
      showAlert('Could not send', err.message ?? 'Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingState label="Opening your form…" />;

  const shell = (children: React.ReactNode) => (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
    >
      <AdminColumn>{children}</AdminColumn>
    </ScrollView>
  );

  if (loadError) {
    return shell(
      <AdminCard>
        <EmptyState
          icon={<X size={36} color={colors.textSemi} />}
          title="This link isn't active"
          message={`${loadError} Ask us for a fresh link and we'll send one over.`}
        />
      </AdminCard>,
    );
  }

  if (done) {
    return shell(
      <AdminCard>
        <EmptyState
          icon={<PartyPopper size={36} color={colors.textSemi} />}
          title="Thank you — that's everything"
          message="Our team will check the details and get your venue live. We'll be in touch on the number you gave us if anything's missing."
        />
      </AdminCard>,
    );
  }

  const last = step === STEPS.length - 1;

  return shell(
    <>
      <PageHeader
        title={venueLabel || 'Your venue'}
        subtitle="Tell us about your place and we'll put it in front of people planning a night out. Takes about five minutes."
      />

      {/* Step rail */}
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 18 }}>
        {STEPS.map((label, i) => (
          <View key={label} style={{ flex: 1 }}>
            <View
              style={{
                height: 3,
                borderRadius: 2,
                backgroundColor: i <= step ? colors.accent : colors.border,
              }}
            />
            <Text
              style={{
                fontFamily: sans, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6,
                marginTop: 6, color: i === step ? colors.textPrimary : colors.textSemi,
              }}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>

      {step === 0 ? (
        <AdminCard style={{ gap: 14 }}>
          <Field label="Venue name *" placeholder="e.g. The Fat Cat" value={name} onChangeText={setName} />
          <Field
            label="Describe your place"
            placeholder="What should someone know before they walk in?"
            multiline
            style={{ height: 100, textAlignVertical: 'top' }}
            value={description}
            onChangeText={setDescription}
          />

          <View>
            <SectionLabel colors={colors}>Typical spend per person</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {PARTNER_PRICE_RANGES.map((p) => (
                <Chip
                  key={p}
                  label={p}
                  active={priceRange === p}
                  onPress={() => setPriceRange(priceRange === p ? '' : p)}
                  style={{ flex: 1 }}
                />
              ))}
            </View>
          </View>

          <View>
            <SectionLabel colors={colors}>What kind of place is it?</SectionLabel>
            <ChipWrap>
              {CATEGORIES.map((c) => (
                <Chip key={c} label={c} active={category === c} onPress={() => setCategory(category === c ? '' : c)} />
              ))}
            </ChipWrap>
          </View>
        </AdminCard>
      ) : null}

      {step === 1 ? (
        <AdminCard style={{ gap: 18 }}>
          <View>
            <SectionLabel colors={colors}>Food you serve</SectionLabel>
            <ChipWrap>
              {CUISINE_KEYS.map((k) => (
                <Chip
                  key={k}
                  label={titleCase(k)}
                  active={cuisines.includes(k)}
                  onPress={() => toggle(cuisines, setCuisines, k)}
                />
              ))}
            </ChipWrap>
          </View>

          {VIBE_CATEGORIES.map((cat) => (
            <View key={cat.key}>
              <SectionLabel colors={colors}>{cat.label} — {cat.blurb}</SectionLabel>
              <ChipWrap>
                {VIBES_BY_CATEGORY[cat.key].map((v) => (
                  <Chip
                    key={v.key}
                    label={v.label}
                    active={vibes.includes(v.key)}
                    onPress={() => toggle(vibes, setVibes, v.key)}
                  />
                ))}
              </ChipWrap>
            </View>
          ))}

          <View>
            <SectionLabel colors={colors}>Anything to do here?</SectionLabel>
            <ChipWrap>
              {ACTIVITY_KEYS.map((k) => (
                <Chip
                  key={k}
                  label={titleCase(k)}
                  active={activities.includes(k)}
                  onPress={() => toggle(activities, setActivities, k)}
                />
              ))}
            </ChipWrap>
          </View>
        </AdminCard>
      ) : null}

      {step === 2 ? (
        <AdminCard style={{ gap: 14 }}>
          <AddressField
            label="Street address"
            placeholder="e.g. 12 Sam Nujoma St, Harare"
            value={address}
            onChangeText={setAddress}
            onPick={({ latitude: lat, longitude: lng }) => {
              setLatitude(lat);
              setLongitude(lng);
              // LocationPicker reads its region once on mount (re-centring on
              // every tap would yank the map mid-adjustment), so remounting is
              // how a picked address gets centred.
              setPinKey((k) => k + 1);
            }}
          />
          <View>
            <SectionLabel colors={colors}>Drop a pin on your venue</SectionLabel>
            <LocationPicker
              key={pinKey}
              latitude={latitude}
              longitude={longitude}
              onChange={({ latitude: lat, longitude: lng }) => { setLatitude(lat); setLongitude(lng); }}
            />
          </View>
          <Field label="Phone" placeholder="e.g. 077 000 0000" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          <Field label="Website or socials" placeholder="e.g. instagram.com/thefatcat" autoCapitalize="none" value={website} onChangeText={setWebsite} />
        </AdminCard>
      ) : null}

      {step === 3 ? (
        <AdminCard style={{ gap: 18 }}>
          <PhotoRow
            title="Cover photo"
            hint="The one picture that sells the place. Shown at the top of your listing."
            photos={photos.filter((p) => p.kind === 'hero')}
            onAdd={() => pickPhoto('hero')}
            onRemove={(path) => setPhotos((prev) => prev.filter((p) => p.path !== path))}
            busy={uploading}
            colors={colors}
          />
          <PhotoRow
            title="A few more of the space"
            hint="Inside, outside, the bar, a busy night — whatever shows what it's like."
            photos={photos.filter((p) => p.kind === 'ambiance')}
            onAdd={() => pickPhoto('ambiance')}
            onRemove={(path) => setPhotos((prev) => prev.filter((p) => p.path !== path))}
            busy={uploading}
            colors={colors}
            multiple
          />
          <PhotoRow
            title="Your menu"
            hint="Whatever you already have — a PDF, a spreadsheet, a Word doc, or photos of every page (straight on, good light, prices readable). Pick several at once. We type it up for you."
            addLabel="Add menu files"
            photos={photos.filter((p) => p.kind === 'menu')}
            onAdd={pickMenuFiles}
            onRemove={(path) => setPhotos((prev) => prev.filter((p) => p.path !== path))}
            busy={uploading}
            colors={colors}
            multiple
          />
        </AdminCard>
      ) : null}

      {step === 4 ? (
        <AdminCard style={{ gap: 14 }}>
          <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 17, fontWeight: '700' }}>
            Who do we talk to?
          </Text>
          <Field label="Your name" placeholder="e.g. Rudo Moyo" value={contactName} onChangeText={setContactName} />
          <Field label="Your phone" placeholder="e.g. 077 000 0000" keyboardType="phone-pad" value={contactPhone} onChangeText={setContactPhone} />

          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14, gap: 4 }}>
            <Summary colors={colors} label="Venue" value={name || '—'} />
            <Summary colors={colors} label="Type" value={category || '—'} />
            <Summary colors={colors} label="Spend" value={priceRange || '—'} />
            <Summary colors={colors} label="Address" value={address || '—'} />
            <Summary
              colors={colors}
              label="Pin"
              value={latitude !== null ? `${latitude.toFixed(5)}, ${longitude?.toFixed(5)}` : 'not set'}
            />
            <Summary colors={colors} label="Tags" value={`${cuisines.length + vibes.length + activities.length} selected`} />
            <Summary
              colors={colors}
              label="Files"
              value={`${photos.length} (${photos.filter((p) => p.kind === 'menu').length} menu)`}
            />
          </View>

          {!validation.ok ? (
            <Text style={{ fontFamily: sans, color: danger, fontSize: 12.5 }}>
              {validation.error}
            </Text>
          ) : null}
        </AdminCard>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
        {step > 0 ? (
          <Btn
            label="Back"
            kind="ghost"
            onPress={() => setStep(step - 1)}
            icon={<ChevronLeft size={15} color={colors.textPrimary} />}
            style={{ flex: 1, borderRadius: RADIUS.soft }}
          />
        ) : null}
        {last ? (
          <Btn
            label="Send it in"
            onPress={submit}
            loading={submitting}
            disabled={submitting || !!uploading || !validation.ok}
            icon={<Check size={15} color="#0B100D" />}
            style={{ flex: 2, borderRadius: RADIUS.soft }}
          />
        ) : (
          <Btn
            label="Next"
            onPress={() => setStep(step + 1)}
            icon={<ChevronRight size={15} color="#0B100D" />}
            style={{ flex: 2, borderRadius: RADIUS.soft }}
          />
        )}
      </View>
    </>,
  );
}

// ─── Small local presentational bits ─────────────────────────────────────────

function SectionLabel({ children, colors }: { children: React.ReactNode; colors: any }) {
  return (
    <Text
      style={{
        fontFamily: sans, color: colors.textSecondary, fontSize: 11, fontWeight: '800',
        letterSpacing: 0.8, marginBottom: 8, textTransform: 'uppercase',
      }}
    >
      {children}
    </Text>
  );
}

function ChipWrap({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}

function Summary({ label, value, colors }: { label: string; value: string; colors: any }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12.5, width: 74 }}>{label}</Text>
      <Text style={{ fontFamily: sans, color: colors.textPrimary, fontSize: 12.5, flex: 1 }} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

function PhotoRow({
  title, hint, photos, onAdd, onRemove, busy, colors, multiple, addLabel = 'Add photo',
}: {
  title: string;
  hint: string;
  photos: Photo[];
  onAdd: () => void;
  onRemove: (path: string) => void;
  /** Null when idle, otherwise the progress label. */
  busy: string | null;
  colors: any;
  multiple?: boolean;
  addLabel?: string;
}) {
  return (
    <View>
      <SectionLabel colors={colors}>{title}</SectionLabel>
      <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12, marginBottom: 10, lineHeight: 18 }}>
        {hint}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {photos.map((photo) => (
          <View key={photo.path}>
            {isImageFile(photo.path) ? (
              <Image
                source={{ uri: partnerPhotoUrl(photo.path) }}
                style={{ width: 84, height: 84, borderRadius: RADIUS.soft, backgroundColor: colors.surface }}
              />
            ) : (
              // A PDF or spreadsheet has no thumbnail — show what it is instead
              // of an <Image> that renders as an empty grey square.
              <View
                style={{
                  width: 84, height: 84, borderRadius: RADIUS.soft, backgroundColor: colors.surface,
                  borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: 6,
                }}
              >
                <FileText size={22} color={colors.textSemi} />
                <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 }}>
                  {fileExt(photo.path).toUpperCase() || 'FILE'}
                </Text>
              </View>
            )}
            <Btn label="Remove" kind="ghost" small onPress={() => onRemove(photo.path)} style={{ marginTop: 4 }} />
          </View>
        ))}
        {multiple || photos.length === 0 ? (
          <Btn
            label={busy ?? addLabel}
            kind="ghost"
            onPress={onAdd}
            disabled={!!busy}
            icon={busy
              ? <ActivityIndicator size="small" color={colors.textPrimary} />
              : addLabel === 'Add photo'
                ? <ImagePlus size={15} color={colors.textPrimary} />
                : <Upload size={15} color={colors.textPrimary} />}
            style={{ borderRadius: RADIUS.soft }}
          />
        ) : null}
      </View>
    </View>
  );
}
