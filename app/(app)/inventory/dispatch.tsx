import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerDispatchScreen } from '../../../src/components/v101/ServerInventoryScreens';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuthStore } from '../../../src/auth/store';
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { FilterChip, PrimaryButton, V101Card } from '../../../src/components/v101/V101UI';
import { computeInventorySnapshot, personForRole, useV101Store } from '../../../src/v101/store';

export default function DispatchScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewDispatchScreen />;
  return <ServerDispatchScreen />;
}

function PreviewDispatchScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const user = useAuthStore(s => s.user);
  const me = personForRole(user?.role.key);
  const { invMoves, leads, dispatchInventoryMove } = useV101Store();

  const move = invMoves.find(m => m.id === id) || invMoves.find(m => m.st === 'approved');
  const snap = computeInventorySnapshot(invMoves);

  const [veh, setVeh] = useState('TS08 UB 4417');
  const [drv, setDrv] = useState('Srinivas');
  const [ph, setPh] = useState('+91 98XXX XXX17');
  const [ewb, setEwb] = useState('');
  const [pickedSn, setPickedSn] = useState<Record<number, string[]>>({});

  if (!move) {
    return (
      <View style={styles.root}>
        <V101Header title="Dispatch" showBack showBell={false} />
        <Text style={{ padding: 20 }}>No approved shipment ready to dispatch.</Text>
      </View>
    );
  }

  const party = leads.find(l => l.id === move.lead)?.n || move.party || move.lead || 'Customer';

  function handleDispatch() {
    const res = dispatchInventoryMove(move!.id, me.n, { veh, drv, ph, ewb, sn: pickedSn });
    if (typeof res === 'string') {
      Alert.alert('Check dispatch', res);
      return;
    }
    Alert.alert('DC issued', `${res.dc?.no} issued · shipment now in transit.`);
    router.back();
  }

  return (
    <View style={styles.root}>
      <V101Header title="Dispatch" showBack showBell={false} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.sub}>{move.id} · {party} · from {move.wh}</Text>

        <Text style={styles.lbl}>Vehicle number *</Text>
        <TextInput style={styles.input} value={veh} onChangeText={setVeh} autoCapitalize="characters" />

        <Text style={styles.lbl}>Driver *</Text>
        <TextInput style={styles.input} value={drv} onChangeText={setDrv} />

        <Text style={styles.lbl}>Driver phone</Text>
        <TextInput style={styles.input} keyboardType="phone-pad" value={ph} onChangeText={setPh} />

        <Text style={styles.lbl}>E-way bill number (required ≥ ₹50,000)</Text>
        <TextInput style={styles.input} keyboardType="numeric" value={ewb} onChangeText={setEwb} placeholder="12-digit e-way bill" />

        {move.lines.map((l, idx) => {
          const serials = snap.serialsAt(l.item, move.wh);
          if (!serials.length) return null;
          const chosen = pickedSn[idx] || [];
          return (
            <V101Card key={idx} style={{ marginTop: 12 }}>
              <Text style={styles.lbl}>Pick {l.qty} serials · {l.item.slice(0, 34)}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {serials.map(sn => {
                  const on = chosen.includes(sn);
                  return (
                    <FilterChip
                      key={sn}
                      label={sn}
                      active={on}
                      onPress={() =>
                        setPickedSn(cur => ({
                          ...cur,
                          [idx]: on ? chosen.filter(x => x !== sn) : [...chosen, sn],
                        }))
                      }
                    />
                  );
                })}
              </View>
            </V101Card>
          );
        })}

        <PrimaryButton label="Dispatch & make DC" icon="send" onPress={handleDispatch} style={{ marginTop: 18 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 40 },
  sub: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.primary, marginBottom: 8 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
});
