import { View, Text, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Wallet, Clock, ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import Svg, { Path, Circle as SvgCircle } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';
import { OffsetShadowCard, ScanlineOverlay } from '@/components/ui';
import { mono, TRACK, DEPTH } from '@/lib/design';

const TRANSPORT_OPTIONS = [
  { id: 'hwindi', name: 'Hwindi', price: 4.50, time: '15 mins', tag: 'FASTEST', remaining: 20.50 },
  { id: 'indrive', name: 'InDrive', price: 4.00, time: '18 mins', tag: null, remaining: 21.00 },
  { id: 'kombi', name: 'Local Kombi', price: 1.00, time: '35 mins', tag: 'BEST VALUE', remaining: 24.00 },
];

export default function RouteAmanziScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [selected, setSelected] = useState('hwindi');

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Route Preview Map */}
        <View style={{ height: 200, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.textPrimary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <ScanlineOverlay opacity={0.05} />
          <Svg width={300} height={160} viewBox="0 0 400 200">
            <Path
              d="M 80 180 C 140 150, 200 110, 260 70 S 340 30, 370 15"
              fill="none"
              stroke={colors.accent}
              strokeDasharray="10, 6"
              strokeLinecap="square"
              strokeWidth={3}
            />
            <SvgCircle cx={80} cy={180} r={6} fill={colors.textPrimary} />
            <SvgCircle cx={370} cy={15} r={6} fill={colors.background} stroke={colors.accent} strokeWidth={2.5} />
          </Svg>
          <View style={{ position: 'absolute', bottom: 10, left: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 8, color: colors.textSecondary, letterSpacing: 2 }}>// ROUTE PREVIEW</Text>
          </View>
        </View>

        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Pressable
            onPress={() => router.back()}
            style={{ borderWidth: 1.5, borderColor: colors.textPrimary, borderRadius: 4, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
          >
            <ArrowLeft size={16} color={colors.textPrimary} />
          </Pressable>
          <View>
            <Text style={{ fontFamily: mono, fontSize: 8, color: colors.accent, letterSpacing: 3, textTransform: 'uppercase', marginBottom: 2 }}>// transport</Text>
            <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: TRACK.tight }}>ROUTE TO AMANZI</Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 16 }}>
          {/* Budget Card */}
          <OffsetShadowCard depth={DEPTH.sm} fill={colors.surface} contentStyle={{ padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ fontFamily: mono, fontSize: 8, color: colors.accent, letterSpacing: 3, textTransform: 'uppercase', marginBottom: 6 }}>[01] STARTING BUDGET</Text>
              <Text style={{ fontFamily: mono, fontSize: 30, fontWeight: '900', color: colors.textPrimary }}>$25.00</Text>
            </View>
            <View style={{ borderWidth: 1.5, borderColor: colors.textPrimary, borderRadius: 4, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={20} color={colors.accent} />
            </View>
          </OffsetShadowCard>

          {/* Section Label */}
          <Text style={{ fontFamily: mono, fontSize: 8, color: colors.accent, letterSpacing: 3, textTransform: 'uppercase' }}>[02] SELECT TRANSPORT</Text>

          {/* Transport Options */}
          {TRANSPORT_OPTIONS.map((opt, i) => {
            const isSelected = selected === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setSelected(opt.id)}
                style={{
                  borderWidth: 1.5,
                  borderColor: isSelected ? colors.accent : colors.border,
                  borderRadius: 6,
                  padding: 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: colors.surface,
                  shadowColor: colors.hardShadow,
                  shadowOffset: { width: isSelected ? DEPTH.sm : 0, height: isSelected ? DEPTH.sm : 0 },
                  shadowOpacity: isSelected ? 1 : 0,
                  shadowRadius: 0,
                  elevation: isSelected ? 5 : 0,
                }}
              >
                <Text style={{ fontFamily: mono, fontSize: 9, color: isSelected ? colors.accent : colors.textSecondary, letterSpacing: 1, marginRight: 14, width: 20 }}>
                  {`0${i + 1}`}
                </Text>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 1 }}>{opt.name}</Text>
                    <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: colors.textPrimary }}>${opt.price.toFixed(2)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <Clock size={10} color={colors.textSecondary} />
                    <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>{opt.time}</Text>
                    {opt.tag && (
                      <>
                        <Text style={{ fontFamily: mono, fontSize: 9, color: colors.border }}>|</Text>
                        <View style={{ backgroundColor: colors.accent, borderRadius: 3, paddingHorizontal: 5, paddingVertical: 1 }}>
                          <Text style={{ fontFamily: mono, fontSize: 8, color: colors.background, letterSpacing: 1, fontWeight: '900' }}>{opt.tag}</Text>
                        </View>
                      </>
                    )}
                  </View>
                  <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>
                    LEAVES{' '}
                    <Text style={{ color: colors.accent, fontWeight: '900' }}>${opt.remaining.toFixed(2)}</Text>
                    {' '}FOR FOOD
                  </Text>
                </View>
                {/* Square radio */}
                <View style={{ width: 18, height: 18, borderWidth: 1.5, borderRadius: 3, borderColor: isSelected ? colors.accent : colors.border, alignItems: 'center', justifyContent: 'center', marginLeft: 14 }}>
                  {isSelected && <View style={{ width: 8, height: 8, backgroundColor: colors.accent }} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Bottom CTA */}
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.textPrimary }}>
        <OffsetShadowCard
          depth={DEPTH.md}
          fill={colors.textPrimary}
          shadowColor={colors.accent}
          onPress={() => router.back()}
          contentStyle={{ padding: 18, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10 }}
        >
          <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: colors.background, textTransform: 'uppercase', letterSpacing: 3 }}>CONFIRM TRANSPORT</Text>
          <ArrowRight size={18} color={colors.background} />
        </OffsetShadowCard>
      </View>
    </View>
  );
}
