/**
 * V101 Offline Drafts Screen (`app/(app)/drafts.tsx`).
 * Live mode shows queued GPS/visit/media offline actions from SQLite (`offlineQueue` & `tracking`)
 * and lets the user sync immediately. Preview mode retains `useV101Store().drafts`.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Colors, FontFamily, Radius } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  KvRow,
  PrimaryButton,
  SectionLabel,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { useV101Store } from '../../src/v101/store';
import type { V101DraftItem } from '../../src/v101/types';
import {
  listOfflineFieldActions,
  syncOfflineFieldQueue,
  type OfflineFieldActionRow,
} from '../../src/field-activity/offlineQueue';
import {
  getLocalTrackingState,
  syncAllLocationQueues,
  type LocalTrackingState,
} from '../../src/field-activity/tracking';
import { formatClockIst } from '../../src/services/fieldActivity';

export default function DraftsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && preview) return <PreviewDraftsScreen />;
  return <ServerDraftsScreen />;
}

function ServerDraftsScreen() {
  const queryClient = useQueryClient();
  const [actions, setActions] = useState<OfflineFieldActionRow[]>([]);
  const [tracking, setTracking] = useState<LocalTrackingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [selected, setSelected] = useState<OfflineFieldActionRow | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      const [rows, trk] = await Promise.all([
        listOfflineFieldActions(true),
        getLocalTrackingState(),
      ]);
      setActions(rows);
      setTracking(trk);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const pendingActions = useMemo(
    () => actions.filter(a => a.status !== 'synced'),
    [actions],
  );
  const pendingLocations = tracking?.pendingCount || 0;
  const totalQueued = pendingActions.length + pendingLocations;

  async function handleSyncNow() {
    setSyncing(true);
    try {
      await Promise.all([
        syncAllLocationQueues(),
        syncOfflineFieldQueue({ force: true }),
      ]);
      await Promise.all([
        loadQueue(),
        queryClient.invalidateQueries({ queryKey: ['field-activity'] }),
        queryClient.invalidateQueries({ queryKey: ['today'] }),
        queryClient.invalidateQueries({ queryKey: ['leads'] }),
      ]);
      Alert.alert('Synced', 'Offline queue flushed to Grid.');
    } catch (e) {
      Alert.alert('Sync issue', e instanceof Error ? e.message : 'Will retry automatically when online.');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <View style={styles.screen}>
      <V101Header title="Offline drafts" showBack onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={() => void loadQueue()} tintColor={Colors.primary} />
        }
      >
        <BreadcrumbBar parts={['More', 'Offline drafts']} />

        <V101Card highlight={totalQueued > 0}>
          <Text style={styles.title}>
            {totalQueued > 0
              ? `${pendingActions.length} field actions · ${pendingLocations} GPS points queued`
              : 'Nothing waiting to sync'}
          </Text>
          <Text style={styles.sub}>
            Check-ins, visit logs, media uploads, and background GPS batches queued offline are preserved safely until uploaded.
          </Text>
        </V101Card>

        {totalQueued > 0 ? (
          <PrimaryButton
            icon="refresh-cw"
            label={syncing ? 'Syncing…' : 'Sync offline queue now'}
            disabled={syncing}
            onPress={() => void handleSyncNow()}
            style={{ marginBottom: 12 }}
          />
        ) : null}

        <SectionLabel>Queued & recent items</SectionLabel>
        {loading ? (
          <V101Card><ActivityIndicator color={Colors.primary} /></V101Card>
        ) : actions.length === 0 ? (
          <V101Card>
            <Text style={styles.sub}>No offline check-ins or visit logs stored on this device.</Text>
          </V101Card>
        ) : (
          <V101Card style={{ paddingVertical: 4 }}>
            {actions.map((row, idx) => {
              const queued = row.status !== 'synced';
              return (
                <Pressable
                  key={row.id}
                  style={[styles.row, idx === actions.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => setSelected(row)}
                >
                  <View
                    style={[
                      styles.iconBox,
                      { backgroundColor: queued ? Colors.goldSoft : Colors.primarySoft },
                    ]}
                  >
                    <Feather
                      name="map-pin"
                      size={16}
                      color={queued ? Colors.amber : Colors.primary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{row.title || row.kind}</Text>
                    <Text style={styles.sub}>{`${row.kind} · ${formatClockIst(row.createdAt)}`}</Text>
                  </View>
                  <TagPill
                    label={queued ? row.status : 'synced'}
                    tone={queued ? (row.status === 'failed' ? 'ter' : 'gld') : 'grn'}
                  />
                  <Feather name="chevron-right" size={14} color={Colors.textLight} />
                </Pressable>
              );
            })}
          </V101Card>
        )}
      </ScrollView>

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        {selected ? (
          <View style={styles.screen}>
            <V101Header title={selected.kind} showBack onBack={() => setSelected(null)} />
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <V101Card>
                <Text style={styles.modalTitle}>{selected.title || selected.kind}</Text>
                <KvRow label="Status" value={selected.status} />
                <KvRow label="Created at" value={formatClockIst(selected.createdAt)} />
                <KvRow label="Attempts" value={String(selected.retryCount)} last />
              </V101Card>
              {selected.lastError ? (
                <V101Card accentLeft={Colors.red}>
                  <Text style={styles.title}>Last error</Text>
                  <Text style={styles.sub}>{selected.lastError}</Text>
                </V101Card>
              ) : null}
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

function PreviewDraftsScreen() {
  const { drafts, syncAllDrafts } = useV101Store();
  const [selected, setSelected] = useState<V101DraftItem | null>(null);

  const queuedCount = useMemo(
    () => drafts.filter(d => d.status === 'queued').length,
    [drafts],
  );

  const handleSync = () => {
    syncAllDrafts();
    Alert.alert('Synced', 'All offline drafts uploaded to Grid.');
  };

  return (
    <View style={styles.screen}>
      <V101Header title="Offline drafts" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Offline drafts']} />

        <V101Card highlight={queuedCount > 0}>
          <Text style={styles.title}>
            {queuedCount ? `${queuedCount} waiting to sync` : 'Nothing waiting'}
          </Text>
          <Text style={styles.sub}>
            Drafts upload by themselves when the phone is back online. Nothing is lost if the app is closed.
          </Text>
        </V101Card>

        {queuedCount > 0 ? (
          <PrimaryButton
            icon="refresh-cw"
            label={`Sync ${queuedCount} now`}
            onPress={handleSync}
            style={{ marginBottom: 12 }}
          />
        ) : null}

        <SectionLabel>Drafts</SectionLabel>
        <V101Card style={{ paddingVertical: 4 }}>
          {drafts.map((d, idx) => (
            <Pressable
              key={d.id}
              style={[styles.row, idx === drafts.length - 1 && { borderBottomWidth: 0 }]}
              onPress={() => setSelected(d)}
            >
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: d.status === 'queued' ? Colors.goldSoft : Colors.primarySoft },
                ]}
              >
                <Feather
                  name={d.kind === 'Quote' ? 'file-text' : d.kind === 'Visit' ? 'map-pin' : 'target'}
                  size={16}
                  color={d.status === 'queued' ? Colors.amber : Colors.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{d.title}</Text>
                <Text style={styles.sub}>{`${d.kind} · ${d.sub}`}</Text>
              </View>
              <TagPill
                label={d.status === 'queued' ? 'queued' : `synced ${d.savedAt}`}
                tone={d.status === 'queued' ? 'gld' : 'grn'}
              />
              <Feather name="chevron-right" size={14} color={Colors.textLight} />
            </Pressable>
          ))}
        </V101Card>
      </ScrollView>

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        {selected ? (
          <View style={styles.screen}>
            <V101Header title={selected.kind} showBack onBack={() => setSelected(null)} />
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <V101Card>
                <Text style={styles.modalTitle}>{selected.title}</Text>
                <Text style={styles.sub}>
                  {`Saved on this phone at ${selected.savedAt} · ${selected.status === 'queued' ? 'waiting for signal' : 'synced'}`}
                </Text>
              </V101Card>
              <V101Card>
                <KvRow label="Type" value={selected.kind} />
                <KvRow label="Summary" value={selected.sub} />
                <KvRow label="Saved at" value={selected.savedAt} last />
              </V101Card>
              {selected.status === 'queued' ? (
                <PrimaryButton
                  icon="refresh-cw"
                  label="Sync this draft now"
                  onPress={() => {
                    syncAllDrafts();
                    setSelected(null);
                    Alert.alert('Synced', 'Draft synced with Grid.');
                  }}
                />
              ) : (
                <V101Card accentLeft={Colors.primary} style={{ backgroundColor: Colors.primarySoft }}>
                  <Text style={[styles.title, { color: Colors.primary }]}>{`✓ In Grid since ${selected.savedAt}`}</Text>
                </V101Card>
              )}
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  iconBox: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text },
});
