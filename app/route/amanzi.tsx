import { View, Text, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Wallet, Clock, ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import Svg, { Path, Circle as SvgCircle } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';
import { SoftCard } from '@/components/ui';
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from '@/lib/design';
import { tapHaptic } from '@/lib/haptics';

const TRANSPORT_OPTIONS = [
  { id: 'hwindi', name: 'Hwindi', price: 4.50, time: '15 mins', tag: 'Fastest', remaining: 20.50 },
  { id: 'indrive', name: 'InDrive', price: 4.00, time: '18 mins', tag: null, remaining: 21.00 },
  { id: 'kombi', name: 'Local Kombi', price: 1.00, time: '35 mins', tag: 'Best value', remaining: 24.00 },
];

export default function RouteAmanziScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [selected, setSelected] = useState('hwindi');

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Route Preview Map */}
        <View style={{ height: 200, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Svg width={300} height={160} viewBox="0 0 400 200">
            <Path
              d="M 80 180 C 140 150, 200 110, 260 70 S 340 30, 370 15"
              fill="none"
              stroke={colors.accent}
              strokeDasharray="1, 12"
              strokeLinecap="round"
              strokeWidth={4}
            />
            <SvgCircle cx={80} cy={180} r={6} fill={colors.textPrimary} />
            <SvgCircle cx={370} cy={15} r={6} fill={colors.surface} stroke={colors.accent} strokeWidth={2.5} />
          </Svg>
          <View style={{ position: 'absolute', bottom: 10, left: 20 }}>
            <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: '600', color: colors.textSecondary }}>Route preview</Text>
          </View>
        </View>

        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18 }}>
          <Pressable
            onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
            style={{
              width: 36,
              height: 36,
              borderRadius: RADIUS.soft,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
              ...SOFT_SHADOW_SM,
            }}
          >
            <ArrowLeft size={16} color={colors.textPrimary} />
          </Pressable>
          <Text style={{ fontFamily: serif, fontSize: 24, fontWeight: '600', color: colors.textPrimary }}>
            Route to Amanzi
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 4, gap: 16 }}>
          {/* Budget Card */}
          <SoftCard contentStyle={{ padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginBottom: 4 }}>Starting budget</Text>
              <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: '700', color: colors.textPrimary }}>$25.00</Text>
            </View>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: RADIUS.soft,
                backgroundColor: `${colors.accent}14`,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Wallet size={20} color={colors.accent} />
            </View>
          </SoftCard>

          {/* Section heading */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 }}>
            <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: '600', color: colors.textPrimary }}>
              Pick your ride
            </Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          {/* Transport Options */}
          {TRANSPORT_OPTIONS.map((opt) => {
            const isSelected = selected === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => { tapHaptic().catch(() => {}); setSelected(opt.id); }}
                style={{
                  borderWidth: 1,
                  borderColor: isSelected ? colors.accent : 'transparent',
                  borderRadius: RADIUS.xl,
                  padding: 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: isSelected ? `${colors.accent}0D` : colors.surface,
                  ...SOFT_SHADOW_SM,
                }}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <Text style={{ fontFamily: sans, fontSize: 15, fontWeight: '700', color: colors.textPrimary }}>{opt.name}</Text>
                    <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: '700', color: colors.textPrimary }}>${opt.price.toFixed(2)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                    <Clock size={11} color={colors.textSecondary} />
                    <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary }}>{opt.time}</Text>
                    {opt.tag && (
                      <View style={{ backgroundColor: `${colors.accent}18`, borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 4 }}>
                        <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: '700', color: colors.accent }}>{opt.tag}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary }}>
                    Leaves{' '}
                    <Text style={{ color: colors.accent, fontWeight: '700' }}>${opt.remaining.toFixed(2)}</Text>
                    {' '}for food
                  </Text>
                </View>
                {/* Radio */}
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderWidth: 1.5,
                    borderRadius: 10,
                    borderColor: isSelected ? colors.accent : colors.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginLeft: 14,
                  }}
                >
                  {isSelected && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Bottom CTA */}
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
          style={({ pressed }) => ({
            borderRadius: RADIUS.xl,
            backgroundColor: colors.accent,
            paddingVertical: 16,
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'center',
            gap: 10,
            opacity: pressed ? 0.85 : 1,
            ...SOFT_SHADOW_SM,
            shadowColor: colors.accent,
            shadowOpacity: 0.35,
          })}
        >
          <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>Confirm transport</Text>
          <ArrowRight size={16} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}
