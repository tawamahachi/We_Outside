import { View, Text, ScrollView, Pressable, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Wallet, Clock, ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import Svg, { Path, Circle as SvgCircle } from 'react-native-svg';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const TRANSPORT_OPTIONS = [
  { id: 'hwindi', name: 'Hwindi', price: 4.50, time: '15 mins', tag: 'FASTEST', remaining: 20.50 },
  { id: 'indrive', name: 'InDrive', price: 4.00, time: '18 mins', tag: null, remaining: 21.00 },
  { id: 'kombi', name: 'Local Kombi', price: 1.00, time: '35 mins', tag: 'BEST VALUE', remaining: 24.00 },
];

export default function RouteAmanziScreen() {
  const router = useRouter();
  const [selected, setSelected] = useState('hwindi');

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 120 }}>

        {/* Route Preview Map */}
        <View style={{ height: 200, backgroundColor: '#080808', borderBottomWidth: 1, borderBottomColor: '#222', alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={300} height={160} viewBox="0 0 400 200">
            <Path
              d="M 80 180 C 140 150, 200 110, 260 70 S 340 30, 370 15"
              fill="none"
              stroke="#FFF"
              strokeDasharray="10, 6"
              strokeLinecap="square"
              strokeWidth={2}
            />
            <SvgCircle cx={80} cy={180} r={6} fill="#FFF" />
            <SvgCircle cx={370} cy={15} r={6} fill="#000" stroke="#FFF" strokeWidth={2} />
          </Svg>
          <View style={{ position: 'absolute', bottom: 10, left: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 8, color: '#444', letterSpacing: 2 }}>// ROUTE PREVIEW</Text>
          </View>
        </View>

        {/* Header */}
        <View style={{
          flexDirection: 'row', alignItems: 'center', gap: 12,
          paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20,
          borderBottomWidth: 1, borderBottomColor: '#222',
        }}>
          <Pressable
            onPress={() => router.back()}
            style={{ borderWidth: 1, borderColor: '#333', width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
          >
            <ArrowLeft size={16} color="#FFF" />
          </Pressable>
          <View>
            <Text style={{ fontFamily: mono, fontSize: 8, color: '#555', letterSpacing: 3, textTransform: 'uppercase', marginBottom: 2 }}>// transport</Text>
            <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>ROUTE TO AMANZI</Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 16 }}>

          {/* Budget Card */}
          <View style={{
            borderWidth: 1, borderColor: '#333', padding: 16,
            flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <View>
              <Text style={{ fontFamily: mono, fontSize: 8, color: '#555', letterSpacing: 3, textTransform: 'uppercase', marginBottom: 6 }}>[01] STARTING BUDGET</Text>
              <Text style={{ fontFamily: mono, fontSize: 30, fontWeight: '900', color: '#FFF' }}>$25.00</Text>
            </View>
            <View style={{ borderWidth: 1, borderColor: '#444', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={20} color="#FFF" />
            </View>
          </View>

          {/* Section Label */}
          <Text style={{ fontFamily: mono, fontSize: 8, color: '#555', letterSpacing: 3, textTransform: 'uppercase' }}>[02] SELECT TRANSPORT</Text>

          {/* Transport Options */}
          {TRANSPORT_OPTIONS.map((opt, i) => {
            const isSelected = selected === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setSelected(opt.id)}
                style={{
                  borderWidth: 1,
                  borderColor: isSelected ? '#FFF' : '#333',
                  padding: 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: isSelected ? '#0d0d0d' : '#000',
                  ...(isSelected && {
                    shadowColor: '#FFF',
                    shadowOffset: { width: 4, height: 4 },
                    shadowOpacity: 1,
                    shadowRadius: 0,
                  }),
                }}
              >
                <Text style={{ fontFamily: mono, fontSize: 9, color: isSelected ? '#FFF' : '#444', letterSpacing: 1, marginRight: 14, width: 20 }}>
                  {`0${i + 1}`}
                </Text>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 1 }}>{opt.name}</Text>
                    <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: '#FFF' }}>${opt.price.toFixed(2)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <Clock size={10} color="#555" />
                    <Text style={{ fontFamily: mono, fontSize: 9, color: '#555' }}>{opt.time}</Text>
                    {opt.tag && (
                      <>
                        <Text style={{ fontFamily: mono, fontSize: 9, color: '#444' }}>|</Text>
                        <View style={{ backgroundColor: '#FFF', paddingHorizontal: 5, paddingVertical: 1 }}>
                          <Text style={{ fontFamily: mono, fontSize: 8, color: '#000', letterSpacing: 1 }}>{opt.tag}</Text>
                        </View>
                      </>
                    )}
                  </View>
                  <Text style={{ fontFamily: mono, fontSize: 9, color: '#555' }}>
                    LEAVES{' '}
                    <Text style={{ color: '#FFF', fontWeight: '900' }}>${opt.remaining.toFixed(2)}</Text>
                    {' '}FOR FOOD
                  </Text>
                </View>
                {/* Square radio */}
                <View style={{
                  width: 18, height: 18, borderWidth: 1,
                  borderColor: isSelected ? '#FFF' : '#444',
                  alignItems: 'center', justifyContent: 'center', marginLeft: 14,
                }}>
                  {isSelected && <View style={{ width: 8, height: 8, backgroundColor: '#FFF' }} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Bottom CTA */}
      <View style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        padding: 20, backgroundColor: '#000',
        borderTopWidth: 1, borderTopColor: '#222',
      }}>
        <Pressable
          onPress={() => router.back()}
          style={{
            backgroundColor: '#FFF', padding: 18,
            alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10,
            shadowColor: '#FFF', shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0,
          }}
        >
          <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: '#000', textTransform: 'uppercase', letterSpacing: 3 }}>CONFIRM TRANSPORT</Text>
          <ArrowRight size={18} color="#000" />
        </Pressable>
      </View>
    </View>
  );
}
