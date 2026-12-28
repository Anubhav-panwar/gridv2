/**
 * Field Activity & App Offline Sync Screen (`app/(app)/sync.tsx`).
 * Matches the Sync & offline mockup card structure (Phone #7):
 * - Header right link: Sync now
 * - Synced status highlight card + schedule description
 * - Expandable Upload queue · N card
 * - Expandable Conflicts · N card (with retry if failed actions exist)
 * - Expandable On this phone card (Leads · vendors · items, cached masters, Photos & files, Encryption, Sync switches)
 * - Outline Clear cached files button
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { canEditMasters, hasModuleAccess } from '../../src/auth/roles';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, inr } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FoldableCard,
  TagPill,
} from '../../src/components/v101/V101UI';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { V101_MASTER_ITEMS, useV101Store } from '../../src/v101/store';
import {
  getLocalTrackingState,
  syncAllLocationQueues,
  type LocalTrackingState,
} from '../../src/field-activity/tracking';
import {
  clearSyncedMediaCache,
  clearSyncedOfflineActions,
  getCachedMediaBytes,
  getSyncPreferences,
  listOfflineFieldActions,
  retryFailedOfflineActions,
  setSyncPreference,
  syncOfflineFieldQueue,
  type OfflineFieldActionRow,
  type SyncPreferences,
} from '../../src/field-activity/offlineQueue';
import { formatClockIst } from '../../src/services/fieldActivity';
import {
  acknowledgeRevisionHash,
  formatRelativeSyncAge,
  readCachedMastersSnapshot,
  syncMastersSnapshot,
  type MastersSnapshot,
} from '../../src/services/masterSync';

export default function SyncScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewSyncScreen />;
  return <ServerSyncScreen />;
}

function SyncKv({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.kvRow}>
      <Text style={styles.kvLbl}>{label}</Text>
      <Text style={[styles.kvVal, mono && { fontFamily: FontFamily.monoMedium }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

function ServerSyncScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const canReadField = hasModuleAccess(permissions, roleKey, 'field');

  const [trackingState, setTrackingState] = useState<LocalTrackingState | null>(null);
  const [queuedActions, setQueuedActions] = useState<OfflineFieldActionRow[]>([]);
  const [mastersSnap, setMastersSnap] = useState<MastersSnapshot | null>(null);
  const [mastersChanged, setMastersChanged] = useState(false);
  const [prefs, setPrefs] = useState<SyncPreferences>({
    syncMobileData: true,
    wifiPhotosOnly: false,
    lastSyncAt: null,
    lastSyncError: null,
  });
  const [mediaBytes, setMediaBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const refreshQueueState = useCallback(async (fetchMastersDelta = false) => {
    try {
      const [track, actions, syncPrefs, bytes, cachedSnap] = await Promise.all([
        getLocalTrackingState(),
        listOfflineFieldActions(false),
        getSyncPreferences(),
        getCachedMediaBytes(),
        readCachedMastersSnapshot(),
      ]);
      setTrackingState(track);
      setQueuedActions(actions);
      setPrefs(syncPrefs);
      setMediaBytes(bytes);
      if (cachedSnap) setMastersSnap(cachedSnap);

      if (fetchMastersDelta || !cachedSnap) {
        const res = await syncMastersSnapshot({ permissions, roleKey }).catch(() => null);
        if (res?.snapshot) {
          setMastersSnap(res.snapshot);
          setMastersChanged(res.changed);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [permissions, roleKey]);

  useEffect(() => {
    void refreshQueueState(true);
  }, [refreshQueueState]);

  async function handleSyncNow() {
    setSyncing(true);
    try {
      const [locRes, actionRes, mastersRes] = await Promise.all([
        canReadField
          ? syncAllLocationQueues().catch(() => ({ synchronized: 0, fieldAccepted: 0, pending: 0, fieldPending: 0, error: undefined }))
          : Promise.resolve({ synchronized: 0, fieldAccepted: 0, pending: 0, fieldPending: 0, error: undefined }),
        canReadField
          ? syncOfflineFieldQueue({ force: true })
          : Promise.resolve({ synced: 0, pending: 0, failed: 0, lastError: undefined }),
        syncMastersSnapshot({ permissions, roleKey }).catch(() => null),
      ]);
      if (mastersRes?.snapshot) {
        await acknowledgeRevisionHash(mastersRes.snapshot.revisionHash);
        setMastersSnap(mastersRes.snapshot);
        setMastersChanged(false);
      }

      const nowIso = new Date().toISOString();
      const err = actionRes.lastError || locRes.error || null;
      await setSyncPreference('lastSyncAt', nowIso);
      await setSyncPreference('lastSyncError', err);
      await clearSyncedOfflineActions();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['masters-sync'] }),
        queryClient.invalidateQueries({ queryKey: ['master'] }),
        queryClient.invalidateQueries({ queryKey: ['lead-lookups'] }),
        queryClient.invalidateQueries({ queryKey: ['lead-options'] }),
        queryClient.invalidateQueries({ queryKey: ['field-activity'] }),
        queryClient.invalidateQueries({ queryKey: ['today'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['leads'] }),
      ]);
      await refreshQueueState(false);

      const totalUploaded = (locRes.synchronized || 0) + (locRes.fieldAccepted || 0) + (actionRes.synced || 0);
      const remaining = (locRes.pending || 0) + (locRes.fieldPending || 0) + (actionRes.pending || 0) + (actionRes.failed || 0);
      if (err) {
        Alert.alert(
          'Partial sync',
          `Uploaded ${totalUploaded} item(s) and refreshed masters; ${remaining} still queued (${err}).`,
        );
      } else {
        Alert.alert(
          'Sync complete',
          totalUploaded > 0
            ? `Uploaded ${actionRes.synced} field action(s) and ${Math.max(locRes.synchronized, locRes.fieldAccepted || 0)} GPS point(s). Masters are up to date.`
            : 'All offline queues, GPS points, and master picklists are up to date.',
        );
      }
    } catch (e) {
      Alert.alert('Sync failed', e instanceof Error ? e.message : 'Unable to reach server.');
    } finally {
      setSyncing(false);
    }
  }

  const pendingGpsCount = Math.max(
    trackingState?.pendingCount ?? 0,
    trackingState?.fieldPendingCount ?? 0,
  );
  const failedActions = queuedActions.filter(a => a.status === 'failed');
  const queueTotal = queuedActions.length + (pendingGpsCount > 0 ? 1 : 0);
  const cacheLabel =
    mediaBytes > 1024 * 1024
      ? `${(mediaBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(0, Math.round(mediaBytes / 1024))} KB`;

  const lastSyncDisplay = formatRelativeSyncAge(prefs.lastSyncAt || mastersSnap?.syncedAt);

  return (
    <View style={styles.screen}>
      <V101Header
        title="Sync"
        showBack
        onBack={() => router.back()}
        showBell={false}
        showAvatar={false}
        rightText={syncing ? 'Syncing…' : 'Sync now'}
        onRightText={syncing ? undefined : () => void handleSyncNow()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void refreshQueueState(true)}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={isAdmin ? ['More', 'Admin', 'Masters', 'Sync'] : ['More', 'Masters', 'Sync']} />

        {syncing ? <ActivityIndicator color={Colors.primary} style={{ marginBottom: 8 }} /> : null}

        <FoldableCard
          highlight
          title={`${lastSyncDisplay} · ${prefs.syncMobileData ? 'Online' : 'Wi-Fi'}`}
          rightMeta={mastersChanged ? 'Update ready' : undefined}
          defaultCollapsed={false}
        >
          <Text style={styles.sub}>
            Delta sync every 15 min and on app open · masters daily at 22:00
          </Text>
          {prefs.lastSyncAt ? (
            <Text style={[styles.sub, { marginTop: 4 }]}>
              {`Last upload check: ${formatClockIst(prefs.lastSyncAt)}`}
            </Text>
          ) : null}
        </FoldableCard>

        <FoldableCard title={`Upload queue · ${queueTotal}`} defaultCollapsed={false}>
          {queueTotal === 0 ? (
            <Text style={styles.sub}>No offline check-ins, visits, GPS batches, or media waiting to upload.</Text>
          ) : (
            <View>
              {pendingGpsCount > 0 ? (
                <SyncKv
                  label="GPS route points"
                  value={`${pendingGpsCount} buffered`}
                  mono
                />
              ) : null}
              {queuedActions.map(act => (
                <View key={act.id} style={styles.kvRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.kvLbl}>{act.kind}</Text>
                    {act.lastError ? (
                      <Text style={[styles.sub, { color: Colors.red }]}>{act.lastError}</Text>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.kvVal}>{act.title}</Text>
                    {act.status === 'failed' ? <TagPill label="Retry" tone="ter" /> : null}
                  </View>
                </View>
              ))}
            </View>
          )}
        </FoldableCard>

        <FoldableCard title={`Conflicts · ${failedActions.length}`} defaultCollapsed={false}>
          <Text style={styles.sub}>
            If two people edit the same lead offline, the later server write wins and both edits are kept in the timeline.
          </Text>
          {failedActions.length > 0 ? (
            <Pressable
              style={styles.retryBtn}
              onPress={() => {
                void (async () => {
                  await retryFailedOfflineActions();
                  await handleSyncNow();
                })();
              }}
            >
              <Text style={styles.retryBtnTxt}>{`Retry ${failedActions.length} item(s)`}</Text>
            </Pressable>
          ) : null}
        </FoldableCard>

        <FoldableCard title="On this phone" defaultCollapsed={false}>
          <SyncKv
            label="Leads · vendors · items"
            value={
              mastersSnap
                ? `${inr(mastersSnap.leadsTotal)} · ${inr(mastersSnap.vendorsTotal)} · ${inr(mastersSnap.itemsTotal)}`
                : 'Syncing…'
            }
            mono
          />
          <SyncKv
            label="Masters cached"
            value={
              mastersSnap
                ? `${mastersSnap.primaryPlantsCount} plants · ${mastersSnap.equipmentCount} equip · ${mastersSnap.fuelCount} fuels`
                : 'Syncing…'
            }
            mono
          />
          <SyncKv label="Photos & files" value={`${cacheLabel} · cleared after 30 days`} />
          <SyncKv label="Encryption" value="SQLite local store · SecureStore keys" />
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Sync on mobile data</Text>
              <Text style={styles.sub}>off = Wi-Fi only</Text>
            </View>
            <Switch
              value={prefs.syncMobileData}
              onValueChange={val => {
                setPrefs(p => ({ ...p, syncMobileData: val }));
                void setSyncPreference('syncMobileData', val);
              }}
              trackColor={{ true: Colors.primary }}
            />
          </View>
          <View style={[styles.switchRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Photos on Wi-Fi only</Text>
              <Text style={styles.sub}>saves mobile data</Text>
            </View>
            <Switch
              value={prefs.wifiPhotosOnly}
              onValueChange={val => {
                setPrefs(p => ({ ...p, wifiPhotosOnly: val }));
                void setSyncPreference('wifiPhotosOnly', val);
              }}
              trackColor={{ true: Colors.primary }}
            />
          </View>
        </FoldableCard>

        <Pressable
          style={[styles.clearBtn, mediaBytes === 0 && { opacity: 0.55 }]}
          disabled={mediaBytes === 0}
          onPress={() => {
            void (async () => {
              const removed = await clearSyncedMediaCache();
              await refreshQueueState(false);
              Alert.alert(
                'Cache cleaned',
                removed > 0
                  ? `Removed ${removed} already-synced media file(s). Pending uploads were preserved.`
                  : 'No already-synced media files to remove.',
              );
            })();
          }}
        >
          <Text style={styles.clearBtnTxt}>
            {mediaBytes > 0 ? `Clear cached files (${cacheLabel})` : 'Clear cached files'}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function PreviewSyncScreen() {
  const { leads, vendorsDir, drafts, lastSyncAt, syncAllDrafts } = useV101Store();
  const [syncMobileData, setSyncMobileData] = useState(true);
  const [wifiPhotosOnly, setWifiPhotosOnly] = useState(true);
  const [cacheMb, setCacheMb] = useState(48);

  const queued = useMemo(
    () => drafts.filter(d => d.status === 'queued'),
    [drafts],
  );

  return (
    <View style={styles.screen}>
      <V101Header
        title="Sync"
        showBack
        onBack={() => router.back()}
        rightText="Sync now"
        onRightText={() => {
          syncAllDrafts();
          Alert.alert('Sync Complete', 'All records and master tables are up to date.');
        }}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Admin', 'Masters', 'Sync']} />

        <FoldableCard highlight title={`${lastSyncAt} · 4G`} defaultCollapsed={false}>
          <Text style={styles.sub}>
            Delta sync every 15 min and on app open · masters daily at 22:00
          </Text>
        </FoldableCard>

        <FoldableCard title={`Upload queue · ${queued.length}`} defaultCollapsed={false}>
          {queued.length === 0 ? (
            <Text style={styles.sub}>Everything is in Grid</Text>
          ) : (
            queued.map(d => (
              <Pressable key={d.id} onPress={() => router.push('/(app)/drafts')}>
                <SyncKv label={d.kind} value={d.title} />
              </Pressable>
            ))
          )}
        </FoldableCard>

        <FoldableCard title="Conflicts · 0" defaultCollapsed={false}>
          <Text style={styles.sub}>
            If two people edit the same lead offline, the later server write wins and both edits are kept in the timeline.
          </Text>
        </FoldableCard>

        <FoldableCard title="On this phone" defaultCollapsed={false}>
          <SyncKv
            label="Leads · vendors · items"
            value={`${leads.length} · ${vendorsDir.length} · ${V101_MASTER_ITEMS.length}`}
            mono
          />
          <SyncKv label="Photos & files" value={`${cacheMb} MB · cleared after 30 days`} />
          <SyncKv label="Encryption" value="SQLCipher · device keystore" />
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Sync on mobile data</Text>
              <Text style={styles.sub}>off = Wi-Fi only</Text>
            </View>
            <Switch value={syncMobileData} onValueChange={setSyncMobileData} trackColor={{ true: Colors.primary }} />
          </View>
          <View style={[styles.switchRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Photos on Wi-Fi only</Text>
              <Text style={styles.sub}>saves mobile data</Text>
            </View>
            <Switch value={wifiPhotosOnly} onValueChange={setWifiPhotosOnly} trackColor={{ true: Colors.primary }} />
          </View>
        </FoldableCard>

        <Pressable
          style={[styles.clearBtn, cacheMb === 0 && { opacity: 0.55 }]}
          disabled={cacheMb === 0}
          onPress={() => {
            setCacheMb(0);
            Alert.alert('Cleared', 'Offline photo cache freed.');
          }}
        >
          <Text style={styles.clearBtnTxt}>Clear cached files</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2, lineHeight: 16 },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 3.5,
  },
  kvLbl: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  kvVal: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.text, textAlign: 'right', maxWidth: '64%' },
  switchTitle: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  clearBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  clearBtnTxt: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.textInk },
  retryBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  retryBtnTxt: { fontFamily: FontFamily.bold, fontSize: 12, color: Colors.primary },
});
