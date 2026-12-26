/**
 * V101 Trash / Recycle Bin Screen (`app/(app)/trash.tsx`).
 * Mirrors V101 `SCR.trash`: filter by item kind, restore deleted items back into live store,
 * and Admin-only permanent delete with confirmation.
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { Colors, FontFamily } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  PrimaryButton,
  SearchBar,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_PEOPLE, personForRole, useV101Store } from '../../src/v101/store';
import {
  listAllTrash,
  permanentlyDelete,
  restoreFromTrash,
  type TrashRecord,
} from '../../src/services/files';
import { formatDateTime } from '../../src/components/theme';

function daysLeftFrom(ts: string, baseMs?: number): number {
  const ref = baseMs ?? new Date('2026-12-03T20:05:00').getTime();
  const deleted = new Date(ts).getTime() || ref;
  const elapsed = Math.floor((ref - deleted) / 86400000);
  return Math.max(0, 30 - elapsed);
}

const KIND_LABELS: Record<string, string> = {
  leads: 'Lead',
  tasks: 'Task',
  employees: 'Person',
  vendors: 'Vendor',
  items: 'Item',
  'item-requests': 'Item request',
  offices: 'Office',
  warehouses: 'Warehouse',
  proposals: 'Proposal',
  'purchase-orders': 'Purchase order',
  announcements: 'Announcement',
  notes: 'Note',
  comments: 'Comment',
  reminders: 'Reminder',
  visits: 'Visit',
  'leave-requests': 'Leave request',
  roles: 'Role',
};

function labelForTrashKind(kind?: string): string {
  const k = String(kind || 'record').trim();
  if (KIND_LABELS[k]) return KIND_LABELS[k];
  const clean = k.replace(/^master:/, '').replace(/-/g, ' ');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function titleForTrashRow(row: TrashRecord): string {
  return String(
    row.title ||
      row.companyName ||
      row.name ||
      row.code ||
      row.id,
  );
}

export default function TrashScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && preview) return <PreviewTrashScreen />;
  return <ServerTrashScreen />;
}

function ServerTrashScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = roleKey.toUpperCase() === 'ADMIN';
  const queryClient = useQueryClient();

  const [kindFilter, setKindFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [armedId, setArmedId] = useState<string | null>(null);

  const trashQuery = useQuery({
    queryKey: ['trash', user?.id],
    queryFn: ({ signal }) => listAllTrash(signal),
    enabled: !!user?.id,
  });

  const rows = trashQuery.data || [];

  const kindCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      const k = r.kind || 'record';
      map.set(k, (map.get(k) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => labelForTrashKind(a[0]).localeCompare(labelForTrashKind(b[0])));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => {
      if (kindFilter !== 'All' && r.kind !== kindFilter) return false;
      if (!q) return true;
      return `${titleForTrashRow(r)} ${r.code || ''} ${labelForTrashKind(r.kind)} ${r.id}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, kindFilter, search]);

  async function invalidateRestored() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['trash'] }),
      queryClient.invalidateQueries({ queryKey: ['leads-board'] }),
      queryClient.invalidateQueries({ queryKey: ['leads'] }),
      queryClient.invalidateQueries({ queryKey: ['tasks-board'] }),
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['vendors'] }),
      queryClient.invalidateQueries({ queryKey: ['items'] }),
      queryClient.invalidateQueries({ queryKey: ['announcements'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-offices'] }),
      queryClient.invalidateQueries({ queryKey: ['today'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
  }

  async function handleRestore(item: TrashRecord) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      await restoreFromTrash(item.id, item.version);
      await invalidateRestored();
      Alert.alert('Restored', `${titleForTrashRow(item)} has been restored.`);
    } catch (e) {
      Alert.alert('Restore failed', e instanceof Error ? e.message : 'Unable to restore item.');
    } finally {
      setBusyId(null);
    }
  }

  async function handlePurge(item: TrashRecord) {
    if (!isAdmin || busyId) return;
    if (armedId !== item.id) {
      setArmedId(item.id);
      return;
    }
    setBusyId(item.id);
    try {
      await permanentlyDelete(item.id, item.version);
      setArmedId(null);
      await queryClient.invalidateQueries({ queryKey: ['trash'] });
      Alert.alert('Deleted permanently', `${titleForTrashRow(item)} has been purged.`);
    } catch (e) {
      Alert.alert('Delete failed', e instanceof Error ? e.message : 'Unable to delete permanently.');
    } finally {
      setBusyId(null);
    }
  }

  const nowMs = Date.now();

  return (
    <View style={styles.screen}>
      <V101Header title="Trash" showBack onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={trashQuery.isRefetching}
            onRefresh={() => void trashQuery.refetch()}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={['More', 'Trash']} />

        <Text style={styles.sub}>
          {isAdmin
            ? 'Everything deleted in the last 30 days. Restore puts records back; Delete forever is Admin-only.'
            : 'Deleted items within your scope. You can restore records; only an Admin can delete forever.'}
        </Text>

        <SearchBar value={search} onChangeText={setSearch} placeholder="Search deleted items…" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <FilterChip label={`All · ${rows.length}`} active={kindFilter === 'All'} onPress={() => setKindFilter('All')} />
          {kindCounts.map(([k, cnt]) => (
            <FilterChip
              key={k}
              label={`${labelForTrashKind(k)} · ${cnt}`}
              active={kindFilter === k}
              onPress={() => setKindFilter(k)}
            />
          ))}
        </ScrollView>

        {trashQuery.isPending ? (
          <V101Card>
            <ActivityIndicator color={Colors.primary} />
          </V101Card>
        ) : trashQuery.isError ? (
          <V101Card>
            <Text style={styles.title}>Unable to load Trash</Text>
            <Text style={styles.sub}>{trashQuery.error.message}</Text>
            <PrimaryButton small label="Retry" onPress={() => void trashQuery.refetch()} style={{ marginTop: 8 }} />
          </V101Card>
        ) : filtered.length === 0 ? (
          <V101Card>
            <Text style={styles.emptyText}>Trash is empty</Text>
          </V101Card>
        ) : (
          filtered.map((item, idx) => {
            const left = item.deletedAt ? daysLeftFrom(item.deletedAt, nowMs) : 30;
            const armed = armedId === item.id;
            const busy = busyId === item.id;
            return (
              <V101Card key={`${item.kind}-${item.id}`}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.title, { flex: 1 }]}>{`${idx + 1}. ${titleForTrashRow(item)}`}</Text>
                  <TagPill label={labelForTrashKind(item.kind)} tone="gry" />
                </View>
                <Text style={styles.sub}>
                  {[
                    item.code,
                    item.deletedAt ? `deleted ${formatDateTime(item.deletedAt)}` : null,
                    left > 0 ? `${left} day${left === 1 ? '' : 's'} left` : 'expired',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <PrimaryButton
                    small
                    label={busy ? 'Working…' : 'Restore'}
                    disabled={!!busyId}
                    onPress={() => void handleRestore(item)}
                    style={{ flex: 1 }}
                  />
                  {isAdmin ? (
                    <PrimaryButton
                      small
                      variant={armed ? 'danger' : 'outline'}
                      label={armed ? 'Tap again to purge' : 'Delete forever'}
                      disabled={!!busyId}
                      onPress={() => void handlePurge(item)}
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

function PreviewTrashScreen() {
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
                  {`${item.by} · deleted ${item.ts.slice(0, 10)} · ${left} days left`}
                </Text>

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <PrimaryButton
                    small
                    label="Restore"
                    onPress={() => {
                      restoreTrash(item.kind, item.id, me.n);
                      Alert.alert('Restored', `${item.name} has been restored.`);
                    }}
                    style={{ flex: 1 }}
                  />
                  {isAdmin ? (
                    <PrimaryButton
                      small
                      variant={armed ? 'danger' : 'outline'}
                      label={armed ? 'Tap again to purge' : 'Delete forever'}
                      onPress={() => {
                        if (!armed) {
                          setConfirmPurgeKey(key);
                        } else {
                          purgeTrash(item.kind, item.id);
                          setConfirmPurgeKey(null);
                          Alert.alert('Deleted', `${item.name} permanently removed.`);
                        }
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
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  chipRow: { gap: 8, paddingVertical: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  emptyText: { textAlign: 'center', fontFamily: FontFamily.regular, color: Colors.textMuted, paddingVertical: 14 },
});
