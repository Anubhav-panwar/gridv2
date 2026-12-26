import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerMaterialRequestScreen } from '../../../src/components/v101/ServerInventoryScreens';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../../src/auth/store';
import { canManageTeam } from '../../../src/auth/roles';
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { FilterChip, PrimaryButton, V101Card } from '../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../src/components/v101/V101Sheets';
import { computeInventorySnapshot, personForRole, useV101Store } from '../../../src/v101/store';

const PURPOSES = ['Installation at site', 'Trial / on approval', 'Supply against order', 'Replacement', 'Return to vendor'];

export default function MaterialRequestScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewMaterialRequestScreen />;
  return <ServerMaterialRequestScreen />;
}

function PreviewMaterialRequestScreen() {
  const user = useAuthStore(s => s.user);
  const canApprove = canManageTeam(user?.role.key || 'MEMBER');
  const me = personForRole(user?.role.key);

  const { leads, invMoves, createInventoryIssue } = useV101Store();
  const snap = computeInventorySnapshot(invMoves);
  const stocked = snap.stocked();

  const [leadId, setLeadId] = useState(leads[0]?.id || 'L-0412');
  const [wh, setWh] = useState<'LBN' | 'DLP'>('LBN');
  const [purpose, setPurpose] = useState(PURPOSES[0]);
  const [note, setNote] = useState('');
  const [lines, setLines] = useState([{ item: stocked[0] || 'Riello Gas Burner FS20', qty: '1' }]);

  const [sheet, setSheet] = useState<{ kind: 'lead' | 'item'; idx?: number } | null>(null);

  const leadObj = leads.find(l => l.id === leadId);

  function handleSend() {
    if (!leadId) {
      Alert.alert('Required', 'Select a customer first.');
      return;
    }
    const validLines = lines
      .filter(l => l.item && Number(l.qty) > 0)
      .map(l => ({ item: l.item, qty: Number(l.qty) }));
    if (!validLines.length) {
      Alert.alert('Missing items', 'Add at least one item with quantity > 0.');
      return;
    }
    const created = createInventoryIssue({ lead: leadId, wh, purpose, note, lines: validLines }, me.n, canApprove);
    Alert.alert(
      created.st === 'approved' ? 'Approved & reserved' : 'Request sent',
      `${created.id} (${created.st}) created for ${leadObj?.n || leadId}.`,
    );
    router.back();
  }

  return (
    <View style={styles.root}>
      <V101Header title="Request material" showBack showBell={false} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.sub}>
          {canApprove
            ? 'Manager / Admin request — approved and reserved immediately.'
            : 'Sent to Manager / Admin for approval before store dispatch.'}
        </Text>

        <Text style={styles.lbl}>Customer *</Text>
        <Pressable style={styles.selectBox} onPress={() => setSheet({ kind: 'lead' })}>
          <Text style={styles.selectTxt} numberOfLines={1}>{leadObj ? `${leadObj.n} · ${leadObj.city}` : 'Pick customer…'}</Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <Text style={styles.lbl}>From warehouse *</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <FilterChip label="LB Nagar" active={wh === 'LBN'} onPress={() => setWh('LBN')} />
          <FilterChip label="Dulapally" active={wh === 'DLP'} onPress={() => setWh('DLP')} />
        </View>

        <Text style={styles.lbl}>Purpose *</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {PURPOSES.map(p => (
            <FilterChip key={p} label={p} active={purpose === p} onPress={() => setPurpose(p)} />
          ))}
        </View>

        <Text style={styles.lbl}>Items *</Text>
        {lines.map((l, idx) => (
          <V101Card key={idx}>
            <Pressable style={styles.selectBox} onPress={() => setSheet({ kind: 'item', idx })}>
              <Text style={styles.selectTxt} numberOfLines={2}>{l.item}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>
            <Text style={styles.avail}>
              LB Nagar {snap.avail(l.item, 'LBN')} free · Dulapally {snap.avail(l.item, 'DLP')} free
            </Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={l.qty}
              onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, qty: v } : x)))}
              placeholder="Quantity"
            />
          </V101Card>
        ))}

        <PrimaryButton
          small
          variant="outline"
          icon="plus"
          label="Add another item"
          onPress={() => setLines(cur => [...cur, { item: stocked[1] || stocked[0], qty: '1' }])}
        />

        <Text style={styles.lbl}>Note</Text>
        <TextInput
          style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
          multiline
          value={note}
          onChangeText={setNote}
          placeholder="Site readiness, delivery window…"
        />

        <PrimaryButton label="Send request" icon="send" onPress={handleSend} style={{ marginTop: 18 }} />
      </ScrollView>

      <PickerSheet
        visible={sheet?.kind === 'lead'}
        title="Pick customer"
        options={leads.map(l => ({ value: l.id, label: l.n, sub: `${l.id} · ${l.city}` }))}
        selected={leadId}
        onSelect={setLeadId}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet?.kind === 'item'}
        title="Pick stocked item"
        options={stocked.map(it => ({ value: it, label: it, sub: `LBN ${snap.avail(it, 'LBN')} · DLP ${snap.avail(it, 'DLP')} free` }))}
        selected={sheet?.idx != null ? lines[sheet.idx]?.item || '' : ''}
        onSelect={v => {
          if (sheet?.idx == null) return;
          setLines(cur => cur.map((x, k) => (k === sheet.idx ? { ...x, item: v } : x)));
        }}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 40 },
  sub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginBottom: 8 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 5 },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  avail: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.primary, marginVertical: 6 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 10, paddingVertical: 8, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
});
