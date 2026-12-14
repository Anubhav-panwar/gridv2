/**
 * V101 Offline Drafts Screen (`app/(app)/drafts.tsx`).
 * Mirrors V101 `SCR.drafts` & `SCR.draft`: queued/synced draft items saved offline,
 * inspect detail sheet, sync individual or all drafts.
 */

import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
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
import { useV101Store } from '../../src/v101/store';
import type { V101DraftItem } from '../../src/v101/types';

export default function DraftsScreen() {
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
