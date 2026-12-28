import React, { useMemo, useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerAddQuotationScreen } from '../../../src/components/v101/ServerVendorsScreens';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius, inr } from '../../../src/components/theme';
import { PrimaryButton } from '../../../src/components/v101/V101UI';
import {
  GroupedItemPickerSheet,
  PickerSheet,
  ScanQuotationModal,
} from '../../../src/components/v101/V101Sheets';
import { useV101Store, V101_OPTIONS } from '../../../src/v101/store';

export default function AddQuotationScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewAddQuotationScreen />;
  return <ServerAddQuotationScreen />;
}

function PreviewAddQuotationScreen() {
  const { addVendorQuote, vendorItems, newItemRequests } = useV101Store();

  const [vendor, setVendor] = useState('Valves & instrumentation stockist (Secunderabad)');
  const [item, setItem] = useState('FM060000-D20 Madas Make, Gas Filter');
  const [price, setPrice] = useState('3180.00');
  const [unit, setUnit] = useState('No.');
  const [leadTime, setLeadTime] = useState('3 days');
  const [validTill, setValidTill] = useState('31-Dec-2026');
  const [note, setNote] = useState('MOQ 5; verify OEM packing before PO.');
  const [attachedFile, setAttachedFile] = useState<string | null>('WhatsApp quote (image) · 412 KB');
  const [scanOpen, setScanOpen] = useState(false);

  const [sheet, setSheet] = useState<'vendor' | 'item' | 'unit' | null>(null);

  const groupedOptions = useMemo(() => {
    const newReqs = (newItemRequests || []).map(r => ({
      value: r.name,
      label: r.name,
      group: 'NEW ITEMS',
      isNewRequest: true,
      badgeText: r.st === 'pending' ? 'Pending approval' : 'New',
      badgeTone: (r.st === 'pending' ? 'gld' : 'grn') as 'gld' | 'grn',
    }));
    const treeMap = V101_OPTIONS.tree as unknown as Record<string, Array<[string, string[]]>>;
    const catalog = Object.entries(treeMap).flatMap(([catName, subs]) =>
      subs.flatMap(([subName, list]) =>
        list.map(itName => ({
          value: itName,
          label: itName,
          group: `${catName} › ${subName}`.toUpperCase(),
        })),
      ),
    );
    return [...newReqs, ...catalog];
  }, [newItemRequests]);

  const compareHint = useMemo(() => {
    const existingGroup = vendorItems.find(g =>
      g.item.toLowerCase().includes(item.slice(0, 12).toLowerCase()),
    );
    if (!existingGroup || existingGroup.q.length === 0) return null;
    const numPrice = parseFloat(price);
    const prices = existingGroup.q.map(x => x.price).sort((a, b) => a - b);
    const l1 = prices[0];
    if (!Number.isFinite(numPrice) || numPrice <= 0) return null;
    if (numPrice <= l1) {
      const diff = l1 - numPrice;
      const pct = l1 > 0 ? ((diff / l1) * 100).toFixed(1) : '0.0';
      return `${existingGroup.q.length} other vendors already quote this item — joins as L1 (cheaper by ₹${inr(diff, 2)} · -${pct}%) on save.`;
    }
    const diff = numPrice - l1;
    const pct = l1 > 0 ? ((diff / l1) * 100).toFixed(1) : '0.0';
    const rank = prices.filter(p => p < numPrice).length + 1;
    return `${existingGroup.q.length} other vendors already quote this item — it joins the comparison as L${rank} · +₹${inr(diff, 2)} (+${pct}%) on save.`;
  }, [vendorItems, item, price]);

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
      pay: 'Against PI',
      price: p,
      gst: 18,
      qno: 'Q-2026-149',
      qdt: '03-Dec-2026',
      valid: validTill,
      st: 'Active',
      gstin: '27XXXXX0031A1Z5',
      note,
    });
    Alert.alert('Quotation saved', `${item} · ₹${p.toFixed(2)} added to price comparison.`);
    router.back();
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.topAction}>Cancel</Text>
        </Pressable>
        <Text style={styles.topTitle}>Add quotation</Text>
        <Pressable onPress={handleSaveQuote} hitSlop={8}>
          <Text style={styles.topAction}>Save</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.lbl}>Vendor</Text>
        <Pressable style={styles.dashedVendor} onPress={() => setSheet('vendor')}>
          <Text style={styles.dashedVendorTxt} numberOfLines={2}>{vendor}</Text>
          <Feather name="chevron-down" size={15} color={Colors.textMuted} />
        </Pressable>

        <Text style={styles.lbl}>Item / service *</Text>
        <Pressable style={[styles.selectBox, { borderColor: Colors.primary }]} onPress={() => setSheet('item')}>
          <Text style={styles.selectTxt} numberOfLines={2}>{item}</Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <Pressable onPress={() => router.push('/(app)/items/new-request')} style={{ marginTop: 6 }}>
          <Text style={{ fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted }}>
            Not in the list? <Text style={{ fontFamily: FontFamily.bold, color: Colors.primary }}>Create new item</Text>
          </Text>
        </Pressable>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Item price ₹</Text>
            <TextInput
              style={[styles.input, { borderColor: Colors.primary, fontFamily: FontFamily.bold }]}
              keyboardType="decimal-pad"
              value={price}
              onChangeText={setPrice}
              placeholder="3,180.00"
            />
          </View>
          <View style={{ flex: 0.7 }}>
            <Text style={styles.lbl}>Per</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('unit')}>
              <Text style={styles.selectTxt}>{unit}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Valid till</Text>
            <View style={styles.inlineWrap}>
              <TextInput style={styles.inlineInput} value={validTill} onChangeText={setValidTill} />
              <Feather name="calendar" size={14} color={Colors.textMuted} />
            </View>
          </View>
          <View style={{ flex: 0.85 }}>
            <Text style={styles.lbl}>Lead time</Text>
            <TextInput style={styles.input} value={leadTime} onChangeText={setLeadTime} />
          </View>
        </View>

        <Text style={styles.lbl}>Quotation file</Text>
        <View style={styles.row2}>
          <Pressable style={styles.fileBtn} onPress={() => setScanOpen(true)}>
            <Feather name="camera" size={15} color={Colors.text} />
            <Text style={styles.fileBtnTxt}>Camera</Text>
          </Pressable>
          <Pressable
            style={styles.fileBtn}
            onPress={() => setAttachedFile(`Quotation_${Date.now().toString().slice(-4)}.pdf`)}
          >
            <Feather name="upload" size={15} color={Colors.text} />
            <Text style={styles.fileBtnTxt}>Files</Text>
          </Pressable>
        </View>

        {attachedFile ? (
          <View style={styles.filePill}>
            <Feather name="file-text" size={14} color={Colors.primary} />
            <Text style={styles.filePillTxt} numberOfLines={1}>{attachedFile}</Text>
            <Text style={{ color: Colors.primary, fontFamily: FontFamily.bold }}>✓</Text>
          </View>
        ) : null}

        <Text style={styles.lbl}>Product note</Text>
        <TextInput style={styles.input} value={note} onChangeText={setNote} />

        {compareHint ? (
          <View style={styles.hintBox}>
            <Text style={styles.hintTxt}>{compareHint}</Text>
          </View>
        ) : null}

        <PrimaryButton label="Save quote" icon="check" onPress={handleSaveQuote} style={{ marginTop: 20 }} />
      </ScrollView>

      <ScanQuotationModal
        visible={scanOpen}
        vendorName={vendor}
        itemName={item}
        initialPrice={price}
        initialValidTill={validTill}
        attachedName={attachedFile}
        onConfirmValues={({ price: p, validTill: vt }) => {
          if (p.trim()) setPrice(p.trim());
          if (vt.trim()) setValidTill(vt.trim());
        }}
        onClose={() => setScanOpen(false)}
      />

      <PickerSheet
        visible={sheet === 'vendor'}
        title="Vendor"
        options={V101_OPTIONS.vendors.map(v => ({ value: v, label: v }))}
        selected={vendor}
        onSelect={setVendor}
        onClose={() => setSheet(null)}
      />
      <GroupedItemPickerSheet
        visible={sheet === 'item'}
        title="Item / service"
        items={groupedOptions}
        selected={item}
        onSelect={setItem}
        onCreateNewItem={() => router.push('/(app)/items/new-request')}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'unit'}
        title="Per"
        options={['No.', 'Kg', 'M', 'Set', 'L'].map(u => ({ value: u, label: u }))}
        selected={unit}
        onSelect={setUnit}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  topTitle: { fontFamily: FontFamily.bold, fontSize: 16.5, color: Colors.text },
  topAction: { fontFamily: FontFamily.semibold, fontSize: 13.5, color: Colors.primary },
  content: { padding: 14, paddingBottom: 40 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  inlineWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, gap: 8 },
  inlineInput: { flex: 1, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  dashedVendor: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderStyle: 'dashed', borderColor: Colors.borderStrong, borderRadius: Radius.md, backgroundColor: Colors.cream, paddingHorizontal: 12, paddingVertical: 11 },
  dashedVendorTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13, color: Colors.textMuted },
  row2: { flexDirection: 'row', gap: 10 },
  fileBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: Colors.border, borderRadius: 11, backgroundColor: '#FFF', paddingVertical: 10 },
  fileBtnTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  filePill: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, borderWidth: 1, borderColor: Colors.primary, backgroundColor: Colors.primarySoft, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8 },
  filePillTxt: { flex: 1, fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.primary },
  hintBox: { marginTop: 12, backgroundColor: Colors.primarySoft, borderRadius: Radius.md, padding: 12 },
  hintTxt: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.primary, lineHeight: 18 },
});
