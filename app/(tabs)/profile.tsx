import { View, Text, ScrollView, Pressable, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Settings, MapPin, Zap, Brain, LogIn, LogOut, Heart, ChevronRight, Star, Map, Car } from 'lucide-react-native';
import { useState, useEffect, useCallback } from 'react';
import { Image } from 'expo-image';
import Svg, { Polygon, Circle, Line, G, Text as SvgText } from 'react-native-svg';
import { useAuth } from '@/context/AuthContext';
import { getSaved } from '@/lib/favourites';
import { useTheme } from '@/context/ThemeContext';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
// We omit fontFamily for data text to fall back to SF Pro / Roboto natively.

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

  const Card = ({ children, style }: any) => (
    <View style={[{
      backgroundColor: colors.background,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.textPrimary,
      shadowColor: colors.textPrimary,
      shadowOffset: { width: 4, height: 4 },
      shadowOpacity: 1,
      shadowRadius: 0,
    }, style]}>
      {children}
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20,
      }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 3, textTransform: 'uppercase', marginBottom: 4 }}>// user</Text>
          <Text style={{ fontFamily: mono, fontSize: 24, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>PROFILE_</Text>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          style={{ width: 40, height: 40, borderWidth: 1, borderColor: colors.textPrimary, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, shadowColor: colors.textPrimary, shadowOffset: { width: 2, height: 2 }, shadowOpacity: 1, shadowRadius: 0 }}
        >
          <Settings size={18} color={colors.textPrimary} />
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 24 }}>

        {/* IDENTITY */}
        <View>
          {authLoading ? (
            <Card style={{ alignItems: 'center', padding: 40 }}>
              <ActivityIndicator color={colors.textPrimary} />
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginTop: 16, letterSpacing: 2 }}>AUTHENTICATING...</Text>
            </Card>
          ) : user ? (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
                {/* Avatar */}
                <View style={{
                  width: 80, height: 80, overflow: 'hidden',
                  borderWidth: 2, borderColor: colors.textPrimary,
                  backgroundColor: colors.background
                }}>
                  <Image
                    source={{ uri: user.user_metadata?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.user_metadata?.full_name ?? 'U')}&background=ffffff&color=000000&bold=true` }}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                  />
                </View>
                {/* Info */}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase' }} numberOfLines={1}>
                    {user.user_metadata?.full_name ?? 'User'}
                  </Text>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                    @{user.email?.split('@')[0] ?? 'user'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4 }}>
                    <Zap size={10} color={colors.background} />
                    <Text style={{ fontFamily: mono, fontSize: 9, fontWeight: '900', color: colors.background, letterSpacing: 1 }}>HARARE CONNOISSEUR</Text>
                  </View>
                </View>
              </View>

              <View style={{ flexDirection: 'row', marginTop: 24, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.textPrimary, justifyContent: 'space-around' }}>
                 <View style={{ alignItems: 'center' }}>
                    <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: colors.textPrimary }}>LVL 4</Text>
                    <Text style={{ fontFamily: mono, fontSize: 8, color: colors.textSecondary, letterSpacing: 1, marginTop: 4 }}>RANK</Text>
                 </View>
                 <View style={{ width: 1, backgroundColor: colors.textPrimary }} />
                 <View style={{ alignItems: 'center' }}>
                    <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: colors.textPrimary }}>12</Text>
                    <Text style={{ fontFamily: mono, fontSize: 8, color: colors.textSecondary, letterSpacing: 1, marginTop: 4 }}>REVIEWS</Text>
                 </View>
                 <View style={{ width: 1, backgroundColor: colors.textPrimary }} />
                 <View style={{ alignItems: 'center' }}>
                    <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: colors.textPrimary }}>{saved.length}</Text>
                    <Text style={{ fontFamily: mono, fontSize: 8, color: colors.textSecondary, letterSpacing: 1, marginTop: 4 }}>SAVED</Text>
                 </View>
              </View>
            </Card>
          ) : (
            <Card style={{ alignItems: 'center', padding: 32 }}>
              <View style={{ width: 56, height: 56, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginBottom: 16, borderWidth: 1, borderColor: colors.textPrimary }}>
                <LogIn size={24} color={colors.textPrimary} />
              </View>
              <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 8 }}>JOIN THE GUIDE</Text>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, textAlign: 'center', lineHeight: 16, marginBottom: 20 }}>
                SIGN IN TO SAVE SPOTS, UNLOCK MEMBER FEATURES, AND BUILD YOUR VIBE PORTFOLIO.
              </Text>
              <Pressable
                onPress={signInWithGoogle}
                style={{ backgroundColor: colors.textPrimary, paddingHorizontal: 24, paddingVertical: 12, borderWidth: 1, borderColor: colors.textPrimary, flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', justifyContent: 'center' }}
              >
                <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>[ SIGN IN WITH GOOGLE ]</Text>
              </Pressable>
            </Card>
          )}
        </View>

        {/* VIBE INSIGHTS (TASTE MAP) */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
             <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>VIBE INSIGHTS_</Text>
             <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {/* Radar Chart Section */}
            <View style={{ padding: 24, alignItems: 'center' }}>
               <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20, alignSelf: 'flex-start' }}>
                 <Brain size={16} color={colors.textSecondary} />
                 <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.textSecondary, letterSpacing: 2 }}>TASTE MAP (30 VISITS)</Text>
               </View>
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
                  <SvgText x="100" y="12" textAnchor="middle" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">CHILL</SvgText>
                  <SvgText x="182" y="74" textAnchor="start" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">PARTY</SvgText>
                  <SvgText x="148" y="178" textAnchor="middle" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">DINING</SvgText>
                  <SvgText x="52" y="178" textAnchor="middle" fontSize="11" fill={colors.textSecondary} fontFamily="monospace">VIEWS</SvgText>
                  <SvgText x="4" y="74" textAnchor="start" fontSize="7" fill={colors.textSecondary} fontFamily="monospace">STREET</SvgText>
                </Svg>
            </View>
          </Card>
        </View>

        {/* INDIVIDUAL SAVED SPOTS */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>SAVED SPOTS_</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          {saved.length === 0 ? (
            <Card style={{ alignItems: 'center', padding: 32 }}>
              <Heart size={32} color={colors.border} style={{ marginBottom: 12 }} />
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.textSecondary, marginBottom: 4 }}>No saved spots yet</Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 }}>Tap the heart icon on any restaurant to save it to your vault.</Text>
            </Card>
          ) : (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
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
            </Card>
          )}
        </View>

      </View>
    </ScrollView>
  );
}
