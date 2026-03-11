import { View, Text, ScrollView, Pressable, Platform, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, LogIn, LogOut, Trash2, Info, User } from 'lucide-react-native';
import Constants from 'expo-constants';
import { useAuth } from '@/context/AuthContext';
import { clearSaved } from '@/lib/favourites';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function SettingsScreen() {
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
      style={{ flex: 1, backgroundColor: '#000' }}
      contentContainerStyle={{ paddingBottom: 80 }}
    >
      {/* Header */}
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16,
        borderBottomWidth: 1, borderBottomColor: '#222',
      }}>
        <Pressable
          onPress={() => router.back()}
          style={{ borderWidth: 1, borderColor: '#333', width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <ArrowLeft size={16} color="#FFF" />
        </Pressable>
        <View>
          <Text style={{ fontFamily: mono, fontSize: 9, color: '#555', letterSpacing: 3 }}>// config</Text>
          <Text style={{ fontFamily: mono, fontSize: 20, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 3 }}>SETTINGS_</Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 24, gap: 24 }}>

        {/* [01] ACCOUNT */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>[01]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>ACCOUNT</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: '#222' }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: '#333' }}>
            {user ? (
              <>
                <View style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: '#222' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <User size={14} color="#FFF" />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFF' }} numberOfLines={1}>
                        {(user.user_metadata?.full_name ?? 'USER').toUpperCase()}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', marginTop: 2 }} numberOfLines={1}>
                        {user.email}
                      </Text>
                    </View>
                  </View>
                </View>
                <Pressable
                  onPress={signOut}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
                >
                  <LogOut size={14} color="#FFF" />
                  <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFF', letterSpacing: 2, flex: 1 }}>SIGN OUT</Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                onPress={signInWithGoogle}
                disabled={authLoading}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
              >
                <LogIn size={14} color="#FFF" />
                <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFF', letterSpacing: 2, flex: 1 }}>
                  {authLoading ? 'SIGNING IN...' : 'SIGN IN WITH GOOGLE'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* [02] APP INFO */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>[02]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>APP INFO</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: '#222' }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: '#333' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#1a1a1a' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Info size={12} color="#666" />
                <Text style={{ fontFamily: mono, fontSize: 12, color: '#999', letterSpacing: 1 }}>VERSION</Text>
              </View>
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFF' }}>{version}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#1a1a1a' }}>
              <Text style={{ fontFamily: mono, fontSize: 12, color: '#999', letterSpacing: 1 }}>PLATFORM</Text>
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFF' }}>{Platform.OS.toUpperCase()}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 }}>
              <Text style={{ fontFamily: mono, fontSize: 12, color: '#999', letterSpacing: 1 }}>DATA</Text>
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFF' }}>HARARE, ZW</Text>
            </View>
          </View>
        </View>

        {/* [03] DATA */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 2 }}>[03]</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 2 }}>DATA</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: '#222' }} />
          </View>

          <View style={{ borderWidth: 1, borderColor: '#333' }}>
            <Pressable
              onPress={handleClearSaved}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
            >
              <Trash2 size={14} color="#FFF" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFF', letterSpacing: 2 }}>CLEAR SAVED SPOTS</Text>
                <Text style={{ fontFamily: mono, fontSize: 9, color: '#555', marginTop: 2 }}>REMOVES ALL BOOKMARKED RESTAURANTS</Text>
              </View>
            </Pressable>
          </View>
        </View>

      </View>
    </ScrollView>
  );
}
