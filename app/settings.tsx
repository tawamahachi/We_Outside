import { View, Text, ScrollView, Pressable, Platform, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, LogIn, LogOut, Trash2, Info, User } from 'lucide-react-native';
import Constants from 'expo-constants';
import { useAuth } from '@/context/AuthContext';
import { clearSaved } from '@/lib/favourites';
import { useTheme } from '@/context/ThemeContext';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function SettingsScreen() {
  const { colors, isDark, mode, setMode } = useTheme();
  const router = useRouter();
  const { user, authLoading, signInWithGoogle, signOut } = useAuth();

  const version = Constants.expoConfig?.version ?? '1.0.0';

  function handleClearSaved() {
    Alert.alert(
      'Clear Saved Spots?',
      'This will remove all your saved restaurants. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            await clearSaved();
            Alert.alert('Done', 'Saved spots cleared.');
          },
        },
      ]
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 80 }}
    >
      {/* Header */}
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16,
        borderBottomWidth: 1, borderBottomColor: colors.border,
      }}>
        <Pressable
          onPress={() => router.back()}
          style={{ borderWidth: 1, borderColor: colors.border, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <ArrowLeft size={16} color={colors.textPrimary} />
        </Pressable>
        <View>
          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 3 }}>// config</Text>
          <Text style={{ fontFamily: mono, fontSize: 20, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 3 }}>SETTINGS_</Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 24, gap: 24 }}>

        {/* [01] ACCOUNT */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[01]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>ACCOUNT</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: colors.border }}>
            {user ? (
              <>
                <View style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <User size={14} color={colors.textPrimary} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary }} numberOfLines={1}>
                        {(user.user_metadata?.full_name ?? 'USER').toUpperCase()}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginTop: 2 }} numberOfLines={1}>
                        {user.email}
                      </Text>
                    </View>
                  </View>
                </View>
                <Pressable
                  onPress={signOut}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
                >
                  <LogOut size={14} color={colors.textPrimary} />
                  <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary, letterSpacing: 2, flex: 1 }}>SIGN OUT</Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                onPress={signInWithGoogle}
                disabled={authLoading}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
              >
                <LogIn size={14} color={colors.textPrimary} />
                <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary, letterSpacing: 2, flex: 1 }}>
                  {authLoading ? 'SIGNING IN...' : 'SIGN IN WITH GOOGLE'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* [02] APP INFO */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[02]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>APP INFO</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: colors.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#1a1a1a' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Info size={12} color={colors.textSecondary} />
                <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textSecondary, letterSpacing: 1 }}>VERSION</Text>
              </View>
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{version}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#1a1a1a' }}>
              <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textSecondary, letterSpacing: 1 }}>PLATFORM</Text>
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{Platform.OS.toUpperCase()}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 }}>
              <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textSecondary, letterSpacing: 1 }}>DATA</Text>
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>HARARE, ZW</Text>
            </View>
          </View>
        </View>

        {/* [03] DATA */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[03]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>DATA</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: colors.border }}>
            <Pressable
              onPress={handleClearSaved}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
            >
              <Trash2 size={14} color={colors.textPrimary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary, letterSpacing: 2 }}>CLEAR SAVED SPOTS</Text>
                <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, marginTop: 2 }}>REMOVES ALL BOOKMARKED RESTAURANTS</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* [04] THEME */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[04]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>THEME</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: colors.border, flexDirection: 'row' }}>
            {['light', 'dark', 'system'].map((m) => {
              const active = mode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMode(m as any)}
                  style={{
                    flex: 1,
                    paddingVertical: 14,
                    alignItems: 'center',
                    backgroundColor: active ? colors.primary : 'transparent',
                    borderRightWidth: m !== 'system' ? 1 : 0,
                    borderRightColor: colors.border
                  }}
                >
                  <Text style={{
                    fontFamily: mono,
                    fontSize: 10,
                    fontWeight: '900',
                    textTransform: 'uppercase',
                    letterSpacing: 2,
                    color: active ? colors.background : colors.textPrimary
                  }}>
                    {m}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

      </View>
    </ScrollView>
  );
}
