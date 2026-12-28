/**
 * V101 Users, Roles & Permissions Screen (`app/(app)/permissions.tsx`).
 * Live mode:
 * - Admin: Manage custom roles & the 6 access levels per module (`PUT /roles/:id/permissions`),
 *   create users (`POST /employees` with optional password when `passwordLoginEnabled`),
 *   change role/status/access, invite, and revoke sessions.
 * - Member / Manager: View own role & server module grants + Admin contact options.
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { isValidEmail, isValidPhone } from '../../src/utils/validation';
import { Colors, FontFamily, Radius } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  openExternalPhone,
  openExternalWhatsApp,
} from '../../src/components/v101/V101UI';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import {
  SIX_ACCESS_LEVELS,
  classifyGrantLevel,
  createEmployeeUser,
  createRole,
  getPermissionCatalog,
  getRolePermissions,
  grantForAccessLevel,
  inviteEmployee,
  listOfficesAdmin,
  listRoles,
  listUsers,
  renameRole,
  revokeEmployeeSessions,
  saveRolePermissions,
  updateEmployeeAccess,
  updateEmployeeProfile,
  updateEmployeeStatus,
  type AccessLevelKey,
  type ServerRole,
  type ServerUserRow,
} from '../../src/services/admin';
import { getAuthConfig, type ModulePermission } from '../../src/services/auth';
import { listEmployees } from '../../src/services/tasks';
import { V101_PEOPLE, personForRole } from '../../src/v101/store';
import { PX_META } from './people';

const MPERM: Array<[string, number, number, number]> = [
  ['Leads in their own name', 1, 1, 1],
  ['Leads of the team or region · reassign', 0, 1, 1],
  ['Approve stage Won', 0, 1, 1],
  ['Estimate, share, proposal', 1, 1, 1],
  ['Vendors and quotations · compare', 1, 1, 1],
  ['Approve vendor · put on hold', 0, 1, 1],
  ['Site check-in · activities · photos', 1, 1, 1],
  ['Approve leave and appeals', 0, 1, 1],
  ['Priority parameters · masters', 0, 0, 1],
  ['Vendor bank details · blacklist', 0, 0, 1],
  ['Reporting timings · roles · audit log', 0, 0, 1],
];

type AdminPermsTab = 'roles' | 'users' | 'mine';

export default function PermissionsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewPermissionsScreen /> : <ServerPermissionsScreen />;
}

function ServerPermissionsScreen() {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const refreshCurrentUser = useAuthStore(s => s.refreshCurrentUser);
  const queryClient = useQueryClient();

  const roleKey = user?.role.key || 'MEMBER';
  const roleName = user?.role.name || 'Member';
  const isAdmin = roleKey.toUpperCase() === 'ADMIN';

  const [tab, setTab] = useState<AdminPermsTab>(isAdmin ? 'roles' : 'mine');
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftGrants, setDraftGrants] = useState<Record<string, ModulePermission>>({});
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [savingMatrix, setSavingMatrix] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uRoleId, setURoleId] = useState('');
  const [uOfficeId, setUOfficeId] = useState('');
  const [uManagerId, setUManagerId] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [userPicker, setUserPicker] = useState<'role' | 'office' | 'manager' | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  const [editingUser, setEditingUser] = useState<ServerUserRow | null>(null);
  const [editUserRoleId, setEditUserRoleId] = useState('');

  const adminQuery = useQuery({
    queryKey: ['admin-permissions', user?.id],
    queryFn: async ({ signal }) => {
      const [roles, catalog, users, offices, employeesRes, authCfg] = await Promise.all([
        listRoles(signal),
        getPermissionCatalog(signal),
        listUsers(signal),
        listOfficesAdmin(signal).catch(() => []),
        listEmployees(signal).catch(() => ({ data: [], meta: { total: 0 } })),
        getAuthConfig(signal),
      ]);
      return {
        roles,
        catalog,
        users,
        offices,
        employees: employeesRes.data || [],
        passwordLoginEnabled: authCfg?.data?.passwordLoginEnabled === true,
      };
    },
    enabled: !!user?.id && isAdmin,
  });

  const roles = adminQuery.data?.roles || [];
  const activeRole: ServerRole | undefined = useMemo(
    () => roles.find(r => r.id === selectedRoleId) || roles.find(r => r.code !== 'Admin') || roles[0],
    [roles, selectedRoleId],
  );

  const rolePermsQuery = useQuery({
    queryKey: ['role-permissions', activeRole?.id],
    queryFn: ({ signal }) => getRolePermissions(activeRole!.id, signal),
    enabled: !!user?.id && isAdmin && !!activeRole?.id,
  });

  React.useEffect(() => {
    if (!rolePermsQuery.data || !activeRole) return;
    const map: Record<string, ModulePermission> = {};
    for (const mod of adminQuery.data?.catalog?.modules || []) {
      const found = rolePermsQuery.data.find(g => g.moduleCode === mod);
      map[mod] = found || { moduleCode: mod, scope: 'none', actions: [] };
    }
    setDraftGrants(map);
  }, [rolePermsQuery.data, activeRole, adminQuery.data?.catalog?.modules]);

  const users = adminQuery.data?.users || [];
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(u =>
      `${u.fullName} ${u.email} ${u.roleName || u.roleCode || ''} ${u.officeName || ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [users, userSearch]);

  function setModuleLevel(mod: string, levelKey: AccessLevelKey) {
    setDraftGrants(cur => ({
      ...cur,
      [mod]: grantForAccessLevel(mod, levelKey, adminQuery.data?.catalog?.actions),
    }));
  }

  async function handleSaveMatrix() {
    if (!activeRole) return;
    setSavingMatrix(true);
    try {
      const payload = Object.values(draftGrants);
      await saveRolePermissions(activeRole.id, activeRole.version, payload);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-permissions'] }),
        queryClient.invalidateQueries({ queryKey: ['role-permissions', activeRole.id] }),
        refreshCurrentUser(),
      ]);
      Alert.alert('Saved', `Updated permissions for role "${activeRole.name}".`);
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to save permissions.');
    } finally {
      setSavingMatrix(false);
    }
  }

  async function handleCreateRole() {
    if (!newRoleName.trim()) {
      Alert.alert('Role name required', 'Enter a name for the custom role.');
      return;
    }
    try {
      const created = await createRole({ name: newRoleName.trim() });
      setNewRoleName('');
      setNewRoleOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-permissions'] });
      setSelectedRoleId(created.id);
      Alert.alert('Created', `Custom role "${created.name}" created. Set its module levels below.`);
    } catch (e) {
      Alert.alert('Could not create role', e instanceof Error ? e.message : 'Please try again.');
    }
  }

  async function handleRenameRole() {
    if (!activeRole || !renameValue.trim()) return;
    try {
      await renameRole(activeRole.id, activeRole.version, { name: renameValue.trim() });
      setRenameOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-permissions'] });
    } catch (e) {
      Alert.alert('Rename failed', e instanceof Error ? e.message : 'Could not rename role.');
    }
  }

  React.useEffect(() => {
    if (!uOfficeId && adminQuery.data?.offices?.length) {
      setUOfficeId(adminQuery.data.offices[0].id);
    }
  }, [uOfficeId, adminQuery.data?.offices]);

  async function handleCreateUser() {
    if (!uName.trim() || !uEmail.trim() || !uRoleId || !uOfficeId) {
      Alert.alert('Missing fields', 'Full name, work email, role, and office are required.');
      return;
    }
    if (!isValidEmail(uEmail)) {
      Alert.alert('Invalid email', 'Enter a valid work email address.');
      return;
    }
    if (uPhone.trim() && !isValidPhone(uPhone)) {
      Alert.alert('Invalid phone', 'Enter a valid 10-digit mobile number.');
      return;
    }
    if (uPassword && uPassword.length < 8) {
      Alert.alert('Password too short', 'Password must be at least 8 characters.');
      return;
    }
    setSavingUser(true);
    try {
      await createEmployeeUser({
        fullName: uName.trim(),
        workEmail: uEmail.trim(),
        phone: uPhone.trim() || undefined,
        roleId: uRoleId,
        officeId: uOfficeId,
        reportingManagerId: uManagerId || undefined,
        password: adminQuery.data?.passwordLoginEnabled && uPassword ? uPassword : undefined,
      });
      setAddUserOpen(false);
      setUName('');
      setUEmail('');
      setUPhone('');
      setUPassword('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-permissions'] }),
        queryClient.invalidateQueries({ queryKey: ['people'] }),
        queryClient.invalidateQueries({ queryKey: ['employees'] }),
      ]);
      Alert.alert('User created', 'Employee & Grid account added.');
    } catch (e) {
      Alert.alert('Could not add user', e instanceof Error ? e.message : 'Please check email domain and fields.');
    } finally {
      setSavingUser(false);
    }
  }

  async function handleUpdateUserRole(target: ServerUserRow, nextRoleId: string) {
    const empId = target.employeeId || target.id;
    try {
      await updateEmployeeProfile(empId, Number(target.version ?? 1), { roleId: nextRoleId });
      await queryClient.invalidateQueries({ queryKey: ['admin-permissions'] });
      setEditingUser(null);
      Alert.alert('Updated', `${target.fullName}'s role was updated.`);
    } catch (e) {
      Alert.alert('Role update failed', e instanceof Error ? e.message : 'Unable to update role.');
    }
  }

  async function handleToggleUserStatus(target: ServerUserRow) {
    const empId = target.employeeId || target.id;
    const nextActive = !(target.active !== false && target.accountActive !== false);
    try {
      if (target.employeeId && target.version != null) {
        await updateEmployeeStatus(target.employeeId, nextActive, target.version);
      } else {
        await updateEmployeeAccess(empId, {
          active: nextActive,
          roleId: target.roleId || roles[0]?.id || '',
          version: Number(target.version ?? 1),
        });
      }
      await queryClient.invalidateQueries({ queryKey: ['admin-permissions'] });
      setEditingUser(null);
      Alert.alert('Saved', `${target.fullName} is now ${nextActive ? 'active' : 'inactive'}.`);
    } catch (e) {
      Alert.alert('Status update failed', e instanceof Error ? e.message : 'Unable to update access.');
    }
  }

  const modules = adminQuery.data?.catalog?.modules || [];
  const isLockedAdminRole =
    String(activeRole?.code || activeRole?.name || '').toLowerCase() === 'admin';

  return (
    <View style={styles.screen}>
      <V101Header
        title={isAdmin ? 'Users & permissions' : 'Permissions'}
        showBack
        onBack={() => router.back()}
        showBell={false}
        showAvatar={false}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          isAdmin ? (
            <RefreshControl
              refreshing={adminQuery.isRefetching}
              onRefresh={() => void adminQuery.refetch()}
              tintColor={Colors.primary}
            />
          ) : undefined
        }
      >
        <BreadcrumbBar parts={['More', isAdmin ? 'Users & permissions' : 'Permissions']} />

        {isAdmin ? (
          <View style={{ marginBottom: 10 }}>
            <SegmentedTabs<AdminPermsTab>
              small
              value={tab}
              onChange={setTab}
              options={[
                { key: 'roles', label: 'Roles & Matrix' },
                { key: 'users', label: `Users (${users.length})` },
                { key: 'mine', label: 'My Role' },
              ]}
            />
          </View>
        ) : null}

        {isAdmin && tab === 'roles' ? (
          <>
            <Text style={styles.sub}>
              Assign one of 6 access levels per module. Pages set to "No access" are hidden automatically from that role on web and phone.
            </Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {roles.map(r => (
                <FilterChip
                  key={r.id}
                  label={r.name}
                  active={activeRole?.id === r.id}
                  onPress={() => setSelectedRoleId(r.id)}
                />
              ))}
              <FilterChip
                label="+ New role"
                icon="plus"
                onPress={() => setNewRoleOpen(true)}
              />
            </ScrollView>

            {adminQuery.isPending || rolePermsQuery.isPending ? (
              <V101Card><ActivityIndicator color={Colors.primary} /></V101Card>
            ) : activeRole ? (
              <>
                <V101Card highlight>
                  <View style={styles.userRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{activeRole.name}</Text>
                      <Text style={styles.sub}>
                        {isLockedAdminRole
                          ? 'Built-in Admin keeps full access across all modules.'
                          : `${activeRole.isSystem ? 'System role' : 'Custom role'} · Version ${activeRole.version}`}
                      </Text>
                    </View>
                    {!activeRole.isSystem ? (
                      <PrimaryButton
                        small
                        variant="outline"
                        label="Rename"
                        onPress={() => {
                          setRenameValue(activeRole.name);
                          setRenameOpen(true);
                        }}
                      />
                    ) : null}
                  </View>
                </V101Card>

                <SectionLabel>Six access levels per page</SectionLabel>
                {modules.map(mod => {
                  const curLevel = isLockedAdminRole ? 'all_full' : classifyGrantLevel(draftGrants[mod]);
                  return (
                    <V101Card key={mod} style={{ paddingVertical: 10 }}>
                      <View style={styles.userRow}>
                        <Text style={[styles.name, { flex: 1, textTransform: 'capitalize' }]}>
                          {mod.replace(/-/g, ' ')}
                        </Text>
                        <TagPill
                          label={SIX_ACCESS_LEVELS.find(l => l.key === curLevel)?.label || 'No access'}
                          tone={curLevel === 'none' ? 'gry' : curLevel === 'all_full' ? 'grn' : 'gld'}
                        />
                      </View>
                      {!isLockedAdminRole ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 8 }}>
                          {SIX_ACCESS_LEVELS.map(lvl => (
                            <FilterChip
                              key={lvl.key}
                              label={lvl.short}
                              active={curLevel === lvl.key}
                              onPress={() => setModuleLevel(mod, lvl.key)}
                            />
                          ))}
                        </ScrollView>
                      ) : null}
                    </V101Card>
                  );
                })}

                {!isLockedAdminRole ? (
                  <PrimaryButton
                    icon="check"
                    label={savingMatrix ? 'Saving matrix…' : `Save permissions for ${activeRole.name}`}
                    disabled={savingMatrix}
                    onPress={() => void handleSaveMatrix()}
                    style={{ marginTop: 8 }}
                  />
                ) : null}
              </>
            ) : null}
          </>
        ) : isAdmin && tab === 'users' ? (
          <>
            <SearchBar value={userSearch} onChangeText={setUserSearch} placeholder="Search name, email, role, office…" />
            <PrimaryButton
              icon="user-plus"
              label="Add user / employee"
              small
              onPress={() => {
                if (!uRoleId && roles.length) {
                  const memberRole = roles.find(r => (r.code || '').toLowerCase() === 'member') || roles[0];
                  setURoleId(memberRole.id);
                }
                setAddUserOpen(true);
              }}
              style={{ marginBottom: 10 }}
            />

            {filteredUsers.map(u => {
              const isAct = u.active !== false && u.accountActive !== false;
              return (
                <Pressable
                  key={u.id}
                  onPress={() => {
                    setEditingUser(u);
                    setEditUserRoleId(u.roleId || '');
                  }}
                >
                  <V101Card>
                    <View style={styles.userRow}>
                      <AvatarCircle name={u.fullName} size={34} color={isAct ? Colors.primary : Colors.textLight} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{u.fullName}</Text>
                        <Text style={styles.sub}>{`${u.email}${u.officeName ? ` · ${u.officeName}` : ''}`}</Text>
                      </View>
                      <TagPill label={u.roleName || u.roleCode || 'Member'} tone={isAct ? 'grn' : 'gry'} />
                    </View>
                  </V101Card>
                </Pressable>
              );
            })}
          </>
        ) : (
          <>
            <V101Card highlight>
              <View style={styles.userRow}>
                <AvatarCircle name={user?.displayName || ''} size={38} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{user?.displayName || 'Signed-in user'}</Text>
                  <Text style={styles.sub}>{`Role · ${roleName}${user?.email ? ` · ${user.email}` : ''}`}</Text>
                </View>
                <TagPill label={roleName} tone={isAdmin ? 'ter' : roleKey === 'MANAGER' ? 'gld' : 'grn'} />
              </View>
            </V101Card>

            <SectionLabel>Module access from server</SectionLabel>
            <V101Card style={{ paddingVertical: 4 }}>
              {isAdmin ? (
                <View style={[styles.permRow, { borderBottomWidth: 0 }]}>
                  <Feather name="check" size={16} color={Colors.primary} />
                  <Text style={styles.permText}>Full administrator access across all modules, masters, roles, and settings.</Text>
                </View>
              ) : permissions.length === 0 ? (
                <View style={[styles.permRow, { borderBottomWidth: 0 }]}>
                  <Feather name="info" size={16} color={Colors.textMuted} />
                  <Text style={[styles.permText, { color: Colors.textMuted }]}>
                    No explicit module grants were assigned to this role. Contact your administrator to enable module access.
                  </Text>
                </View>
              ) : (
                permissions.map((grant, idx) => (
                  <View
                    key={grant.moduleCode}
                    style={[styles.permRow, idx === permissions.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <Feather
                      name={grant.scope === 'none' || grant.actions.length === 0 ? 'x' : 'check'}
                      size={16}
                      color={grant.scope === 'none' || grant.actions.length === 0 ? Colors.textLight : Colors.primary}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.permText}>{grant.moduleCode.replace(/-/g, ' ')}</Text>
                      <Text style={styles.sub}>
                        {`Scope: ${grant.scope} · Actions: ${grant.actions.length ? grant.actions.join(', ') : 'none'}`}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </V101Card>
          </>
        )}
      </ScrollView>

      {isAdmin && tab === 'users' ? (
        <FloatingFab
          onPress={() => {
            if (!uRoleId && roles.length) {
              const memberRole = roles.find(r => (r.code || '').toLowerCase() === 'member') || roles[0];
              setURoleId(memberRole.id);
            }
            setAddUserOpen(true);
          }}
        />
      ) : null}

      {/* Create Custom Role Modal */}
      <Modal visible={newRoleOpen} transparent animationType="fade" onRequestClose={() => setNewRoleOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setNewRoleOpen(false)}>
          <Pressable style={styles.dialog} onPress={e => e.stopPropagation()}>
            <Text style={styles.modalTitle}>New custom role</Text>
            <Text style={styles.sub}>Create a role and assign module access levels.</Text>
            <TextInput
              style={styles.input}
              value={newRoleName}
              onChangeText={setNewRoleName}
              placeholder="e.g. Regional coordinator"
              placeholderTextColor={Colors.textLight}
              autoFocus
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton small variant="outline" label="Cancel" onPress={() => setNewRoleOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton small label="Create role" onPress={() => void handleCreateRole()} style={{ flex: 1 }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Rename Role Modal */}
      <Modal visible={renameOpen} transparent animationType="fade" onRequestClose={() => setRenameOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setRenameOpen(false)}>
          <Pressable style={styles.dialog} onPress={e => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Rename role</Text>
            <TextInput style={styles.input} value={renameValue} onChangeText={setRenameValue} autoFocus />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton small variant="outline" label="Cancel" onPress={() => setRenameOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton small label="Save name" onPress={() => void handleRenameRole()} style={{ flex: 1 }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Add User Modal */}
      <Modal visible={addUserOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAddUserOpen(false)}>
        <View style={styles.screen}>
          <V101Header title="Add user" showBack onBack={() => setAddUserOpen(false)} showBell={false} showAvatar={false} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.lbl}>FULL NAME *</Text>
            <TextInput style={styles.input} value={uName} onChangeText={setUName} placeholder="e.g. Priya Sharma" />

            <Text style={styles.lbl}>WORK EMAIL *</Text>
            <TextInput
              style={styles.input}
              value={uEmail}
              onChangeText={setUEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="name@clearenergy.ai"
            />

            <Text style={styles.lbl}>PHONE</Text>
            <TextInput style={styles.input} value={uPhone} onChangeText={setUPhone} keyboardType="phone-pad" placeholder="+91 98..." />

            <Text style={styles.lbl}>ROLE *</Text>
            <Pressable style={styles.pickerBtn} onPress={() => setUserPicker('role')}>
              <Text style={styles.pickerTxt}>{roles.find(r => r.id === uRoleId)?.name || 'Select role'}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>OFFICE *</Text>
            <Pressable style={styles.pickerBtn} onPress={() => setUserPicker('office')}>
              <Text style={styles.pickerTxt}>{(adminQuery.data?.offices || []).find(o => o.id === uOfficeId)?.name || 'Select office'}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>REPORTING MANAGER</Text>
            <Pressable style={styles.pickerBtn} onPress={() => setUserPicker('manager')}>
              <Text style={styles.pickerTxt}>{(adminQuery.data?.employees || []).find(e => e.id === uManagerId)?.fullName || 'None'}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>

            {adminQuery.data?.passwordLoginEnabled ? (
              <>
                <Text style={styles.lbl}>INITIAL PASSWORD (OPTIONAL, MIN 8 CHARS)</Text>
                <TextInput
                  style={styles.input}
                  secureTextEntry
                  value={uPassword}
                  onChangeText={setUPassword}
                  placeholder="Leave blank to invite via Zoho SSO"
                />
              </>
            ) : null}

            <PrimaryButton
              icon="check"
              label={savingUser ? 'Creating…' : 'Create user'}
              disabled={savingUser}
              onPress={() => void handleCreateUser()}
              style={{ marginTop: 12 }}
            />
          </ScrollView>
        </View>

        <PickerSheet
          visible={userPicker === 'role'}
          title="Select role"
          selected={uRoleId}
          options={roles.map(r => ({ value: r.id, label: r.name }))}
          onSelect={setURoleId}
          onClose={() => setUserPicker(null)}
        />
        <PickerSheet
          visible={userPicker === 'office'}
          title="Select office *"
          selected={uOfficeId}
          options={(adminQuery.data?.offices || []).map(o => ({ value: o.id, label: o.name }))}
          onSelect={setUOfficeId}
          onClose={() => setUserPicker(null)}
        />
        <PickerSheet
          visible={userPicker === 'manager'}
          title="Select reporting manager"
          selected={uManagerId}
          options={[{ value: '', label: 'None' }, ...(adminQuery.data?.employees || []).map(e => ({ value: e.id, label: e.fullName }))]}
          onSelect={setUManagerId}
          onClose={() => setUserPicker(null)}
        />
      </Modal>

      {/* Edit Existing User Modal */}
      <Modal visible={!!editingUser} transparent animationType="slide" onRequestClose={() => setEditingUser(null)}>
        {editingUser ? (
          <Pressable style={styles.backdrop} onPress={() => setEditingUser(null)}>
            <Pressable style={styles.sheet} onPress={e => e.stopPropagation()}>
              <Text style={styles.modalTitle}>{editingUser.fullName}</Text>
              <Text style={styles.sub}>{editingUser.email}</Text>

              <Text style={styles.lbl}>ASSIGN ROLE</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {roles.map(r => (
                  <FilterChip
                    key={r.id}
                    label={r.name}
                    active={editUserRoleId === r.id}
                    onPress={() => setEditUserRoleId(r.id)}
                  />
                ))}
              </View>

              <View style={{ gap: 8 }}>
                {editUserRoleId && editUserRoleId !== editingUser.roleId ? (
                  <PrimaryButton
                    label="Update role"
                    onPress={() => void handleUpdateUserRole(editingUser, editUserRoleId)}
                  />
                ) : null}
                <PrimaryButton
                  variant="outline"
                  label={editingUser.active === false || editingUser.accountActive === false ? 'Activate user' : 'Deactivate user'}
                  onPress={() => void handleToggleUserStatus(editingUser)}
                />
                {editingUser.employeeId ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <PrimaryButton
                      small
                      variant="outline"
                      label="Send invite"
                      onPress={() => {
                        void inviteEmployee(editingUser.employeeId!)
                          .then(() => Alert.alert('Invited', `Invite queued for ${editingUser.email}.`))
                          .catch(e => Alert.alert('Invite failed', e instanceof Error ? e.message : 'Unable to send invite.'));
                      }}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant="outline"
                      label="Revoke sessions"
                      onPress={() => {
                        void revokeEmployeeSessions(editingUser.employeeId!)
                          .then(() => Alert.alert('Revoked', `Signed out ${editingUser.fullName}'s active devices.`))
                          .catch(e => Alert.alert('Revoke failed', e instanceof Error ? e.message : 'Unable to revoke.'));
                      }}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </View>
            </Pressable>
          </Pressable>
        ) : null}
      </Modal>
    </View>
  );
}

function PreviewPermissionsScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const me = personForRole(roleKey);
  const ix = roleKey === 'ADMIN' ? 3 : roleKey === 'MANAGER' ? 2 : 1;
  const isAdmin = roleKey === 'ADMIN';

  return (
    <View style={styles.screen}>
      <V101Header title="Permissions" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Permissions']} />

        <V101Card highlight>
          <View style={styles.userRow}>
            <AvatarCircle name={me.n} size={38} color={me.c} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{me.n}</Text>
              <Text style={styles.sub}>
                {`Your role · ${me.r}${me.to ? ` · reports to ${me.to}` : ''}`}
              </Text>
            </View>
            <TagPill label={me.r} tone="grn" />
          </View>
        </V101Card>

        <SectionLabel>What you can do</SectionLabel>
        <V101Card style={{ paddingVertical: 4 }}>
          {MPERM.map((p, idx) => {
            const ok = Boolean(p[ix]);
            return (
              <View
                key={p[0]}
                style={[styles.permRow, idx === MPERM.length - 1 && { borderBottomWidth: 0 }]}
              >
                <Feather
                  name={ok ? 'check' : 'x'}
                  size={16}
                  color={ok ? Colors.primary : Colors.textLight}
                />
                <Text style={[styles.permText, !ok && { color: Colors.textMuted }]}>{p[0]}</Text>
              </View>
            );
          })}
        </V101Card>

        {isAdmin ? (
          <>
            <SectionLabel>People and roles</SectionLabel>
            <V101Card style={{ paddingVertical: 4 }}>
              {V101_PEOPLE.map((p, idx) => (
                <Pressable
                  key={p.n}
                  style={[styles.personRow, idx === V101_PEOPLE.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => router.push({ pathname: '/(app)/profile', params: { name: p.n } })}
                >
                  <AvatarCircle name={p.n} size={30} color={p.c} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{p.n}</Text>
                    <Text style={styles.sub}>{PX_META[p.n]?.title || p.t}</Text>
                  </View>
                  <TagPill
                    label={p.r}
                    tone={p.r === 'Admin' ? 'ter' : p.r === 'Manager' ? 'gld' : 'grn'}
                  />
                </Pressable>
              ))}
            </V101Card>
          </>
        ) : (
          <View style={{ gap: 8 }}>
            <Text style={styles.sub}>
              Roles are set by the admin team. To change yours, ask Rajender Reddy.
            </Text>
            <PrimaryButton
              variant="outline"
              icon="phone"
              label="Call Rajender Reddy"
              onPress={() => openExternalPhone('+919000010001')}
            />
            <PrimaryButton
              variant="outline"
              label="WhatsApp Rajender Reddy"
              onPress={() =>
                openExternalWhatsApp('919000010001', `Hello, this is ${me.n} — a question about my Grid permissions.`)
              }
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 80 },
  chipRow: { gap: 8, paddingVertical: 8 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  permText: { fontFamily: FontFamily.medium, fontSize: 12.5, color: Colors.text, flex: 1 },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,24,20,0.45)', justifyContent: 'center', padding: 18 },
  dialog: { backgroundColor: '#FFF', borderRadius: Radius.lg, padding: 16 },
  sheet: { backgroundColor: '#FFF', borderRadius: 18, padding: 18 },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text, marginBottom: 4 },
  lbl: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.medium,
    fontSize: 13,
    color: Colors.text,
    marginBottom: 8,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 8,
  },
  pickerTxt: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text, flex: 1 },
});
