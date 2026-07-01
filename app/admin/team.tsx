import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Modal, FlatList, Platform, Alert,
} from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import {
  listAdmins,
  removeAdmin,
  inviteAdmin,
  type AdminRosterEntry,
} from '@/lib/admin';
import { isValidEmail, isValidUsername } from '@/lib/auth-validation';
import { UserPlus, X, Shield, Trash2 } from 'lucide-react-native';

type Role = 'admin' | 'editor';

function RoleBadge({ role }: { role: Role }) {
  const isAdmin = role === 'admin';
  return (
    <View style={{ backgroundColor: isAdmin ? '#7c3aed20' : '#0ea5e920', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: isAdmin ? '#a78bfa' : '#38bdf8', fontWeight: '700', fontSize: 11 }}>{role.toUpperCase()}</Text>
    </View>
  );
}

export default function AdminTeam() {
  const { colors } = useTheme();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [admins, setAdmins] = useState<AdminRosterEntry[]>([]);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>('admin');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const fetchAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listAdmins();
      setAdmins(data);
    } catch (e: any) {
      if (Platform.OS === 'web') window.alert('Error: ' + e.message);
      else Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAdmins(); }, [fetchAdmins]);

  function openInvite() {
    setEmail('');
    setUsername('');
    setRole('admin');
    setInviteError(null);
    setInviteSuccess(null);
    setInviteOpen(true);
  }

  async function submitInvite() {
    setInviteError(null);
    setInviteSuccess(null);

    if (!isValidEmail(email)) {
      setInviteError('Enter a valid email address.');
      return;
    }
    if (!isValidUsername(username)) {
      setInviteError('Username must be 3-32 characters: letters, numbers, underscore, or period.');
      return;
    }

    setInviting(true);
    try {
      const result = await inviteAdmin({ email, username, role });
      setInviteSuccess(
        result.path === 'invited_new'
          ? 'Invite sent — they’ll get an email to set their password.'
          : 'This email already has an account — sent them a link to set an admin password.',
      );
      await fetchAdmins();
    } catch (e: any) {
      setInviteError(e?.message ?? 'Failed to send invite.');
    } finally {
      setInviting(false);
    }
  }

  async function handleRemove(admin: AdminRosterEntry) {
    const confirmMessage = `Remove admin access for ${admin.email ?? admin.username ?? admin.user_id}?`;
    const confirmed = Platform.OS === 'web'
      ? window.confirm(confirmMessage)
      : await new Promise<boolean>((resolve) => {
          Alert.alert('Remove admin?', confirmMessage, [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Remove', style: 'destructive', onPress: () => resolve(true) },
          ]);
        });
    if (!confirmed) return;

    try {
      await removeAdmin(admin.user_id);
      setAdmins((prev) => prev.filter((a) => a.user_id !== admin.user_id));
    } catch (e: any) {
      if (Platform.OS === 'web') window.alert('Error: ' + e.message);
      else Alert.alert('Error', e.message);
    }
  }

  const pendingCount = admins.filter((a) => a.must_set_password).length;

  const renderAdmin = ({ item: a }: { item: AdminRosterEntry }) => {
    const isSelf = a.user_id === user?.id;
    return (
      <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Shield size={18} color={colors.textSecondary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
            {a.email ?? a.user_id.slice(0, 18) + '…'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            <RoleBadge role={a.role} />
            {a.username && (
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>@{a.username}</Text>
            )}
            {a.must_set_password && (
              <View style={{ backgroundColor: '#f59e0b20', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text style={{ color: '#f59e0b', fontWeight: '700', fontSize: 11 }}>INVITE PENDING</Text>
              </View>
            )}
          </View>
          {a.invited_by_email && (
            <Text style={{ color: colors.textSemi, fontSize: 11, marginTop: 4 }}>
              Invited by {a.invited_by_email}
            </Text>
          )}
        </View>
        {!isSelf && (
          <TouchableOpacity onPress={() => handleRemove(a)} style={{ padding: 8 }}>
            <Trash2 size={18} color="#ef4444" />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 820, alignSelf: 'center' }}>

        {/* Stats header */}
        <View style={{ flexDirection: 'row', padding: 16, gap: 10 }}>
          <View style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, alignItems: 'center' }}>
            <Text style={{ color: colors.textPrimary, fontSize: 28, fontWeight: '900' }}>{admins.length}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 }}>Total Admins</Text>
          </View>
          <View style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, alignItems: 'center' }}>
            <Text style={{ color: colors.accent, fontSize: 28, fontWeight: '900' }}>{pendingCount}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 }}>Invite Pending</Text>
          </View>
        </View>

        {/* Invite button */}
        <View style={{ paddingHorizontal: 16, marginBottom: 12 }}>
          <TouchableOpacity onPress={openInvite}
            style={{ backgroundColor: colors.textPrimary, borderRadius: 12, padding: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <UserPlus size={16} color={colors.background} />
            <Text style={{ color: colors.background, fontWeight: '800', fontSize: 14 }}>Invite Admin</Text>
          </TouchableOpacity>
        </View>

        {/* List */}
        {loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={{ color: colors.textSecondary, marginTop: 12, fontWeight: '600' }}>Loading team…</Text>
          </View>
        ) : (
          <FlatList data={admins} keyExtractor={(a) => a.user_id}
            renderItem={renderAdmin}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
            showsVerticalScrollIndicator={false} />
        )}
      </View>

      {/* ── Invite modal ────────────────────────────────────────────────────── */}
      <Modal visible={inviteOpen} animationType="slide" transparent onRequestClose={() => setInviteOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '800' }}>Invite Admin</Text>
              <TouchableOpacity onPress={() => setInviteOpen(false)} style={{ padding: 6 }}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8 }}>EMAIL</Text>
              <TextInput value={email} onChangeText={setEmail}
                autoCapitalize="none" autoCorrect={false} keyboardType="email-address" editable={!inviting}
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, marginBottom: 16 }}
                placeholder="admin@example.com" placeholderTextColor={colors.textSecondary} />

              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8 }}>USERNAME</Text>
              <TextInput value={username} onChangeText={setUsername}
                autoCapitalize="none" autoCorrect={false} editable={!inviting}
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, marginBottom: 16 }}
                placeholder="jsmith" placeholderTextColor={colors.textSecondary} />

              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8 }}>ROLE</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
                {(['admin', 'editor'] as Role[]).map((r) => {
                  const selected = role === r;
                  return (
                    <TouchableOpacity key={r} onPress={() => setRole(r)}
                      style={{ backgroundColor: selected ? colors.textPrimary : colors.surface, borderColor: colors.border, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 }}>
                      <Text style={{ color: selected ? colors.background : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>
                        {r.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {inviteError && (
                <Text style={{ color: '#ef4444', fontSize: 13, marginBottom: 12 }}>{inviteError}</Text>
              )}
              {inviteSuccess && (
                <Text style={{ color: '#22c55e', fontSize: 13, marginBottom: 12 }}>{inviteSuccess}</Text>
              )}

              <TouchableOpacity onPress={submitInvite} disabled={inviting || !email || !username}
                style={{ backgroundColor: colors.textPrimary, borderRadius: 12, padding: 14, alignItems: 'center', opacity: inviting || !email || !username ? 0.6 : 1 }}>
                {inviting ? <ActivityIndicator color={colors.background} /> : (
                  <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>Send Invite</Text>
                )}
              </TouchableOpacity>
              <Text style={{ color: colors.textSemi, fontSize: 12, marginTop: 12 }}>
                Re-inviting the same email resends the setup link — useful if it expired.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
