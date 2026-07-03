import { useState, type ReactNode } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ActivityIndicator,
  type StyleProp, type ViewStyle, type TextStyle, type TextInputProps,
} from 'react-native';
import { AlertCircle, Inbox } from 'lucide-react-native';
import { useTheme } from '@/context/ThemeContext';
import { BrandMark } from '@/components/ui';
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from '@/lib/design';

/**
 * Operator Portal UI kit — the admin side of the "Golden Hour" system.
 *
 * Same warm editorial DNA as the consumer app (cream canvas, near-white
 * floating cards, serif display type), but keyed to the portal's own
 * forest-green accent (the green-on-cream "wo" portal icon) with terracotta
 * demoted to a highlight. All admin screens should compose these primitives
 * instead of re-implementing bordered boxes.
 */

// ─── Palette ─────────────────────────────────────────────────────────────────

export function useAdminTheme() {
  const { colors, isDark } = useTheme();
  return {
    colors,
    isDark,
    /** Portal signature accent — deep forest green. */
    green: isDark ? '#8FBCA5' : '#2E5E4E',
    /** Soft green wash for chips / icon plates. */
    greenSoft: isDark ? 'rgba(143, 188, 165, 0.16)' : 'rgba(46, 94, 78, 0.10)',
    ok: isDark ? '#7FBF8E' : '#3E7C4F',
    warn: isDark ? '#D9A05B' : '#B07818',
    danger: isDark ? '#D98873' : '#B4532E',
    info: isDark ? '#8FA8C9' : '#5A7699',
  };
}

// ─── Brand ───────────────────────────────────────────────────────────────────

/** "wo" mark + serif "We Outside" wordmark + green OPERATOR PORTAL kicker. */
export function PortalWordmark() {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <BrandMark size={56} radius={18} style={{ marginBottom: 14 }} />
      <Text
        style={{
          fontFamily: serif,
          color: colors.textPrimary,
          fontSize: 30,
          fontWeight: '700',
          letterSpacing: -0.5,
        }}
      >
        We Outside
      </Text>
      <Text
        style={{
          fontFamily: sans,
          color: admin.green,
          fontSize: 11,
          fontWeight: '800',
          letterSpacing: 3,
          marginTop: 6,
        }}
      >
        OPERATOR PORTAL
      </Text>
    </View>
  );
}

// ─── Surfaces ────────────────────────────────────────────────────────────────

interface AdminCardProps {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Left edge accent stripe (e.g. warn colour for attention cards). */
  stripe?: string;
  padded?: boolean;
}

/** Floating near-white panel on a warm diffuse shadow. */
export function AdminCard({ children, onPress, style, stripe, padded = true }: AdminCardProps) {
  const { colors } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.surface,
    borderRadius: RADIUS.soft,
    borderWidth: 1,
    borderColor: colors.border,
    ...SOFT_SHADOW_SM,
    ...(stripe ? { borderLeftWidth: 3, borderLeftColor: stripe } : {}),
    ...(padded ? { padding: 16 } : { overflow: 'hidden' as const }),
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <TouchableOpacity activeOpacity={0.88} onPress={onPress} style={[base, style]}>
      {children}
    </TouchableOpacity>
  );
}

// ─── Typography ──────────────────────────────────────────────────────────────

export function PageHeader({
  title, subtitle, right,
}: { title: string; subtitle?: string; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18 }}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, marginTop: 3 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function SectionHeading({
  children, icon, right, style,
}: { children: ReactNode; icon?: ReactNode; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26, marginBottom: 12 }, style]}>
      {icon}
      <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 17, fontWeight: '700', flex: 1 }}>
        {children}
      </Text>
      {right}
    </View>
  );
}

// ─── Stats ───────────────────────────────────────────────────────────────────

interface StatCardProps {
  label: string;
  value: string;
  color?: string;
  hint?: string;
  /** e.g. "+12% MoM" — rendered in ok/danger colour by sign. */
  delta?: string;
  deltaPositive?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function StatCard({ label, value, color, hint, delta, deltaPositive = true, style }: StatCardProps) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  return (
    <AdminCard style={[{ flex: 1, minWidth: '46%', padding: 14 }, style]}>
      <Text style={{ fontFamily: serif, color: color ?? colors.textPrimary, fontSize: 26, fontWeight: '700' }}>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
        <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>{label}</Text>
        {delta ? (
          <Text style={{ fontFamily: sans, color: deltaPositive ? admin.ok : admin.danger, fontSize: 11, fontWeight: '800' }}>
            {delta}
          </Text>
        ) : null}
      </View>
      {hint ? <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 10, marginTop: 2 }}>{hint}</Text> : null}
    </AdminCard>
  );
}

// ─── Controls ────────────────────────────────────────────────────────────────

type BtnKind = 'primary' | 'dark' | 'ghost' | 'danger';

interface BtnProps {
  label: string;
  onPress: () => void;
  kind?: BtnKind;
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Btn({ label, onPress, kind = 'primary', icon, loading, disabled, small, style }: BtnProps) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  const inactive = disabled || loading;

  const fill: Record<BtnKind, ViewStyle> = {
    primary: { backgroundColor: admin.green },
    dark: { backgroundColor: colors.textPrimary },
    ghost: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: admin.danger },
  };
  const textColor: Record<BtnKind, string> = {
    primary: '#FBFAF5',
    dark: colors.background,
    ghost: colors.textPrimary,
    danger: admin.danger,
  };
  const spinnerColor = textColor[kind];

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={inactive}
      activeOpacity={0.85}
      style={[
        {
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
          borderRadius: RADIUS.pill,
          paddingHorizontal: small ? 14 : 20,
          paddingVertical: small ? 8 : 13,
          opacity: inactive ? 0.55 : 1,
        },
        fill[kind],
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={spinnerColor} /> : icon}
      {!loading || !icon ? (
        <Text style={{ fontFamily: sans, color: textColor[kind], fontSize: small ? 13 : 14, fontWeight: '800' }}>
          {label}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

interface FieldProps extends TextInputProps {
  label?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

/** Rounded input with a green focus ring and optional small-caps label. */
export function Field({ label, containerStyle, style, ...inputProps }: FieldProps) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={containerStyle}>
      {label ? (
        <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginBottom: 7, textTransform: 'uppercase' }}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.textSemi}
        {...inputProps}
        onFocus={(e) => { setFocused(true); inputProps.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); inputProps.onBlur?.(e); }}
        style={[
          {
            backgroundColor: colors.surface,
            color: colors.textPrimary,
            borderWidth: 1.5,
            borderColor: focused ? admin.green : colors.border,
            borderRadius: 14,
            paddingHorizontal: 15,
            paddingVertical: 12,
            fontSize: 14,
            fontFamily: sans,
          } as TextStyle,
          style,
        ]}
      />
    </View>
  );
}

export function Chip({
  label, active, onPress, style,
}: { label: string; active?: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={[
        {
          backgroundColor: active ? admin.green : colors.surface,
          borderColor: active ? admin.green : colors.border,
          borderWidth: 1,
          borderRadius: RADIUS.pill,
          paddingHorizontal: 14,
          paddingVertical: 7,
        },
        style,
      ]}
    >
      <Text style={{ fontFamily: sans, color: active ? '#FBFAF5' : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

type BadgeTone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral' | 'green';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  const map: Record<BadgeTone, { fg: string; bg: string }> = {
    ok: { fg: admin.ok, bg: admin.ok + '22' },
    warn: { fg: admin.warn, bg: admin.warn + '22' },
    danger: { fg: admin.danger, bg: admin.danger + '22' },
    info: { fg: admin.info, bg: admin.info + '22' },
    green: { fg: admin.green, bg: admin.greenSoft },
    neutral: { fg: colors.textSecondary, bg: colors.border + '66' },
  };
  const c = map[tone];
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ fontFamily: sans, color: c.fg, fontWeight: '800', fontSize: 10.5, letterSpacing: 0.4 }}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

// ─── Data viz (pure RN, no chart lib) ────────────────────────────────────────

/** Minimal bar chart — one rounded bar per point. */
export function Sparkbars({
  data, height = 96, color, emptyLabel = 'No data yet.',
}: { data: number[]; height?: number; color?: string; emptyLabel?: string }) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  const max = data.reduce((m, v) => Math.max(m, v), 0);
  if (data.length === 0 || max === 0) {
    return (
      <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 13, textAlign: 'center', paddingVertical: 20 }}>
        {emptyLabel}
      </Text>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 3 }}>
      {data.map((v, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View
            style={{
              width: '72%',
              height: Math.max(3, (v / max) * (height - 8)),
              backgroundColor: v > 0 ? (color ?? admin.green) : colors.border,
              borderRadius: 3,
            }}
          />
        </View>
      ))}
    </View>
  );
}

/** Labelled horizontal meter row (used for tier mix, method split, top venues). */
export function BarMeter({
  label, value, max, display, color,
}: { label: string; value: number; max: number; display?: string; color?: string }) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
        <Text style={{ fontFamily: sans, color: colors.textPrimary, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
          {label}
        </Text>
        <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, fontWeight: '700' }}>
          {display ?? String(value)}
        </Text>
      </View>
      <View style={{ height: 8, backgroundColor: colors.border + '77', borderRadius: 4, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: 8, backgroundColor: color ?? admin.green, borderRadius: 4 }} />
      </View>
    </View>
  );
}

// ─── States ──────────────────────────────────────────────────────────────────

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background }}>
      <ActivityIndicator size="large" color={admin.green} />
      <Text style={{ fontFamily: sans, color: colors.textSecondary, marginTop: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title, message, icon,
}: { title: string; message?: string; icon?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24 }}>
      {icon ?? <Inbox size={36} color={colors.textSemi} />}
      <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 17, fontWeight: '700', marginTop: 12 }}>
        {title}
      </Text>
      {message ? (
        <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 5, lineHeight: 19 }}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background }}>
      <AlertCircle size={38} color={admin.danger} style={{ marginBottom: 12 }} />
      <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 17, fontWeight: '700', marginBottom: 6, textAlign: 'center' }}>
        Something went wrong
      </Text>
      <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, textAlign: 'center', marginBottom: 18, maxWidth: 380 }}>
        {message}
      </Text>
      {onRetry ? <Btn label="Retry" onPress={onRetry} /> : null}
    </View>
  );
}

// ─── Layout helper ───────────────────────────────────────────────────────────

/** Centred content column shared by all portal screens. */
export function AdminColumn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flex: 1, width: '100%', maxWidth: 880, alignSelf: 'center' }, style]}>
      {children}
    </View>
  );
}
