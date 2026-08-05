import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  Modal, FlatList, Platform, Alert,
} from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { serif, sans } from '@/lib/design';
import {
  AdminCard, AdminColumn, Badge, Btn, Chip, Field, LoadingState,
  PageHeader, StatCard, useAdminTheme,
} from '@/components/admin/ui';
import {
  listAdmins,
  removeAdmin,
  setAdminRole,
  grantAdmin,
  type AdminRosterEntry,
} from '@/lib/admin';
import { isValidEmail } from '@/lib/auth-validation';
import { UserPlus, X, Shield, Trash2 } from 'lucide-react-native';

type Role = 'admin' | 'editor';

export default function AdminTeam() {
  const { colors } = useAdminTheme();
  const admin = useAdminTheme();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [admins, setAdmins] = useState<AdminRosterEntry[]>([]);
  /** user_id whose role is mid-flight, so the row spins and the rest lock. */
  const [changingRole, setChangingRole] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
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

    setInviting(true);
    try {
      const result = await grantAdmin({ email, role });
      setInviteSuccess(
        result.path === 'granted_new'
          ? 'Admin added — we emailed them a link to the portal. They sign in with a code, same as the app.'
          : 'This email already has an account — it now has admin access, and we emailed them about it.',
      );
      await fetchAdmins();
    } catch (e: any) {
      setInviteError(e?.message ?? 'Failed to add admin.');
    } finally {
      setInviting(false);
    }
  }

  async function handleRemove(adminEntry: AdminRosterEntry) {
    const confirmMessage = `Remove admin access for ${adminEntry.email ?? adminEntry.user_id}?`;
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

  async function handleToggleRole(adminEntry: AdminRosterEntry) {
    const next: Role = adminEntry.role === 'admin' ? 'editor' : 'admin';
    setChangingRole(adminEntry.user_id);
    try {
      await setAdminRole(adminEntry.user_id, next);
      setAdmins((prev) =>
        prev.map((a) => (a.user_id === adminEntry.user_id ? { ...a, role: next } : a)),
      );
    } catch (e: any) {
      if (Platform.OS === 'web') window.alert('Error: ' + e.message);
      else Alert.alert('Error', e.message);
    } finally {
      setChangingRole(null);
    }
  }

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
          </View>
          {a.invited_by_email && (
            <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 11, marginTop: 4 }}>
              Invited by {a.invited_by_email}
            </Text>
          )}
        </View>
        {/* Your own row has no controls: the server refuses self role changes
            and self-removal, since either would lock you out of this tab. */}
        {!isSelf && (
          <>
            <Btn
              label={a.role === 'admin' ? 'Make editor' : 'Make admin'}
              kind="ghost"
              small
              loading={changingRole === a.user_id}
              disabled={changingRole !== null}
              onPress={() => handleToggleRole(a)}
            />
            <TouchableOpacity onPress={() => handleRemove(a)} style={{ padding: 8 }}>
              <Trash2 size={18} color={admin.danger} />
            </TouchableOpacity>
          </>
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
                label="Add admin"
                small
                onPress={openInvite}
                icon={<UserPlus size={15} color="#0B100D" />}
              />
            }
          />

          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <StatCard label="Total admins" value={String(admins.length)} style={{ minWidth: 0 }} />
            <StatCard
              label="Editors"
              value={String(admins.filter((a) => a.role === 'editor').length)}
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
              <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 19, fontWeight: '700' }}>Add admin</Text>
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
                label="Grant access"
                onPress={submitInvite}
                loading={inviting}
                disabled={!email}
              />
              <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12, marginTop: 12 }}>
                No password is created — they sign in at the portal with a 6-digit
                email code, exactly like the app. Submitting the same email again
                changes their role and resends the notice.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
