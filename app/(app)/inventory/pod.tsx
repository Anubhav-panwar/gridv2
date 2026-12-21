import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerPodScreen } from '../../../src/components/v101/ServerInventoryScreens';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/auth/store';
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { PrimaryButton, V101Card } from '../../../src/components/v101/V101UI';
import { personForRole, useV101Store } from '../../../src/v101/store';

export default function ProofOfDeliveryScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewProofOfDeliveryScreen />;
  return <ServerPodScreen />;
}

function PreviewProofOfDeliveryScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const user = useAuthStore(s => s.user);
  const me = personForRole(user?.role.key);
  const { invMoves, leads, deliverInventoryMove } = useV101Store();

  const move = invMoves.find(m => m.id === id) || invMoves.find(m => m.st === 'dispatched');
  const lead = move?.lead ? leads.find(l => l.id === move.lead) : null;

  const [name, setName] = useState(lead?.contact || '');
  const [ph, setPh] = useState(lead?.phone || '+91 ');
  const [photo, setPhoto] = useState('');
  const [signed, setSigned] = useState(false);
  const [gps, setGps] = useState('');

  if (!move) {
    return (
      <View style={styles.root}>
        <V101Header title="Proof of delivery" showBack showBell={false} />
        <Text style={{ padding: 20 }}>No dispatched challan found.</Text>
      </View>
    );
  }

  function handleDeliver() {
    const res = deliverInventoryMove(move!.id, me.n, { name, ph, photo, sign: signed, gps });
    if (typeof res === 'string') {
      Alert.alert('Missing info', res);
      return;
    }
    Alert.alert('Delivered', `${res.dc?.no} delivered · signed by ${res.pod?.name}.`);
    router.back();
  }

  return (
    <View style={styles.root}>
      <V101Header title="Proof of delivery" showBack showBell={false} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <V101Card highlight>
          <Text style={styles.title}>{move.dc?.no || move.id} · {lead?.n || move.lead}</Text>
          <Text style={styles.sub}>{move.lines.map(l => `${l.qty} × ${l.item}`).join(', ')}</Text>
        </V101Card>

        <Text style={styles.lbl}>Received by *</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Site engineer / storekeeper name" />

        <Text style={styles.lbl}>Receiver phone</Text>
        <TextInput style={styles.input} keyboardType="phone-pad" value={ph} onChangeText={setPh} />

        <Text style={styles.lbl}>Photo of goods at site</Text>
        <PrimaryButton
          small
          variant="outline"
          icon="camera"
          label={photo ? `✓ ${photo}` : 'Take or attach site photo'}
          onPress={() => setPhoto(`pod_${move.dc?.no || move.id}.jpg`)}
        />

        <Text style={styles.lbl}>Receiver signature</Text>
        <Pressable
          style={[styles.sigBox, signed && styles.sigBoxOn]}
          onPress={() => setSigned(s => !s)}
        >
          <Feather name={signed ? 'check-circle' : 'edit-3'} size={20} color={signed ? Colors.primary : Colors.textMuted} />
          <Text style={styles.sigTxt}>{signed ? 'Signature captured ✓ (tap to clear)' : 'Tap to capture receiver signature'}</Text>
        </Pressable>

        <Text style={styles.lbl}>GPS location</Text>
        <PrimaryButton
          small
          variant="outline"
          icon="map-pin"
          label={gps || 'Capture GPS fix at site'}
          onPress={() => setGps('17.4239, 78.4738 · ±8 m · inside 200 m site radius')}
        />

        <PrimaryButton label="Mark delivered" icon="check" onPress={handleDeliver} style={{ marginTop: 18 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 40 },
  title: { fontFamily: FontFamily.bold, fontSize: 15, color: Colors.primary },
  sub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 3 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 12, marginBottom: 5 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  sigBox: {
    height: 92,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sigBoxOn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  sigTxt: { fontFamily: FontFamily.medium, fontSize: 12.5, color: Colors.textMuted },
});
