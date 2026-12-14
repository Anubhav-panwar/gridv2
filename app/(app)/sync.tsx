/**
 * V101 Sync & Offline Storage Screen (`app/(app)/sync.tsx`).
 * Mirrors V101 `SCR.sync` & `mastersSeed` Sync card:
 * Last synced timestamp, Upload queue link to Drafts, Conflicts status,
 * On-device cached entity counts (53 leads · 9 vendors · 927 items),
 * Mobile data / Wi-Fi photo toggles, and Clear Cache button.
 */

import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  KvRow,
  PrimaryButton,
  SectionLabel,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_MASTER_ITEMS, useV101Store } from '../../src/v101/store';

export default function SyncScreen() {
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
