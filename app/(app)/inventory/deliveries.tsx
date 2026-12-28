import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerDeliveriesScreen } from '../../../src/components/v101/ServerInventoryScreens';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../../../src/auth/store';
import { canManageTeam } from '../../../src/auth/roles';
import { Colors, FontFamily, Radius, inr } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { PrimaryButton, SegmentedTabs, TagPill, V101Card } from '../../../src/components/v101/V101UI';
import { personForRole, useV101Store } from '../../../src/v101/store';
import type { V101InventoryMove } from '../../../src/v101/types';

export default function DeliveriesScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewDeliveriesScreen />;
  return <ServerDeliveriesScreen />;
}

function PreviewDeliveriesScreen() {
  const user = useAuthStore(s => s.user);
  const isMgr = canManageTeam(user?.role.key || 'MEMBER');
  const me = personForRole(user?.role.key);

  const { invMoves, leads, approveInventoryMove, rejectInventoryMove } = useV101Store();
  const [filter, setFilter] = useState<'action' | 'transit' | 'done'>('action');
  const [selectedMove, setSelectedMove] = useState<V101InventoryMove | null>(null);
  const [why, setWhy] = useState('');

  const list = invMoves.filter(m => {
    if (filter === 'action') return m.st === 'requested' || m.st === 'pending' || m.st === 'approved';
    if (filter === 'transit') return m.st === 'dispatched';
    return m.st === 'delivered' || m.st === 'posted' || m.st === 'rejected';
  });

  function partyOf(m: V101InventoryMove) {
    if (m.lead) return leads.find(l => l.id === m.lead)?.n || m.lead;
    return m.party || (m.wh2 ? `${m.wh} → ${m.wh2}` : m.wh);
  }

  function pillTone(st: V101InventoryMove['st']) {
    if (st === 'requested' || st === 'pending') return 'gld';
    if (st === 'rejected' || st === 'cancelled') return 'ter';
    if (st === 'dispatched' || st === 'approved') return 'blue';
    return 'grn';
  }

  return (
    <View style={styles.root}>
      <V101Header title="Deliveries & movements" showBack showBell={false} />
      <View style={styles.top}>
        <SegmentedTabs
          small
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'action', label: 'To approve / ship' },
            { key: 'transit', label: 'In transit' },
            { key: 'done', label: 'History' },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {list.map(m => (
          <V101Card key={m.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.mono}>{m.id} · {m.wh}{m.dc ? ` · ${m.dc.no}` : ''}</Text>
              <TagPill label={m.st} tone={pillTone(m.st)} />
            </View>
            <Text style={styles.party}>{partyOf(m)}</Text>
            <Text style={styles.sub}>By {m.by} · {m.date}{m.purpose ? ` · ${m.purpose}` : ''}</Text>

            <View style={styles.linesBox}>
              {m.lines.map((l, idx) => (
                <Text key={idx} style={styles.lineItem}>• {l.qty} × {l.item}{l.sn?.length ? ` [${l.sn.join(', ')}]` : ''}</Text>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              {isMgr && (m.st === 'requested' || m.st === 'pending') ? (
                <>
                  <PrimaryButton
                    small
                    label="Approve"
                    onPress={() => {
                      approveInventoryMove(m.id, me.n);
                      Alert.alert('Approved', `${m.id} approved.`);
                    }}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    small
                    variant="danger"
                    label="Reject"
                    onPress={() => setSelectedMove(m)}
                  />
                </>
              ) : null}

              {isMgr && m.type === 'issue' && m.st === 'approved' ? (
                <PrimaryButton
                  small
                  label="Dispatch & make DC"
                  onPress={() => router.push({ pathname: '/(app)/inventory/dispatch', params: { id: m.id } } as never)}
                  style={{ flex: 1 }}
                />
              ) : null}

              {m.st === 'dispatched' ? (
                <>
                  <PrimaryButton
                    small
                    variant="outline"
                    label="DC PDF"
                    onPress={() => Alert.alert('Delivery Challan', `${m.dc?.no} (${m.dc?.veh}, Driver: ${m.dc?.drv}) opened.`)}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    small
                    label="Proof of delivery"
                    onPress={() => router.push({ pathname: '/(app)/inventory/pod', params: { id: m.id } } as never)}
                    style={{ flex: 1 }}
                  />
                </>
              ) : null}
            </View>

            {m.pod ? (
              <Text style={styles.podLine}>
                ✓ Delivered to {m.pod.name} ({m.pod.gps || 'GPS captured'})
              </Text>
            ) : null}
            {m.why ? <Text style={styles.rejLine}>Rejected: {m.why}</Text> : null}
          </V101Card>
        ))}
      </ScrollView>

      <Modal visible={!!selectedMove} transparent animationType="slide" onRequestClose={() => setSelectedMove(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSelectedMove(null)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Reject {selectedMove?.id}</Text>
          <TextInput
            style={styles.input}
            value={why}
            onChangeText={setWhy}
            placeholder="Reason shown to requester"
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton variant="outline" label="Cancel" onPress={() => setSelectedMove(null)} style={{ flex: 1 }} />
            <PrimaryButton
              variant="danger"
              label="Reject"
              onPress={() => {
                if (selectedMove) {
                  const res = rejectInventoryMove(selectedMove.id, me.n, why);
                  if (typeof res === 'string') Alert.alert('Required', res);
                  else { setSelectedMove(null); setWhy(''); }
                }
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  top: { padding: 14, paddingBottom: 10, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  content: { padding: 14, paddingBottom: 40 },
  mono: { fontFamily: FontFamily.mono, fontSize: 11, color: Colors.textMuted },
  party: { fontFamily: FontFamily.bold, fontSize: 15, color: Colors.text, marginTop: 3 },
  sub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  linesBox: { marginTop: 8, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, padding: 8, gap: 2 },
  lineItem: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.textInk },
  podLine: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.primary, marginTop: 8 },
  rejLine: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.red, marginTop: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 30 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 10 },
  input: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10, fontFamily: FontFamily.regular, fontSize: 14 },
});
