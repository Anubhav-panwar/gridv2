import React, { useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerNewVendorScreen } from '../../../src/components/v101/ServerVendorsScreens';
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
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { FilterChip, PrimaryButton } from '../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../src/components/v101/V101Sheets';
import { useV101Store, V101_OPTIONS } from '../../../src/v101/store';
import { validateVendorStep1Input, validateVendorStep2Input } from '../../../src/utils/validation';

export default function NewVendorScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewNewVendorScreen />;
  return <ServerNewVendorScreen />;
}

function PreviewNewVendorScreen() {
  const { addVendor } = useV101Store();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [vtype, setVtype] = useState('Authorised dealer');
  const [cat, setCat] = useState('Filters & strainers');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');

  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('Sales engineer');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Telangana');

  const [selectedItems, setSelectedItems] = useState<string[]>([
    'Gas filter Madas FM060000-D20 (DN20, 6 bar)',
  ]);

  const [payTerms, setPayTerms] = useState('Against PI');
  const [leadTime, setLeadTime] = useState('5 days');
  const [docsOk, setDocsOk] = useState<Record<string, boolean>>({ GST: true, PAN: true });

  const [sheet, setSheet] = useState<'type' | 'cat' | 'pay' | 'items' | null>(null);

  function handleSaveVendor() {
    const err1 = validateVendorStep1Input({
      name,
      hasType: Boolean(vtype),
      hasCategory: Boolean(cat),
      gstin,
      pan,
    });
    if (err1) {
      Alert.alert('Required', err1);
      setStep(1);
      return;
    }
    const err2 = validateVendorStep2Input({
      phone: contactPhone,
      email: contactEmail,
    });
    if (err2) {
      Alert.alert('Check contacts', err2);
      setStep(2);
      return;
    }
    const nv = addVendor({
      name: name.trim(),
      shortName: shortName.trim() || name.trim().split(' ').slice(0, 2).join(' '),
      type: vtype,
      cat,
      city: city.trim() || 'Hyderabad',
      state: stateName,
      st: 'Active',
      gstin: gstin.trim() || '36XXXXX0032A1Z1',
      pan: pan.trim() || 'AAACV0032A',
      leadTime,
      payTerms,
      poCount: 0,
      creditLimit: '₹3,00,000',
      itemsQuoted: selectedItems.length,
      contacts: [{ name: contactName.trim() || 'Sales', role: contactRole, ph: contactPhone.trim() || '+91 98XXX XXXXX', mail: contactEmail.trim() }],
      approvals: Object.entries(docsOk).map(([k, ok]) => ({ name: k, ok, meta: ok ? 'verified' : 'pending' })),
      notes: 'Added via Mobile Grid.',
    });
    Alert.alert('Vendor saved', `${nv.id} · ${nv.name} added to directory.`);
    router.replace({ pathname: '/(app)/vendors/[id]', params: { id: nv.id } } as never);
  }

  return (
    <View style={styles.root}>
      <V101Header
        title={`New vendor · ${step} of 4`}
        showBack
        onBack={() => (step > 1 ? setStep((step - 1) as 1 | 2 | 3) : router.back())}
        showBell={false}
      />

      <View style={styles.stepBar}>
        {[1, 2, 3, 4].map(n => (
          <View key={n} style={[styles.stepSeg, n <= step && styles.stepSegOn]} />
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 1 ? (
          <>
            <Text style={styles.eyebrow}>STEP 1 OF 4 · IDENTITY</Text>
            <Text style={styles.lbl}>Vendor legal name *</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Bharat Gas Controls Pvt Ltd" />
            <Text style={styles.lbl}>Short display name</Text>
            <TextInput style={styles.input} value={shortName} onChangeText={setShortName} placeholder="e.g. Bharat Controls" />
            <Text style={styles.lbl}>Vendor type</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('type')}>
              <Text style={styles.selectTxt}>{vtype}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>
            <Text style={styles.lbl}>Category (BOQ head) *</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('cat')}>
              <Text style={styles.selectTxt}>{cat}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>GSTIN</Text>
                <TextInput style={styles.input} value={gstin} onChangeText={setGstin} placeholder="36XXXXX..." autoCapitalize="characters" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>PAN</Text>
                <TextInput style={styles.input} value={pan} onChangeText={setPan} placeholder="ABCDE1234F" autoCapitalize="characters" />
              </View>
            </View>
            <PrimaryButton
              label="Next: contacts & address ›"
              onPress={() => {
                const err1 = validateVendorStep1Input({
                  name,
                  hasType: Boolean(vtype),
                  hasCategory: Boolean(cat),
                  gstin,
                  pan,
                });
                if (err1) {
                  Alert.alert('Check Step 1', err1);
                  return;
                }
                setStep(2);
              }}
              style={{ marginTop: 18 }}
            />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.eyebrow}>STEP 2 OF 4 · CONTACTS & ADDRESS</Text>
            <Text style={styles.lbl}>Primary contact name</Text>
            <TextInput style={styles.input} value={contactName} onChangeText={setContactName} placeholder="Name" />
            <Text style={styles.lbl}>Role</Text>
            <TextInput style={styles.input} value={contactRole} onChangeText={setContactRole} />
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Mobile</Text>
                <TextInput style={styles.input} keyboardType="phone-pad" value={contactPhone} onChangeText={setContactPhone} placeholder="+91" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Email</Text>
                <TextInput style={styles.input} keyboardType="email-address" value={contactEmail} onChangeText={setContactEmail} placeholder="sales@..." />
              </View>
            </View>
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>City</Text>
                <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="City" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>State</Text>
                <TextInput style={styles.input} value={stateName} onChangeText={setStateName} />
              </View>
            </View>
            <PrimaryButton
              label="Next: items supplied ›"
              onPress={() => {
                const err2 = validateVendorStep2Input({
                  phone: contactPhone,
                  email: contactEmail,
                });
                if (err2) {
                  Alert.alert('Check contacts', err2);
                  return;
                }
                setStep(3);
              }}
              style={{ marginTop: 18 }}
            />
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.eyebrow}>STEP 3 OF 4 · ITEMS SUPPLIED</Text>
            <Text style={styles.lbl}>Selected Zoho items ({selectedItems.length})</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('items')}>
              <Text style={styles.selectTxt} numberOfLines={2}>
                {selectedItems.join(', ') || 'Select items…'}
              </Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>
            <Pressable onPress={() => router.push('/(app)/items/new-request')} style={{ marginTop: 12 }}>
              <Text style={styles.link}>+ Item not in list? Request a new item</Text>
            </Pressable>
            <PrimaryButton label="Next: commercial terms ›" onPress={() => setStep(4)} style={{ marginTop: 20 }} />
          </>
        ) : null}

        {step === 4 ? (
          <>
            <Text style={styles.eyebrow}>STEP 4 OF 4 · COMMERCIAL TERMS & DOCS</Text>
            <Text style={styles.lbl}>Payment terms</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('pay')}>
              <Text style={styles.selectTxt}>{payTerms}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>
            <Text style={styles.lbl}>Typical lead time</Text>
            <TextInput style={styles.input} value={leadTime} onChangeText={setLeadTime} placeholder="e.g. 5 days" />

            <Text style={styles.lbl}>Compliance documents verified</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {['GST', 'PAN', 'MSME / Udyam', 'Cancelled cheque', 'OEM letter', 'PESO'].map(doc => (
                <FilterChip
                  key={doc}
                  label={doc}
                  active={!!docsOk[doc]}
                  onPress={() => setDocsOk(cur => ({ ...cur, [doc]: !cur[doc] }))}
                />
              ))}
            </View>

            <PrimaryButton label="Save vendor · add first quotation" onPress={handleSaveVendor} style={{ marginTop: 22 }} />
          </>
        ) : null}
      </ScrollView>

      <PickerSheet
        visible={sheet === 'type'}
        title="Vendor type"
        options={V101_OPTIONS.lists.vtype.map(v => ({ value: v.t, label: v.t }))}
        selected={vtype}
        onSelect={setVtype}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'cat'}
        title="Category (BOQ head)"
        options={V101_OPTIONS.lists.vcat.filter(v => !/^All/.test(v.t)).map(v => ({ value: v.t, label: v.t }))}
        selected={cat}
        onSelect={setCat}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'pay'}
        title="Payment terms"
        options={V101_OPTIONS.lists.pay.map(v => ({ value: v.t, label: v.t }))}
        selected={payTerms}
        onSelect={setPayTerms}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'items'}
        title="Items supplied"
        multi
        options={(Object.values(V101_OPTIONS.tree) as unknown as Array<Array<[string, string[]]>>).flat().flatMap(sub => sub[1].map((it: string) => ({ value: it, label: it, group: sub[0] })))}
        selected={selectedItems}
        onConfirmMulti={setSelectedItems}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  stepBar: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  stepSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.border },
  stepSegOn: { backgroundColor: Colors.primary },
  content: { padding: 14, paddingBottom: 40 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.7, color: Colors.primary, marginBottom: 6 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
  link: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary },
});
