/**
 * Field Activity & App Offline Sync Screen (`app/(app)/sync.tsx`).
 * Displays live SQLite GPS point queue, offline check-ins / visit logs / media queue,
 * persistent sync preferences, and manual "Sync now" trigger against live endpoints.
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
import { Colors, FontFamily } from '../../src/components/theme';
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
  setSyncPreference,
  syncOfflineFieldQueue,
  type OfflineFieldActionRow,
  type SyncPreferences,
} from '../../src/field-activity/offlineQueue';
import { formatClockIst } from '../../src/services/fieldActivity';

export default function SyncScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewSyncScreen />;
  return <ServerSyncScreen />;
}

function ServerSyncScreen() {
  const queryClient = useQueryClient();
  const [trackingState, setTrackingState] = useState<LocalTrackingState | null>(null);
  const [queuedActions, setQueuedActions] = useState<OfflineFieldActionRow[]>([]);
  const [prefs, setPrefs] = useState<SyncPreferences>({
    syncMobileData: true,
    wifiPhotosOnly: false,
    lastSyncAt: null,
    lastSyncError: null,
  });
  const [mediaBytes, setMediaBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const refreshQueueState = useCallback(async () => {
    try {
      const [track, actions, syncPrefs, bytes] = await Promise.all([
        getLocalTrackingState(),
        listOfflineFieldActions(false),
        getSyncPreferences(),
        getCachedMediaBytes(),
      ]);
      setTrackingState(track);
      setQueuedActions(actions);
      setPrefs(syncPrefs);
      setMediaBytes(bytes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshQueueState();
  }, [refreshQueueState]);

  async function handleSyncNow() {
    setSyncing(true);
    try {
      const [locRes, actionRes] = await Promise.all([
        syncAllLocationQueues(),
        syncOfflineFieldQueue({ force: true }),
      ]);
      const nowIso = new Date().toISOString();
      const err = actionRes.lastError || locRes.error || null;
      await setSyncPreference('lastSyncAt', nowIso);
      await setSyncPreference('lastSyncError', err);
      await clearSyncedOfflineActions();
      await queryClient.invalidateQueries({ queryKey: ['field-activity'] });
      await queryClient.invalidateQueries({ queryKey: ['today'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['leads'] });
      await refreshQueueState();

      const totalUploaded = (locRes.synchronized || 0) + (locRes.fieldAccepted || 0) + (actionRes.synced || 0);
      const remaining = (locRes.pending || 0) + (locRes.fieldPending || 0) + (actionRes.pending || 0) + (actionRes.failed || 0);
      if (err) {
        Alert.alert(
          'Partial sync',
          `Synced ${totalUploaded} item(s); ${remaining} still queued (${err}).`,
        );
      } else {
        Alert.alert(
          'Sync complete',
          totalUploaded > 0
            ? `Uploaded ${actionRes.synced} field action(s) and ${Math.max(locRes.synchronized, locRes.fieldAccepted || 0)} GPS point(s).`
            : 'All GPS points, visits, and attachments are up to date.',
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
  const totalQueued = pendingGpsCount + queuedActions.length;
  const cacheLabel =
    mediaBytes > 1024 * 1024
      ? `${(mediaBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(0, Math.round(mediaBytes / 1024))} KB`;

  return (
    <View style={styles.screen}>
      <V101Header title="Sync & Offline Queue" showBack onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refreshQueueState()} tintColor={Colors.primary} />}
      >
        <BreadcrumbBar parts={['More', 'Sync']} />

        <V101Card style={{ alignItems: 'center', paddingVertical: 16 }}>
          <Text style={styles.sub}>Last synced</Text>
          <Text style={styles.bigVal}>
            {prefs.lastSyncAt ? formatClockIst(prefs.lastSyncAt) : 'Not synced yet'}
          </Text>
          <Text style={styles.sub}>
            {totalQueued === 0
              ? 'Everything is synced with Grid'
              : `${queuedActions.length} queued action(s) · ${pendingGpsCount} queued GPS point(s)`}
          </Text>
        </V101Card>

        <PrimaryButton
          icon="refresh-cw"
          label={syncing ? 'Syncing…' : 'Sync now'}
          disabled={syncing}
          onPress={() => void handleSyncNow()}
        />

        {syncing && <ActivityIndicator color={Colors.primary} style={{ marginTop: 10 }} />}

        <Text style={[styles.sub, { marginTop: 8 }]}>
          GPS points and offline check-ins / visit logs are saved in encrypted local SQLite and retry automatically when signal returns.
        </Text>

        <SectionLabel>{`Offline GPS route queue · ${pendingGpsCount}`}</SectionLabel>
        <V101Card>
          <KvRow
            label="Tracking session"
            value={trackingState?.activeSessionId ? 'Active' : 'Idle'}
            mono
          />
          <KvRow
            label="Background GPS interval"
            value={`${Math.round((trackingState?.intervalMs ?? 30000) / 1000)}s`}
            mono
          />
          <KvRow
            label="Queued / unsent GPS points"
            value={`${trackingState?.pendingCount ?? 0} live · ${trackingState?.fieldPendingCount ?? 0} route`}
            mono
          />
        </V101Card>

        <SectionLabel>{`Offline action & media queue · ${queuedActions.length}`}</SectionLabel>
        {queuedActions.length === 0 ? (
          <V101Card>
            <Text style={styles.sub}>No offline check-ins, visits, photos, or voice notes waiting.</Text>
          </V101Card>
        ) : (
          <V101Card style={{ paddingVertical: 4 }}>
            {queuedActions.map((act, idx) => (
              <View
                key={act.id}
                style={[styles.row, idx === queuedActions.length - 1 && { borderBottomWidth: 0 }]}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.title}>{act.title}</Text>
                  <Text style={styles.sub}>
                    {act.kind} · {formatClockIst(act.createdAt)}
                    {act.retryCount > 0 ? ` · ${act.retryCount} retr${act.retryCount === 1 ? 'y' : 'ies'}` : ''}
                  </Text>
                  {act.lastError ? (
                    <Text style={[styles.sub, { color: Colors.red }]}>{act.lastError}</Text>
                  ) : null}
                </View>
                <TagPill
                  label={act.status === 'failed' ? 'Needs retry' : 'Queued'}
                  tone={act.status === 'failed' ? 'ter' : 'gld'}
                />
              </View>
            ))}
          </V101Card>
        )}

        <SectionLabel>{`Sync issues · ${failedActions.length}`}</SectionLabel>
        <Text style={styles.sub}>
          {failedActions.length === 0
            ? 'No failed offline actions. Tap Sync now anytime after returning from low-network areas.'
            : `${failedActions.length} action(s) returned a server error. Tap Sync now to retry or inspect them above.`}
        </Text>

        <SectionLabel>On this phone</SectionLabel>
        <V101Card style={{ paddingVertical: 6 }}>
          <KvRow label="Queued media on disk" value={cacheLabel} mono />
          <KvRow label="Storage" value="SQLite · persistent media directory" />
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Sync on mobile data</Text>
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
          <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Photos on Wi-Fi only</Text>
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
        </V101Card>

        <PrimaryButton
          variant="outline"
          icon="trash-2"
          disabled={mediaBytes === 0}
          label={mediaBytes > 0 ? `Clear synced media cache · ${cacheLabel}` : 'No synced cache to clear'}
          onPress={() => {
            void (async () => {
              const removed = await clearSyncedMediaCache();
              await refreshQueueState();
              Alert.alert(
                'Cache cleaned',
                removed > 0
                  ? `Removed ${removed} already-synced media file(s). Pending uploads were preserved.`
                  : 'No already-synced media files to remove.',
              );
            })();
          }}
        />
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
      <V101Header title="Sync" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Sync']} />

        <V101Card style={{ alignItems: 'center', paddingVertical: 16 }}>
          <Text style={styles.sub}>Last synced</Text>
          <Text style={styles.bigVal}>{lastSyncAt}</Text>
          <Text style={styles.sub}>{`${queued.length ? `${queued.length} queued · ` : ''}at 08:03 pm · 4G`}</Text>
        </V101Card>

        <PrimaryButton
          icon="refresh-cw"
          label="Sync now"
          onPress={() => {
            syncAllDrafts();
            Alert.alert('Sync Complete', 'All records and master tables are up to date.');
          }}
        />

        <Text style={[styles.sub, { marginTop: 8 }]}>
          Changes sync every 15 min and when the app opens · masters refresh every night at 10:00 pm.
        </Text>

        <SectionLabel>{`Upload queue · ${queued.length}`}</SectionLabel>
        {queued.length === 0 ? (
          <V101Card>
            <Text style={styles.sub}>Everything is in Grid</Text>
          </V101Card>
        ) : (
          <V101Card style={{ paddingVertical: 4 }}>
            {queued.map((d, idx) => (
              <Pressable
                key={d.id}
                style={[styles.row, idx === queued.length - 1 && { borderBottomWidth: 0 }]}
                onPress={() => router.push('/(app)/drafts')}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{d.kind}</Text>
                  <Text style={styles.sub}>{d.title}</Text>
                </View>
                <Feather name="chevron-right" size={14} color={Colors.textLight} />
              </Pressable>
            ))}
          </V101Card>
        )}

        <SectionLabel>Conflicts · 0</SectionLabel>
        <Text style={styles.sub}>
          If two people edit the same lead offline, the later save wins and both edits stay in the timeline.
        </Text>

        <SectionLabel>On this phone</SectionLabel>
        <V101Card style={{ paddingVertical: 6 }}>
          <KvRow
            label="Leads · vendors · items"
            value={`${leads.length} · ${vendorsDir.length} · ${V101_MASTER_ITEMS.length}`}
            mono
          />
          <KvRow label="Photos & files" value={`${cacheMb} MB`} mono />
          <KvRow label="Encryption" value="SQLCipher · device keystore" />
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Sync on mobile data</Text>
              <Text style={styles.sub}>off = Wi-Fi only</Text>
            </View>
            <Switch value={syncMobileData} onValueChange={setSyncMobileData} trackColor={{ true: Colors.primary }} />
          </View>
          <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Photos on Wi-Fi only</Text>
              <Text style={styles.sub}>saves mobile data</Text>
            </View>
            <Switch value={wifiPhotosOnly} onValueChange={setWifiPhotosOnly} trackColor={{ true: Colors.primary }} />
          </View>
        </V101Card>

        <PrimaryButton
          variant="outline"
          icon="trash-2"
          disabled={cacheMb === 0}
          label={cacheMb ? `Clear cached files · ${cacheMb} MB` : 'Cache cleared'}
          onPress={() => {
            setCacheMb(0);
            Alert.alert('Cleared', 'Offline photo cache freed.');
          }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  bigVal: { fontFamily: FontFamily.bold, fontSize: 22, color: Colors.primary, marginVertical: 4 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
});
