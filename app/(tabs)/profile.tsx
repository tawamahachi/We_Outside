import { View, Text, ScrollView, Pressable, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Settings, MapPin, Zap, Wallet, TrendingUp, Brain, QrCode, Car, LogIn, LogOut, Heart, ChevronRight } from 'lucide-react-native';
import { useState, useEffect, useCallback } from 'react';
import { Image } from 'expo-image';
import Svg, { Polygon, Circle, Line, G, Text as SvgText } from 'react-native-svg';
import { useAuth } from '@/context/AuthContext';
import { getSaved } from '@/lib/favourites';
import { useTheme } from '@/context/ThemeContext';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

interface SavedEntry { slug: string; name: string; savedAt: string; }

export default function ProfileScreen() {
  const { colors, isDark } = useTheme();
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
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
    >
      {/* Header */}
      <View style={{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16,
        borderBottomWidth: 1, borderBottomColor: colors.border,
      }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 3, textTransform: 'uppercase' }}>// user</Text>
          <Text style={{ fontFamily: mono, fontSize: 20, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 3 }}>PROFILE_</Text>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          style={{ width: 36, height: 36, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Settings size={16} color={colors.textPrimary} />
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 24, gap: 24 }}>

        {/* [01] IDENTITY */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[01]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>IDENTITY</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          {authLoading ? (
            <View style={{ borderWidth: 1, borderColor: colors.border, padding: 40, alignItems: 'center' }}>
              <ActivityIndicator color={colors.textPrimary} />
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginTop: 12, letterSpacing: 2 }}>AUTHENTICATING...</Text>
            </View>
          ) : user ? (
            <View style={{ borderWidth: 1, borderColor: colors.border, padding: 20, shadowColor: colors.textPrimary, shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <View style={{ borderWidth: 2, borderColor: colors.textPrimary, width: 80, height: 80, overflow: 'hidden' }}>
                  <Image
                    source={{ uri: user.user_metadata?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.user_metadata?.full_name ?? 'U')}&background=ffffff&color=000000&bold=true` }}
                    style={{ width: 80, height: 80 }}
                    contentFit="cover"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 1 }} numberOfLines={1}>
                    {(user.user_metadata?.full_name ?? user.email ?? 'USER').toUpperCase()}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <MapPin size={10} color={colors.textSecondary} />
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>HARARE, ZW</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' }}>
                    <Zap size={10} color={colors.textPrimary} />
                    <Text style={{ fontFamily: mono, fontSize: 9, fontWeight: '900', color: colors.textPrimary, letterSpacing: 2 }}>MEMBER</Text>
                  </View>
                </View>
              </View>
              <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 1 }}>{user.email}</Text>
              </View>
              <Pressable
                onPress={signOut}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border }}
              >
                <LogOut size={12} color={colors.textSecondary} />
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>LOG OUT</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ borderWidth: 1, borderColor: colors.border, padding: 32, alignItems: 'center' }}>
              <View style={{ borderWidth: 1, borderColor: colors.textPrimary, width: 56, height: 56, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                <LogIn size={24} color={colors.textPrimary} />
              </View>
              <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 3, marginBottom: 8 }}>JOIN THE GUIDE</Text>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, textAlign: 'center', lineHeight: 16, marginBottom: 20 }}>
                SIGN IN TO SAVE SPOTS{'\n'}& UNLOCK MEMBER FEATURES.
              </Text>
              <Pressable
                onPress={signInWithGoogle}
                style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingHorizontal: 24, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, letterSpacing: 3 }}>[ SIGN IN WITH GOOGLE ]</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* [02] SPENDING */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[02]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>SPENDING</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
            <View style={{ padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 3, marginBottom: 8 }}>TOTAL SAVED THIS MONTH</Text>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 40, fontWeight: '900', color: colors.textPrimary, lineHeight: 44 }}>$145.00</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 6, paddingVertical: 3, marginBottom: 4 }}>
                  <TrendingUp size={10} color={colors.textPrimary} />
                  <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: colors.textPrimary }}>+12%</Text>
                </View>
              </View>
            </View>
            <View style={{ padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 1 }}>MONTHLY DINING GOAL</Text>
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, fontWeight: '700' }}>$145 / $180</Text>
              </View>
              <View style={{ height: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
                <View style={{ height: '100%', width: '80%', backgroundColor: colors.textPrimary }} />
              </View>
              <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, marginTop: 6, letterSpacing: 1 }}>80% OF GOAL REACHED</Text>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, padding: 16, borderRightWidth: 1, borderRightColor: colors.border }}>
                <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 2, marginBottom: 6 }}>AVG MEAL</Text>
                <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: colors.textPrimary }}>$12.50</Text>
              </View>
              <View style={{ flex: 1, padding: 16 }}>
                <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 2, marginBottom: 6 }}>DEALS USED</Text>
                <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: colors.textPrimary }}>8 <Text style={{ fontSize: 12, color: colors.textSecondary }}>COUPONS</Text></Text>
              </View>
            </View>
          </View>
        </View>

        {/* [03] VIBE PORTFOLIO */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[03]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>VIBE PORTFOLIO</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>
          <View style={{ borderWidth: 1, borderColor: colors.border, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Brain size={14} color={colors.textPrimary} />
                <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.textPrimary, letterSpacing: 2 }}>TASTE MAP</Text>
              </View>
              <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 1 }}>LAST 30 VISITS</Text>
            </View>
            <View style={{ alignItems: 'center' }}>
              <Svg width={220} height={220} viewBox="0 0 200 200">
                <G opacity={0.25}>
                  <Polygon points="100,20 176,75 147,164 53,164 24,75" fill="none" stroke={colors.textPrimary} strokeWidth="0.5" />
                  <Polygon points="100,60 138,87.5 123.5,132 76.5,132 62,87.5" fill="none" stroke={colors.textPrimary} strokeWidth="0.5" />
                  <Polygon points="100,80 119,93.75 111.75,116 88.25,116 81,93.75" fill="none" stroke={colors.textPrimary} strokeWidth="0.5" />
                  <Line x1="100" y1="100" x2="100" y2="20" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                  <Line x1="100" y1="100" x2="176" y2="75" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                  <Line x1="100" y1="100" x2="147" y2="164" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                  <Line x1="100" y1="100" x2="53" y2="164" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                  <Line x1="100" y1="100" x2="24" y2="75" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                </G>
                <Polygon points="100,30 150,83 135,148 65,148 30,77" fill="rgba(61, 56, 48, 0.08)" stroke={colors.textPrimary} strokeWidth="1.5" />
                <Circle cx="100" cy="30" r="4" fill={colors.textPrimary} />
                <Circle cx="150" cy="83" r="4" fill={colors.textPrimary} />
                <Circle cx="135" cy="148" r="4" fill={colors.textPrimary} />
                <Circle cx="65" cy="148" r="4" fill={colors.textPrimary} />
                <Circle cx="30" cy="77" r="4" fill={colors.textPrimary} />
                <SvgText x="100" y="12" textAnchor="middle" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">CASUAL</SvgText>
                <SvgText x="182" y="74" textAnchor="start" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">FAST</SvgText>
                <SvgText x="148" y="178" textAnchor="middle" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">GRILL</SvgText>
                <SvgText x="52" y="178" textAnchor="middle" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">CAFÉ</SvgText>
                <SvgText x="4" y="74" textAnchor="start" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">FINE</SvgText>
              </Svg>
            </View>
          </View>
        </View>

        {/* [04] SAVED SPOTS */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[04]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>SAVED SPOTS</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
            <Heart size={12} color={colors.textPrimary} />
          </View>

          {saved.length === 0 ? (
            <View style={{ borderWidth: 1, borderColor: colors.border, padding: 32, alignItems: 'center' }}>
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 6 }}>NO SAVED SPOTS</Text>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.border, textAlign: 'center' }}>TAP THE ♥ ON ANY RESTAURANT TO SAVE IT.</Text>
            </View>
          ) : (
            <View style={{ borderWidth: 1, borderColor: colors.border }}>
              {saved.map((entry, idx) => (
                <Pressable
                  key={entry.slug}
                  onPress={() => router.push(`/restaurant/${entry.slug}`)}
                  style={{
                    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14,
                    borderBottomWidth: idx < saved.length - 1 ? 1 : 0, borderBottomColor: '#1a1a1a',
                  }}
                >
                  <Heart size={12} color={colors.textPrimary} fill={colors.textPrimary} style={{ marginRight: 12 }} />
                  <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary, flex: 1, textTransform: 'uppercase' }} numberOfLines={1}>{entry.name}</Text>
                  <ChevronRight size={14} color={colors.textSecondary} />
                </Pressable>
              ))}
            </View>
          )}
        </View>



      </View>
    </ScrollView>
  );
}
