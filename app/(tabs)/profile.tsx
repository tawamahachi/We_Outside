import { View, Text, ScrollView, Pressable, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Settings, MapPin, Zap, Wallet, TrendingUp, Brain, QrCode, Car, LogIn, LogOut, Heart, ChevronRight } from 'lucide-react-native';
import { useState, useEffect, useCallback } from 'react';
import { Image } from 'expo-image';
import Svg, { Polygon, Circle, Line, G, Text as SvgText } from 'react-native-svg';
import { useAuth } from '@/context/AuthContext';
import { getSaved } from '@/lib/favourites';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

interface SavedEntry { slug: string; name: string; savedAt: string; }

export default function ProfileScreen() {
  const router = useRouter();
  const { user, authLoading, signInWithGoogle, signOut } = useAuth();
  const [saved, setSaved] = useState<SavedEntry[]>([]);

  const loadSaved = useCallback(() => {
    getSaved().then(setSaved);
  }, []);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#000' }}
      contentContainerStyle={{ paddingBottom: 120 }}
    >
      {/* Header */}
      <View style={{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16,
        borderBottomWidth: 1, borderBottomColor: '#222',
      }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: mono, fontSize: 9, color: '#555', letterSpacing: 3, textTransform: 'uppercase' }}>// user</Text>
          <Text style={{ fontFamily: mono, fontSize: 20, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 3 }}>PROFILE_</Text>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          style={{ width: 36, height: 36, borderWidth: 1, borderColor: '#333', alignItems: 'center', justifyContent: 'center' }}
        >
          <Settings size={16} color="#FFF" />
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 24, gap: 24 }}>

        {/* [01] IDENTITY */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>[01]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>IDENTITY</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: '#222' }} />
          </View>

          {authLoading ? (
            <View style={{ borderWidth: 1, borderColor: '#333', padding: 40, alignItems: 'center' }}>
              <ActivityIndicator color="#FFF" />
              <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', marginTop: 12, letterSpacing: 2 }}>AUTHENTICATING...</Text>
            </View>
          ) : user ? (
            <View style={{ borderWidth: 1, borderColor: '#333', padding: 20, shadowColor: '#FFF', shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <View style={{ borderWidth: 2, borderColor: '#FFF', width: 80, height: 80, overflow: 'hidden' }}>
                  <Image
                    source={{ uri: user.user_metadata?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.user_metadata?.full_name ?? 'U')}&background=ffffff&color=000000&bold=true` }}
                    style={{ width: 80, height: 80 }}
                    contentFit="cover"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 1 }} numberOfLines={1}>
                    {(user.user_metadata?.full_name ?? user.email ?? 'USER').toUpperCase()}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <MapPin size={10} color="#999" />
                    <Text style={{ fontFamily: mono, fontSize: 10, color: '#666' }}>HARARE, ZW</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, borderWidth: 1, borderColor: '#FFF', paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' }}>
                    <Zap size={10} color="#FFF" />
                    <Text style={{ fontFamily: mono, fontSize: 9, fontWeight: '900', color: '#FFF', letterSpacing: 2 }}>MEMBER</Text>
                  </View>
                </View>
              </View>
              <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: '#222', paddingTop: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 9, color: '#444', letterSpacing: 1 }}>{user.email}</Text>
              </View>
              <Pressable
                onPress={signOut}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#222' }}
              >
                <LogOut size={12} color="#555" />
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>LOG OUT</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ borderWidth: 1, borderColor: '#333', padding: 32, alignItems: 'center' }}>
              <View style={{ borderWidth: 1, borderColor: '#FFF', width: 56, height: 56, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                <LogIn size={24} color="#FFF" />
              </View>
              <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 3, marginBottom: 8 }}>JOIN THE GUIDE</Text>
              <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', textAlign: 'center', lineHeight: 16, marginBottom: 20 }}>
                SIGN IN TO SAVE SPOTS{'\n'}& UNLOCK MEMBER FEATURES.
              </Text>
              <Pressable
                onPress={signInWithGoogle}
                style={{ borderWidth: 1, borderColor: '#FFF', backgroundColor: '#FFF', paddingHorizontal: 24, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: '#000', letterSpacing: 3 }}>[ SIGN IN WITH GOOGLE ]</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* [02] SPENDING */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>[02]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>SPENDING</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: '#222' }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: '#333', overflow: 'hidden' }}>
            <View style={{ padding: 20, borderBottomWidth: 1, borderBottomColor: '#222' }}>
              <Text style={{ fontFamily: mono, fontSize: 9, color: '#555', letterSpacing: 3, marginBottom: 8 }}>TOTAL SAVED THIS MONTH</Text>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 40, fontWeight: '900', color: '#FFF', lineHeight: 44 }}>$145.00</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#FFF', paddingHorizontal: 6, paddingVertical: 3, marginBottom: 4 }}>
                  <TrendingUp size={10} color="#FFF" />
                  <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: '#FFF' }}>+12%</Text>
                </View>
              </View>
            </View>
            <View style={{ padding: 20, borderBottomWidth: 1, borderBottomColor: '#222' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#666', letterSpacing: 1 }}>MONTHLY DINING GOAL</Text>
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#FFF', fontWeight: '700' }}>$145 / $180</Text>
              </View>
              <View style={{ height: 6, backgroundColor: '#111', borderWidth: 1, borderColor: '#333' }}>
                <View style={{ height: '100%', width: '80%', backgroundColor: '#FFF' }} />
              </View>
              <Text style={{ fontFamily: mono, fontSize: 9, color: '#555', marginTop: 6, letterSpacing: 1 }}>80% OF GOAL REACHED</Text>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, padding: 16, borderRightWidth: 1, borderRightColor: '#222' }}>
                <Text style={{ fontFamily: mono, fontSize: 9, color: '#555', letterSpacing: 2, marginBottom: 6 }}>AVG MEAL</Text>
                <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: '#FFF' }}>$12.50</Text>
              </View>
              <View style={{ flex: 1, padding: 16 }}>
                <Text style={{ fontFamily: mono, fontSize: 9, color: '#555', letterSpacing: 2, marginBottom: 6 }}>DEALS USED</Text>
                <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: '#FFF' }}>8 <Text style={{ fontSize: 12, color: '#555' }}>COUPONS</Text></Text>
              </View>
            </View>
          </View>
        </View>

        {/* [03] VIBE PORTFOLIO */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>[03]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>VIBE PORTFOLIO</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: '#222' }} />
          </View>
          <View style={{ borderWidth: 1, borderColor: '#333', padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Brain size={14} color="#FFF" />
                <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: '#FFF', letterSpacing: 2 }}>TASTE MAP</Text>
              </View>
              <Text style={{ fontFamily: mono, fontSize: 9, color: '#555', letterSpacing: 1 }}>LAST 30 VISITS</Text>
            </View>
            <View style={{ alignItems: 'center' }}>
              <Svg width={220} height={220} viewBox="0 0 200 200">
                <G opacity={0.25}>
                  <Polygon points="100,20 176,75 147,164 53,164 24,75" fill="none" stroke="#FFF" strokeWidth="0.5" />
                  <Polygon points="100,60 138,87.5 123.5,132 76.5,132 62,87.5" fill="none" stroke="#FFF" strokeWidth="0.5" />
                  <Polygon points="100,80 119,93.75 111.75,116 88.25,116 81,93.75" fill="none" stroke="#FFF" strokeWidth="0.5" />
                  <Line x1="100" y1="100" x2="100" y2="20" stroke="#FFF" strokeWidth="0.5" strokeDasharray="3,3" />
                  <Line x1="100" y1="100" x2="176" y2="75" stroke="#FFF" strokeWidth="0.5" strokeDasharray="3,3" />
                  <Line x1="100" y1="100" x2="147" y2="164" stroke="#FFF" strokeWidth="0.5" strokeDasharray="3,3" />
                  <Line x1="100" y1="100" x2="53" y2="164" stroke="#FFF" strokeWidth="0.5" strokeDasharray="3,3" />
                  <Line x1="100" y1="100" x2="24" y2="75" stroke="#FFF" strokeWidth="0.5" strokeDasharray="3,3" />
                </G>
                <Polygon points="100,30 150,83 135,148 65,148 30,77" fill="rgba(255,255,255,0.08)" stroke="#FFF" strokeWidth="1.5" />
                <Circle cx="100" cy="30" r="4" fill="#FFF" />
                <Circle cx="150" cy="83" r="4" fill="#FFF" />
                <Circle cx="135" cy="148" r="4" fill="#FFF" />
                <Circle cx="65" cy="148" r="4" fill="#FFF" />
                <Circle cx="30" cy="77" r="4" fill="#FFF" />
                <SvgText x="100" y="12" textAnchor="middle" fontSize="7" fill="#666" fontFamily="monospace">CASUAL</SvgText>
                <SvgText x="182" y="74" textAnchor="start" fontSize="7" fill="#666" fontFamily="monospace">FAST</SvgText>
                <SvgText x="148" y="178" textAnchor="middle" fontSize="7" fill="#666" fontFamily="monospace">GRILL</SvgText>
                <SvgText x="52" y="178" textAnchor="middle" fontSize="7" fill="#666" fontFamily="monospace">CAFÉ</SvgText>
                <SvgText x="4" y="74" textAnchor="start" fontSize="7" fill="#666" fontFamily="monospace">FINE</SvgText>
              </Svg>
            </View>
          </View>
        </View>

        {/* [04] SAVED SPOTS */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>[04]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>SAVED SPOTS</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: '#222' }} />
            <Heart size={12} color="#FFF" />
          </View>

          {saved.length === 0 ? (
            <View style={{ borderWidth: 1, borderColor: '#333', padding: 32, alignItems: 'center' }}>
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: '#444', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 6 }}>NO SAVED SPOTS</Text>
              <Text style={{ fontFamily: mono, fontSize: 10, color: '#333', textAlign: 'center' }}>TAP THE ♥ ON ANY RESTAURANT TO SAVE IT.</Text>
            </View>
          ) : (
            <View style={{ borderWidth: 1, borderColor: '#333' }}>
              {saved.map((entry, idx) => (
                <Pressable
                  key={entry.slug}
                  onPress={() => router.push(`/restaurant/${entry.slug}`)}
                  style={{
                    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14,
                    borderBottomWidth: idx < saved.length - 1 ? 1 : 0, borderBottomColor: '#1a1a1a',
                  }}
                >
                  <Heart size={12} color="#FFF" fill="#FFF" style={{ marginRight: 12 }} />
                  <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFF', flex: 1, textTransform: 'uppercase' }} numberOfLines={1}>{entry.name}</Text>
                  <ChevronRight size={14} color="#444" />
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* [05] QUICK ACCESS */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>[05]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>QUICK ACCESS</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: '#222' }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => router.push('/scan/capture')}
              style={{
                flex: 1, borderWidth: 1, borderColor: '#333', padding: 20,
                alignItems: 'center', gap: 12,
                shadowColor: '#FFF', shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0,
              }}
            >
              <View style={{ borderWidth: 1, borderColor: '#FFF', width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <QrCode size={18} color="#FFF" />
              </View>
              <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: '#FFF', letterSpacing: 2 }}>SCAN BILL</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/route/amanzi')}
              style={{
                flex: 1, borderWidth: 1, borderColor: '#333', padding: 20,
                alignItems: 'center', gap: 12,
                shadowColor: '#FFF', shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0,
              }}
            >
              <View style={{ borderWidth: 1, borderColor: '#FFF', width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Car size={18} color="#FFF" />
              </View>
              <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: '#FFF', letterSpacing: 2 }}>TRANSPORT</Text>
            </Pressable>
          </View>
        </View>

      </View>
    </ScrollView>
  );
}
