import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerAddQuotationScreen } from '../../../src/components/v101/ServerVendorsScreens';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import NativeScreens from '../../../src/design/NativeScreens';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { PrimaryButton } from '../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../src/components/v101/V101Sheets';
import { useV101Store, V101_OPTIONS } from '../../../src/v101/store';

export default function AddQuotationScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewAddQuotationScreen />;
  return <ServerAddQuotationScreen />;
}

function PreviewAddQuotationScreen() {
  const { addVendorQuote } = useV101Store();

  const [vendor, setVendor] = useState('Gas-train dealer – Madas (Mumbai)');
  const [item, setItem] = useState('Gas filter Madas FM060000-D20 (DN20, 6 bar)');
  const [price, setPrice] = useState('');
  const [gst, setGst] = useState('18');
  const [leadTime, setLeadTime] = useState('5 days');
  const [payTerms, setPayTerms] = useState('Against PI');
  const [qno, setQno] = useState('Q-2026-149');
  const [validTill, setValidTill] = useState('31-Dec-2026');
  const [take, setTake] = useState(0);
  const [scanOpen, setScanOpen] = useState(false);

  const [sheet, setSheet] = useState<'vendor' | 'item' | 'terms' | null>(null);

  function handleSaveQuote() {
    const p = parseFloat(price);
    if (!p || p <= 0) {
      Alert.alert('Price required', 'Enter quoted ₹ / unit price.');
      return;
    }
    addVendorQuote(item, {
      v: vendor,
      city: vendor.includes('Secunderabad') ? 'Secunderabad' : 'Mumbai',
      role: 'Sales engineer',
      ph: '+91 98XXX XXXXX',
      mail: 'sales@vendor.in',
      lead: leadTime,
      pay: payTerms,
      price: p,
      gst: gst.trim() ? Number(gst) : 18,
      qno,
      qdt: '03-Dec-2026',
      valid: validTill,
      st: 'Active',
      gstin: '27XXXXX0031A1Z5',
    });
    Alert.alert('Quotation saved', `${item} · ₹${p.toFixed(2)} added to price comparison.`);
    router.back();
  }

  return (
    <View style={styles.root}>
      <V101Header title="Add quotation" showBack showBell={false} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable style={styles.scanBanner} onPress={() => setScanOpen(true)}>
          <Feather name="camera" size={20} color={Colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.scanTitle}>Scan quotation PDF / photo</Text>
            <Text style={styles.scanSub}>Review a sample scan and confirm the details</Text>
          </View>
          <Feather name="chevron-right" size={18} color={Colors.primary} />
        </Pressable>

        <Text style={styles.lbl}>Vendor *</Text>
        <Pressable style={styles.selectBox} onPress={() => setSheet('vendor')}>
          <Text style={styles.selectTxt} numberOfLines={1}>{vendor}</Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <Text style={styles.lbl}>Item / service *</Text>
        <Pressable style={styles.selectBox} onPress={() => setSheet('item')}>
          <Text style={styles.selectTxt} numberOfLines={2}>{item}</Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Price ₹ / unit *</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={price} onChangeText={setPrice} placeholder="3049.65" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>GST %</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={gst} onChangeText={setGst} />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Lead time</Text>
            <TextInput style={styles.input} value={leadTime} onChangeText={setLeadTime} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Payment terms</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('terms')}>
              <Text style={styles.selectTxt}>{payTerms}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Quotation no.</Text>
            <TextInput style={styles.input} value={qno} onChangeText={setQno} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Valid till</Text>
            <TextInput style={styles.input} value={validTill} onChangeText={setValidTill} />
          </View>
        </View>

        <PrimaryButton label="Save quote" icon="check" onPress={handleSaveQuote} style={{ marginTop: 20 }} />
      </ScrollView>

      {scanOpen && <Modal visible animationType="slide" onRequestClose={() => setScanOpen(false)}>
        <NativeScreens key={take} start={50} showList={false} exit={()=>setScanOpen(false)} actions={{
          Cancel: () => setScanOpen(false),
          Flash: () => Alert.alert('Sample scan', 'This preview uses the supplied sample quotation.'),
          Retake: () => setTake(t=>t+1),
          'Use these values': () => {
            setVendor('Valves & instrumentation stockist (Secunderabad)');
            setItem('FM060000-D20 Madas Gas Filter');
            setPrice('3180.00');
            setValidTill('31-Dec-2026');
            setScanOpen(false);
          },
        }}/>
      </Modal>}

      <PickerSheet
        visible={sheet === 'vendor'}
        title="Vendor"
        options={V101_OPTIONS.vendors.map(v => ({ value: v, label: v }))}
        selected={vendor}
        onSelect={setVendor}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'item'}
        title="Item / service"
        options={(Object.values(V101_OPTIONS.tree) as unknown as Array<Array<[string, string[]]>>).flat().flatMap(sub => sub[1].map((it: string) => ({ value: it, label: it, group: sub[0] })))}
        selected={item}
        onSelect={setItem}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'terms'}
        title="Payment terms"
        options={V101_OPTIONS.lists.pay.map(p => ({ value: p.t, label: p.t }))}
        selected={payTerms}
        onSelect={setPayTerms}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 40 },
  scanBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.primarySoft,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderSoft,
    padding: 13,
    marginBottom: 10,
  },
  scanTitle: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.primary },
  scanSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
  scanModal: { flex: 1, backgroundColor: '#14201B', justifyContent: 'space-between', padding: 20, paddingVertical: 48 },
  scanFrame: { flex: 1, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.gold, borderRadius: 18, alignItems: 'center', justifyContent: 'center', padding: 24, marginBottom: 20 },
  scanHint: { fontFamily: FontFamily.bold, fontSize: 15, color: '#FFF', marginTop: 14 },
  scanDetected: { fontFamily: FontFamily.medium, fontSize: 13, color: '#BCE0CA', textAlign: 'center', marginTop: 8 },
});
