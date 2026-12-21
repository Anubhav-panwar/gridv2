/**
 * V101 Permissions & Role Capabilities Screen (`app/(app)/permissions.tsx`).
 * Mirrors V101 `SCR.perms`: displays your current role card, permission matrix
 * with check/lock indicators, Admin user role directory, or Admin contact actions.
 */

import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { Colors, FontFamily } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  PrimaryButton,
  SectionLabel,
  TagPill,
  V101Card,
  openExternalPhone,
  openExternalWhatsApp,
} from '../../src/components/v101/V101UI';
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

export default function PermissionsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewPermissionsScreen /> : <ServerPermissionsScreen />;
}

function ServerPermissionsScreen() {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const roleName = user?.role.name || 'Member';
  const isAdmin = roleKey === 'ADMIN';

  return (
    <View style={styles.screen}>
      <V101Header title="Permissions" showBack onBack={() => router.back()} showBell={false} showAvatar={false} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Permissions']} />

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
      </ScrollView>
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
  scrollContent: { padding: 14, paddingBottom: 36 },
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
});
