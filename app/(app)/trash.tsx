/**
 * V101 Trash / Recycle Bin Screen (`app/(app)/trash.tsx`).
 * Mirrors V101 `SCR.trash`: filter by item kind (Lead, Task, Vendor, Quote, Item, Announcement),
 * restore deleted items back into the live store, and Admin-only "Delete forever" with confirmation.
 */

import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  PrimaryButton,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_PEOPLE, personForRole, useV101Store } from '../../src/v101/store';

function daysLeftFrom(ts: string): number {
  const ref = new Date('2026-12-03T20:05:00').getTime();
  const deleted = new Date(ts).getTime() || ref;
  const elapsed = Math.floor((ref - deleted) / 86400000);
  return Math.max(0, 30 - elapsed);
}

export default function TrashScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = roleKey === 'ADMIN';
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');
  const me = personForRole(roleKey);

  const { trash, restoreTrash, purgeTrash } = useV101Store();
  const [kindFilter, setKindFilter] = useState<string>('All');
  const [confirmPurgeKey, setConfirmPurgeKey] = useState<string | null>(null);

  const visibleAll = useMemo(() => {
    if (isAdmin) return trash;
    if (isManager) {
      const teamNames = new Set(V101_PEOPLE.filter(p => p.n === me.n || p.to === me.n).map(p => p.n));
      return trash.filter(e => teamNames.has(e.by));
    }
    return trash.filter(e => e.by === me.n);
  }, [trash, isAdmin, isManager, me.n]);

  const filtered = useMemo(
    () => (kindFilter === 'All' ? visibleAll : visibleAll.filter(e => e.kind === kindFilter)),
    [visibleAll, kindFilter],
  );

  const kinds = ['All', 'Lead', 'Task', 'Vendor', 'Quote', 'Item', 'Announcement'];

  return (
    <View style={styles.screen}>
      <V101Header title="Trash" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Trash']} />

        <Text style={styles.sub}>
          {isAdmin
            ? 'Everything deleted in the last 30 days. Restore puts it back; after 30 days it is gone for good.'
            : isManager
            ? 'What you and your team deleted in the last 30 days. Restore puts it back. Only an admin can delete for good.'
            : 'What you deleted in the last 30 days. Restore puts it back.'}
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {kinds.map(k => {
            const cnt = k === 'All' ? visibleAll.length : visibleAll.filter(e => e.kind === k).length;
            if (cnt === 0 && k !== 'All') return null;
            return (
              <FilterChip
                key={k}
                label={`${k === 'All' ? 'All' : `${k}s`} · ${cnt}`}
                active={kindFilter === k}
                onPress={() => setKindFilter(k)}
              />
            );
          })}
        </ScrollView>

        {filtered.length === 0 ? (
          <V101Card>
            <Text style={styles.emptyText}>Trash is empty</Text>
          </V101Card>
        ) : (
          filtered.map((item, idx) => {
            const left = daysLeftFrom(item.ts);
            const key = `${item.kind}|${item.id}`;
            const armed = confirmPurgeKey === key;
            return (
              <V101Card key={key}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{`${idx + 1}. ${item.name}`}</Text>
                  <TagPill label={item.kind} tone="gry" />
                </View>
                <Text style={styles.sub}>
                  {`${item.from} · by ${item.by} · ${item.ts.slice(0, 10)}`}
                </Text>
                <Text style={[styles.sub, { color: left <= 7 ? Colors.red : Colors.textMuted }]}>
                  {`${left} days left`}
                </Text>

                <View style={styles.btnRow}>
                  <PrimaryButton
                    small
                    variant="outline"
                    icon="rotate-ccw"
                    label="Restore"
                    onPress={() => {
                      restoreTrash(item.kind, item.id, me.n);
                      Alert.alert('Restored', `${item.name} restored back to ${item.kind}s.`);
                    }}
                    style={{ flex: 1 }}
                  />
                  {isAdmin ? (
                    <PrimaryButton
                      small
                      variant="danger"
                      icon="trash-2"
                      label={armed ? 'Tap again' : 'Delete forever'}
                      onPress={() => {
                        if (!armed) {
                          setConfirmPurgeKey(key);
                          return;
                        }
                        purgeTrash(item.kind, item.id);
                        setConfirmPurgeKey(null);
                        Alert.alert('Deleted', `${item.name} permanently removed.`);
                      }}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                </View>
              </V101Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  chipRow: { flexDirection: 'row', gap: 6, marginVertical: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, flex: 1 },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  emptyText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, textAlign: 'center', paddingVertical: 14 },
});
