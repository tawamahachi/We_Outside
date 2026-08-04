import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Platform, Text, TextInput, View,
  type LayoutChangeEvent, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import Animated, {
  Easing, FadeIn, FadeInUp, ReduceMotion, useAnimatedStyle, useReducedMotion,
  useSharedValue, withDelay, withRepeat, withSpring, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { AlertCircle, ChevronLeft, Inbox } from 'lucide-react-native';
import { BrandMark, PressableScale } from '@/components/ui';
import { serif, sans, mono, RADIUS, pressSpring } from '@/lib/design';

/**
 * Operator Portal UI kit — "Obsidian Console".
 *
 * The night-side of the We Outside brand: a self-contained always-dark
 * palette (near-black forest canvas, luminous emerald accent, warm gold for
 * money) that deliberately does NOT follow the consumer app's theme toggle.
 * Serif stays for page titles (brand continuity); data speaks in monospace
 * tabular numerals. All admin screens compose these primitives — nothing
 * bespoke per page.
 */

// ─── Palette ─────────────────────────────────────────────────────────────────

export interface PortalColors {
  background: string;
  surface: string;
  /** Inset/raised layer for inputs and nested chips. */
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textSemi: string;
  /** Highlight voice — warm gold (money, prices, links). */
  accent: string;
  cardShadow: string;
}

const PORTAL: PortalColors = {
  background: '#0B100D',
  surface: '#141B17',
  surfaceRaised: '#1A231E',
  border: '#26332C',
  borderStrong: '#33443B',
  textPrimary: '#F2F5F3',   // ≈16:1 on surface
  textSecondary: '#A9B8AF', // ≈8.5:1
  textSemi: '#7E8D84',      // ≈5:1 — still AA for placeholders/hints
  accent: '#E9B95F',
  cardShadow: '#000000',
};

const ACCENTS = {
  green: '#4ADE9C',
  greenSoft: 'rgba(74, 222, 156, 0.14)',
  gold: '#E9B95F',
  ok: '#5FD6A4',
  warn: '#D98F4A',
  danger: '#F27D66',
  info: '#85B8E8',
} as const;

/** Ink used on top of emerald/gold fills (buttons, active chips). */
const ON_ACCENT = '#0B100D';

export function useAdminTheme() {
  return {
    colors: PORTAL,
    isDark: true,
    /** Portal signature accent — luminous emerald. */
    green: ACCENTS.green,
    /** Soft emerald wash for chips / icon plates / active nav. */
    greenSoft: ACCENTS.greenSoft,
    gold: ACCENTS.gold,
    ok: ACCENTS.ok,
    warn: ACCENTS.warn,
    danger: ACCENTS.danger,
    info: ACCENTS.info,
  };
}

/** Soft coloured glow (used for accent shadows on dark). */
export function glow(color: string, radius = 14, opacity = 0.35) {
  return {
    shadowColor: color,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: opacity,
    shadowRadius: radius,
    elevation: 0,
  } as const;
}

const CARD_SHADOW = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.35,
  shadowRadius: 18,
  elevation: 6,
} as const;

const easeOut = Easing.bezier(0.22, 1, 0.36, 1);
const timing = (duration = 500) => ({ duration, easing: easeOut, reduceMotion: ReduceMotion.System });

// ─── Motion helpers ──────────────────────────────────────────────────────────

/**
 * Staggered entrance wrapper. Subtle by design (≤ ~400ms total): motion says
 * "loaded", it doesn't choreograph. Respects OS reduced-motion.
 */
export function Reveal({
  children, index = 0, style,
}: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View
      entering={FadeInUp.duration(320).delay(Math.min(index, 6) * 60).reduceMotion(ReduceMotion.System)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/** rAF count-up for KPI values: "$12.4k" animates its numeric part. */
function useCountUp(target: string, duration = 900): string {
  const reduced = useReducedMotion();
  const match = /^([^0-9]*)([\d,]*\.?\d+)(.*)$/.exec(target);
  const [display, setDisplay] = useState(reduced || !match ? target : '');
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (reduced || !match) { setDisplay(target); return; }
    const [, prefix, numStr, suffix] = match;
    const end = parseFloat(numStr.replace(/,/g, ''));
    const decimals = numStr.includes('.') ? numStr.split('.')[1].length : 0;
    const hasCommas = numStr.includes(',');
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4); // ease-out-quart
      let v = (end * eased).toFixed(decimals);
      if (hasCommas) v = Number(v).toLocaleString('en-US', { minimumFractionDigits: decimals });
      setDisplay(`${prefix}${v}${suffix}`);
      if (t < 1) raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
    return () => { if (raf.current != null) cancelAnimationFrame(raf.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, reduced]);

  return display || target;
}

// ─── Brand ───────────────────────────────────────────────────────────────────

/** Portal "wo" mark + serif wordmark + emerald OPERATOR PORTAL kicker. */
export function PortalWordmark() {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[{ borderRadius: 20 }, glow(ACCENTS.green, 24, 0.45)]}>
        <BrandMark size={60} radius={20} variant="portal" style={{ marginBottom: 0 }} />
      </View>
      <Text
        style={{
          fontFamily: serif,
          color: PORTAL.textPrimary,
          fontSize: 30,
          fontWeight: '700',
          letterSpacing: -0.5,
          marginTop: 16,
        }}
      >
        We Outside
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
        <View style={{ width: 22, height: 1, backgroundColor: PORTAL.borderStrong }} />
        <Text
          style={{
            fontFamily: sans,
            color: ACCENTS.green,
            fontSize: 11,
            fontWeight: '800',
            letterSpacing: 3,
          }}
        >
          OPERATOR PORTAL
        </Text>
        <View style={{ width: 22, height: 1, backgroundColor: PORTAL.borderStrong }} />
      </View>
    </View>
  );
}

// ─── Aurora backdrop (auth screens) ──────────────────────────────────────────

function AuroraOrb({
  color, size, top, left, dx, dy, duration,
}: { color: string; size: number; top: number; left: number; dx: number; dy: number; duration: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(
      withTiming(1, { duration, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
      -1,
      true,
    );
  }, [t, duration]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: t.value * dx },
      { translateY: t.value * dy },
      { scale: 1 + t.value * 0.14 },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: `${top}%` as any,
          left: `${left}%` as any,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity: 0.17,
          // Soft-edge the orb itself so it works even without backdrop blur.
          ...(Platform.OS === 'web' ? ({ filter: 'blur(80px)' } as any) : glow(color, 80, 0.5)),
        },
      ]}
      pointerEvents="none"
    >
      <View />
    </Animated.View>
  );
}

/**
 * Full-bleed animated night backdrop for the auth surfaces: deep forest
 * gradient with slowly drifting emerald/gold aurora orbs. Decorative motion
 * is allowed exactly here — the sign-in screen is the portal's one brand
 * moment; in-app screens stay quick and functional.
 */
export function AuroraBackground({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: PORTAL.background }}>
      <LinearGradient
        colors={['#0B100D', '#0E1712', '#0B100D']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <AuroraOrb color={ACCENTS.green} size={420} top={-12} left={-14} dx={70} dy={46} duration={11000} />
      <AuroraOrb color="#1E5A43" size={520} top={46} left={58} dx={-80} dy={-52} duration={14000} />
      <AuroraOrb color={ACCENTS.gold} size={300} top={68} left={4} dx={52} dy={-40} duration={12500} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {children}
      </View>
    </View>
  );
}

// ─── Surfaces ────────────────────────────────────────────────────────────────

interface AdminCardProps {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Attention tone — tinted hairline + soft glow (e.g. warn/danger). */
  stripe?: string;
  padded?: boolean;
}

/** Elevated obsidian panel; pressable cards spring on press and lift on hover. */
export function AdminCard({ children, onPress, style, stripe, padded = true }: AdminCardProps) {
  const hover = useSharedValue(0);
  const hoverStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hover.value * -3 }],
  }));

  const base: ViewStyle = {
    backgroundColor: PORTAL.surface,
    borderRadius: RADIUS.soft,
    borderWidth: 1,
    borderColor: stripe ? stripe + '66' : PORTAL.border,
    ...CARD_SHADOW,
    ...(stripe ? glow(stripe, 16, 0.22) : {}),
    ...(padded ? { padding: 16 } : { overflow: 'hidden' as const }),
  };

  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.985}
      onHoverIn={() => { hover.value = withSpring(1, pressSpring); }}
      onHoverOut={() => { hover.value = withSpring(0, pressSpring); }}
      style={style}
    >
      <Animated.View style={[base, hoverStyle]}>{children}</Animated.View>
    </PressableScale>
  );
}

// ─── Typography ──────────────────────────────────────────────────────────────

export function PageHeader({
  title, subtitle, right,
}: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18 }}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={{ fontFamily: serif, color: PORTAL.textPrimary, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontFamily: sans, color: PORTAL.textSecondary, fontSize: 13, marginTop: 3 }}>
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
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26, marginBottom: 12 }, style]}>
      {icon}
      <Text style={{ fontFamily: serif, color: PORTAL.textPrimary, fontSize: 17, fontWeight: '700', flex: 1 }}>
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
  /** Optional mini sparkline behind the number. */
  spark?: number[];
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function StatCard({
  label, value, color, hint, delta, deltaPositive = true, spark, icon, style,
}: StatCardProps) {
  const display = useCountUp(value);
  return (
    <AdminCard style={[{ flex: 1, minWidth: '46%', padding: 14 }, style]}>
      {icon ? <View style={{ marginBottom: 8 }}>{icon}</View> : null}
      <Text
        style={{
          fontFamily: mono,
          color: color ?? PORTAL.textPrimary,
          fontSize: 24,
          fontWeight: '700',
          letterSpacing: -0.5,
        }}
      >
        {display}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
        <Text style={{ fontFamily: sans, color: PORTAL.textSecondary, fontSize: 12, fontWeight: '600', flexShrink: 1 }}>
          {label}
        </Text>
        {delta ? (
          <Text style={{ fontFamily: mono, color: deltaPositive ? ACCENTS.ok : ACCENTS.danger, fontSize: 11, fontWeight: '800' }}>
            {delta}
          </Text>
        ) : null}
      </View>
      {hint ? <Text style={{ fontFamily: sans, color: PORTAL.textSemi, fontSize: 10, marginTop: 2 }}>{hint}</Text> : null}
      {spark && spark.length > 1 ? (
        <View style={{ marginTop: 10 }}>
          <Sparkbars data={spark} height={30} color={(color ?? ACCENTS.green) + '99'} />
        </View>
      ) : null}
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

/** Spring-press button. Primary glows emerald; text on fills is dark ink. */
export function Btn({ label, onPress, kind = 'primary', icon, loading, disabled, small, style }: BtnProps) {
  const inactive = disabled || loading;

  const fill: Record<BtnKind, ViewStyle> = {
    primary: { backgroundColor: ACCENTS.green, ...glow(ACCENTS.green, 16, inactive ? 0 : 0.35) },
    dark: { backgroundColor: PORTAL.textPrimary },
    ghost: { backgroundColor: PORTAL.surfaceRaised, borderWidth: 1, borderColor: PORTAL.borderStrong },
    danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: ACCENTS.danger },
  };
  const textColor: Record<BtnKind, string> = {
    primary: ON_ACCENT,
    dark: ON_ACCENT,
    ghost: PORTAL.textPrimary,
    danger: ACCENTS.danger,
  };

  return (
    <PressableScale
      onPress={onPress}
      disabled={inactive}
      scaleTo={0.96}
      style={[
        {
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
          borderRadius: RADIUS.pill,
          paddingHorizontal: small ? 14 : 20,
          paddingVertical: small ? 8 : 13,
          opacity: inactive ? 0.5 : 1,
        },
        fill[kind],
        style,
      ]}
    >
      {loading ? <PulseDot color={textColor[kind]} /> : icon}
      {!loading || !icon ? (
        <Text style={{ fontFamily: sans, color: textColor[kind], fontSize: small ? 13 : 14, fontWeight: '800' }}>
          {label}
        </Text>
      ) : null}
    </PressableScale>
  );
}

/**
 * Back control for detail screens — always goes to the declared parent.
 *
 * ponytail: hierarchy, not history. `router.back()` inside the admin Tabs
 * navigator returns to the last *tab* visited (Dashboard → Users → a venue →
 * back landed on Users), and `canGoBack()` is true after any tab switch, so the
 * old `canGoBack() ? back() : push(parent)` idiom almost never took the
 * fallback. `replace` swaps the detail out so the browser back button also
 * behaves.
 */
export function BackBtn({ to, style }: { to: string; style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  return (
    <PressableScale
      onPress={() => router.replace(to as any)}
      scaleTo={0.94}
      style={[
        {
          padding: 8,
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          borderColor: PORTAL.borderStrong,
          backgroundColor: PORTAL.surfaceRaised,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <View style={{ pointerEvents: 'none' }}>
        <ChevronLeft size={20} color={PORTAL.textPrimary} />
      </View>
    </PressableScale>
  );
}

interface FieldProps extends TextInputProps {
  label?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

/** Dark inset input with an emerald focus ring + glow. */
export function Field({ label, containerStyle, style, ...inputProps }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={containerStyle}>
      {label ? (
        <Text style={{ fontFamily: sans, color: PORTAL.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginBottom: 7, textTransform: 'uppercase' }}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={PORTAL.textSemi}
        {...inputProps}
        onFocus={(e) => { setFocused(true); inputProps.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); inputProps.onBlur?.(e); }}
        style={[
          {
            backgroundColor: PORTAL.surfaceRaised,
            color: PORTAL.textPrimary,
            borderWidth: 1.5,
            borderColor: focused ? ACCENTS.green : PORTAL.borderStrong,
            borderRadius: 14,
            paddingHorizontal: 15,
            paddingVertical: 12,
            fontSize: 14,
            fontFamily: sans,
            ...(focused ? glow(ACCENTS.green, 10, 0.3) : {}),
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
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.94}
      style={[
        {
          backgroundColor: active ? ACCENTS.green : PORTAL.surfaceRaised,
          borderColor: active ? ACCENTS.green : PORTAL.borderStrong,
          borderWidth: 1,
          borderRadius: RADIUS.pill,
          paddingHorizontal: 14,
          paddingVertical: 7,
          ...(active ? glow(ACCENTS.green, 10, 0.3) : {}),
        },
        style,
      ]}
    >
      <Text style={{ fontFamily: sans, color: active ? ON_ACCENT : PORTAL.textPrimary, fontWeight: '700', fontSize: 13 }}>
        {label}
      </Text>
    </PressableScale>
  );
}

type BadgeTone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral' | 'green';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const map: Record<BadgeTone, { fg: string; bg: string }> = {
    ok: { fg: ACCENTS.ok, bg: ACCENTS.ok + '26' },
    warn: { fg: ACCENTS.warn, bg: ACCENTS.warn + '26' },
    danger: { fg: ACCENTS.danger, bg: ACCENTS.danger + '26' },
    info: { fg: ACCENTS.info, bg: ACCENTS.info + '26' },
    green: { fg: ACCENTS.green, bg: ACCENTS.greenSoft },
    neutral: { fg: PORTAL.textSecondary, bg: PORTAL.surfaceRaised },
  };
  const c = map[tone];
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ fontFamily: mono, color: c.fg, fontWeight: '700', fontSize: 10.5, letterSpacing: 0.4 }}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

// ─── Data viz (react-native-svg + reanimated) ───────────────────────────────

/** Minimal bar chart — bars pop in with a quick stagger. `showValues` prints
 *  each non-zero count above its bar. */
export function Sparkbars({
  data, height = 96, color, emptyLabel = 'No data yet.', showValues = false,
}: { data: number[]; height?: number; color?: string; emptyLabel?: string; showValues?: boolean }) {
  const max = data.reduce((m, v) => Math.max(m, v), 0);
  if (data.length === 0 || max === 0) {
    return (
      <Text style={{ fontFamily: sans, color: PORTAL.textSemi, fontSize: 13, textAlign: 'center', paddingVertical: 20 }}>
        {emptyLabel}
      </Text>
    );
  }
  const labelSpace = showValues ? 14 : 8; // reserve headroom so the tallest bar's label doesn't clip
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 3 }}>
      {data.map((v, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
          {showValues && v > 0 && (
            <Text style={{ fontFamily: mono, fontSize: 9, fontWeight: '700', color: PORTAL.textSecondary, marginBottom: 2 }}>
              {v}
            </Text>
          )}
          <Animated.View
            entering={FadeInUp.duration(240).delay(Math.min(i * 12, 360)).reduceMotion(ReduceMotion.System)}
            style={{
              width: '72%',
              height: Math.max(3, (v / max) * (height - labelSpace)),
              backgroundColor: v > 0 ? (color ?? ACCENTS.green) : PORTAL.border,
              borderRadius: 3,
            }}
          />
        </View>
      ))}
    </View>
  );
}

/** Labelled horizontal meter with an animated fill. */
export function BarMeter({
  label, value, max, display, color,
}: { label: string; value: number; max: number; display?: string; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withDelay(80, withTiming(pct, timing(700)));
  }, [pct, w]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
        <Text style={{ fontFamily: sans, color: PORTAL.textPrimary, fontSize: 13, fontWeight: '700', flex: 1, paddingRight: 8 }} numberOfLines={1}>
          {label}
        </Text>
        <Text style={{ fontFamily: mono, color: PORTAL.textSecondary, fontSize: 12, fontWeight: '700' }}>
          {display ?? String(value)}
        </Text>
      </View>
      <View style={{ height: 8, backgroundColor: PORTAL.surfaceRaised, borderRadius: 4, overflow: 'hidden' }}>
        <Animated.View style={[{ height: 8, backgroundColor: color ?? ACCENTS.green, borderRadius: 4 }, fillStyle]} />
      </View>
    </View>
  );
}

/**
 * Gradient-filled area chart with an animated left-to-right reveal.
 * Pure react-native-svg — no chart library.
 */
export function AreaChart({
  data, height = 150, color = ACCENTS.green, emptyLabel = 'No data yet.',
}: { data: number[]; height?: number; color?: string; emptyLabel?: string }) {
  const [width, setWidth] = useState(0);
  const reveal = useSharedValue(0);
  const max = data.reduce((m, v) => Math.max(m, v), 0);

  useEffect(() => {
    if (width > 0) reveal.value = withTiming(1, timing(900));
  }, [width, reveal]);
  const clipStyle = useAnimatedStyle(() => ({ width: `${reveal.value * 100}%` }));

  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  if (data.length < 2 || max === 0) {
    return (
      <Text style={{ fontFamily: sans, color: PORTAL.textSemi, fontSize: 13, textAlign: 'center', paddingVertical: 20 }}>
        {emptyLabel}
      </Text>
    );
  }

  const pad = 6;
  const innerH = height - pad * 2;
  const stepX = width / (data.length - 1);
  const y = (v: number) => pad + innerH - (v / max) * innerH;
  const pts = data.map((v, i) => ({ x: i * stepX, y: y(v) }));

  // Smooth cubic segments with 1/3-dx control points.
  let line = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const cx = (p1.x - p0.x) / 3;
    line += ` C ${p0.x + cx} ${p0.y}, ${p1.x - cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const area = `${line} L ${pts[pts.length - 1].x} ${height} L 0 ${height} Z`;
  const last = pts[pts.length - 1];

  return (
    <View style={{ height }} onLayout={onLayout}>
      {width > 0 && (
        <Animated.View style={[{ position: 'absolute', top: 0, left: 0, bottom: 0, overflow: 'hidden' }, clipStyle]}>
          <Svg width={width} height={height}>
            <Defs>
              <SvgGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.32} />
                <Stop offset="1" stopColor={color} stopOpacity={0.02} />
              </SvgGradient>
            </Defs>
            <Path d={area} fill="url(#areaFill)" />
            <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" />
            <Circle cx={last.x} cy={last.y} r={4} fill={color} />
            <Circle cx={last.x} cy={last.y} r={8} fill={color} opacity={0.25} />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

export interface DonutSegment {
  value: number;
  color: string;
  label: string;
}

/** SVG donut with centre metric; fades in as one unit. */
export function DonutChart({
  segments, size = 148, strokeWidth = 15, centerValue, centerLabel,
}: { segments: DonutSegment[]; size?: number; strokeWidth?: number; centerValue?: string; centerLabel?: string }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const c = size / 2;
  const r = c - strokeWidth / 2;
  const circ = 2 * Math.PI * r;

  let offset = 0;
  const arcs = segments
    .filter((s) => s.value > 0)
    .map((s, i) => {
      const frac = s.value / total;
      const arc = (
        <Circle
          key={i}
          cx={c}
          cy={c}
          r={r}
          stroke={s.color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${Math.max(frac * circ - 2, 0.5)} ${circ}`}
          strokeDashoffset={-offset}
          strokeLinecap="round"
        />
      );
      offset += frac * circ;
      return arc;
    });

  return (
    <Animated.View
      entering={FadeIn.duration(500).reduceMotion(ReduceMotion.System)}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke={PORTAL.surfaceRaised} strokeWidth={strokeWidth} fill="none" />
        <G rotation={-90} originX={c} originY={c}>{arcs}</G>
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        {centerValue ? (
          <Text style={{ fontFamily: mono, color: PORTAL.textPrimary, fontSize: 22, fontWeight: '700' }}>
            {centerValue}
          </Text>
        ) : null}
        {centerLabel ? (
          <Text style={{ fontFamily: sans, color: PORTAL.textSemi, fontSize: 10, fontWeight: '700', marginTop: 1 }}>
            {centerLabel}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}

// ─── States ──────────────────────────────────────────────────────────────────

/** Pulsing emerald dot — the portal's loading signature. */
function PulseDot({ color = ACCENTS.green, size = 14 }: { color?: string; size?: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
      -1,
      true,
    );
  }, [t]);
  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + t.value * 1.1 }],
    opacity: 0.5 - t.value * 0.5,
  }));
  const core = useAnimatedStyle(() => ({ transform: [{ scale: 0.85 + t.value * 0.15 }] }));
  return (
    <View style={{ width: size * 2.4, height: size * 2.4, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[{ position: 'absolute', width: size * 2.2, height: size * 2.2, borderRadius: size * 1.1, borderWidth: 1.5, borderColor: color }, ring]}
      />
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, ...glow(color, 12, 0.5) }, core]} />
    </View>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: PORTAL.background }}>
      <PulseDot />
      <Text style={{ fontFamily: sans, color: PORTAL.textSecondary, marginTop: 14, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title, message, icon,
}: { title: string; message?: string; icon?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24 }}>
      {icon ?? <Inbox size={36} color={PORTAL.textSemi} />}
      <Text style={{ fontFamily: serif, color: PORTAL.textPrimary, fontSize: 17, fontWeight: '700', marginTop: 12 }}>
        {title}
      </Text>
      {message ? (
        <Text style={{ fontFamily: sans, color: PORTAL.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 5, lineHeight: 19 }}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: PORTAL.background }}>
      <AlertCircle size={38} color={ACCENTS.danger} style={{ marginBottom: 12 }} />
      <Text style={{ fontFamily: serif, color: PORTAL.textPrimary, fontSize: 17, fontWeight: '700', marginBottom: 6, textAlign: 'center' }}>
        Something went wrong
      </Text>
      <Text style={{ fontFamily: sans, color: PORTAL.textSecondary, fontSize: 13, textAlign: 'center', marginBottom: 18, maxWidth: 380 }}>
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
    <View style={[{ flex: 1, width: '100%', maxWidth: 1040, alignSelf: 'center' }, style]}>
      {children}
    </View>
  );
}
