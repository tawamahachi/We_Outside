import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  Modal, FlatList, Platform, Alert,
} from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { serif, sans } from '@/lib/design';
import {
  AdminCard, AdminColumn, Badge, Btn, Chip, Field, LoadingState,
  PageHeader, StatCard, useAdminTheme,
} from '@/components/admin/ui';
import {
  listAdmins,
  removeAdmin,
  inviteAdmin,
  type AdminRosterEntry,
} from '@/lib/admin';
import { isValidEmail, isValidUsername } from '@/lib/auth-validation';
import { UserPlus, X, Shield, Trash2 } from 'lucide-react-native';

type Role = 'admin' | 'editor';

export default function AdminTeam() {
  const { colors } = useTheme();
  const admin = useAdminTheme();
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

  async function handleRemove(adminEntry: AdminRosterEntry) {
    const confirmMessage = `Remove admin access for ${adminEntry.email ?? adminEntry.username ?? adminEntry.user_id}?`;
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
      await removeAdmin(adminEntry.user_id);
      setAdmins((prev) => prev.filter((a) => a.user_id !== adminEntry.user_id));
    } catch (e: any) {
      if (Platform.OS === 'web') window.alert('Error: ' + e.message);
      else Alert.alert('Error', e.message);
    }
  }

  const pendingCount = admins.filter((a) => a.must_set_password).length;

  const renderAdmin = ({ item: a }: { item: AdminRosterEntry }) => {
    const isSelf = a.user_id === user?.id;
    return (
      <AdminCard style={{ padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: admin.greenSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Shield size={18} color={admin.green} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: sans, color: colors.textPrimary, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
            {a.email ?? a.user_id.slice(0, 18) + '…'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Badge label={a.role} tone={a.role === 'admin' ? 'green' : 'info'} />
            {a.username && (
              <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12 }}>@{a.username}</Text>
            )}
            {a.must_set_password && <Badge label="Invite pending" tone="warn" />}
          </View>
          {a.invited_by_email && (
            <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 11, marginTop: 4 }}>
              Invited by {a.invited_by_email}
            </Text>
          )}
        </View>
        {!isSelf && (
          <TouchableOpacity onPress={() => handleRemove(a)} style={{ padding: 8 }}>
            <Trash2 size={18} color={admin.danger} />
          </TouchableOpacity>
        )}
      </AdminCard>
    );
  };

  if (loading) return <LoadingState label="Loading team…" />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AdminColumn>
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <PageHeader
            title="Team"
            subtitle="Who can sign in to the Operator Portal."
            right={
              <Btn
                label="Invite"
                small
                onPress={openInvite}
                icon={<UserPlus size={15} color="#FBFAF5" />}
              />
            }
          />

          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <StatCard label="Total admins" value={String(admins.length)} style={{ minWidth: 0 }} />
            <StatCard
              label="Invite pending"
              value={String(pendingCount)}
              color={pendingCount > 0 ? admin.warn : undefined}
              style={{ minWidth: 0 }}
            />
          </View>
        </View>

        <FlatList
          data={admins}
          keyExtractor={(a) => a.user_id}
          renderItem={renderAdmin}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        />
      </AdminColumn>

      {/* ── Invite modal ────────────────────────────────────────────────────── */}
      <Modal visible={inviteOpen} animationType="slide" transparent onRequestClose={() => setInviteOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(30, 22, 15, 0.5)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '90%', width: '100%', maxWidth: 560, alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 19, fontWeight: '700' }}>Invite admin</Text>
              <TouchableOpacity onPress={() => setInviteOpen(false)} style={{ padding: 6 }}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                editable={!inviting}
                placeholder="admin@example.com"
                containerStyle={{ marginBottom: 16 }}
              />
              <Field
                label="Username"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!inviting}
                placeholder="jsmith"
                containerStyle={{ marginBottom: 16 }}
              />

              <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginBottom: 8, textTransform: 'uppercase' }}>
                Role
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
                {(['admin', 'editor'] as Role[]).map((r) => (
                  <Chip key={r} label={r.toUpperCase()} active={role === r} onPress={() => setRole(r)} />
                ))}
              </View>

              {inviteError && (
                <Text style={{ fontFamily: sans, color: admin.danger, fontSize: 13, marginBottom: 12 }}>{inviteError}</Text>
              )}
              {inviteSuccess && (
                <Text style={{ fontFamily: sans, color: admin.ok, fontSize: 13, marginBottom: 12 }}>{inviteSuccess}</Text>
              )}

              <Btn
                label="Send invite"
                onPress={submitInvite}
                loading={inviting}
                disabled={!email || !username}
              />
              <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12, marginTop: 12 }}>
                Re-inviting the same email resends the setup link — useful if it expired.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
