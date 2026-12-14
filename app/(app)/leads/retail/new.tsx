import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../../../src/auth/store';
import { canEditMasters } from '../../../../src/auth/roles';
import {
  Colors,
  FontFamily,
  Radius,
  formatLakhCrore,
  inr,
} from '../../../../src/components/theme';
import { V101Header } from '../../../../src/components/v101/V101Header';
import {
  KvRow,
  PrimaryButton,
  SerifDisplay,
  TagPill,
  V101Card,
  toneForBand,
} from '../../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../../src/components/v101/V101Sheets';
import {
  RETAIL_BIZ_TYPES,
  RETAIL_BRANDS,
  RETAIL_CYLINDER_SIZES,
  RETAIL_PRICE_LIST,
  calcRetailLead,
} from '../../../../src/v101/calcs';
import { personForRole, useV101Store, V101_OPTIONS } from '../../../../src/v101/store';
import type { RetailCylinderLine } from '../../../../src/v101/types';

export default function NewRetailLeadScreen() {
  const { src } = useLocalSearchParams<{ src?: string }>();
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const me = personForRole(roleKey);
  const { createLead } = useV101Store();

  const [company, setCompany] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Telangana');
  const [contact, setContact] = useState('');
  const [desig, setDesig] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [bizType, setBizType] = useState('Hotel');
  const [bizOther, setBizOther] = useState('');
  const [vendor, setVendor] = useState('');
  const [lines, setLines] = useState<RetailCylinderLine[]>([
    { brand: 'Indane', bo: '', type: '19 kg', qty: 0, cur: 0, cd: 0, our: '', od: 0 },
  ]);

  const [picker, setPicker] = useState<{
    kind: 'state' | 'biz' | 'brand' | 'cyl';
    lineIdx?: number;
  } | null>(null);

  const calc = useMemo(() => calcRetailLead(lines), [lines]);

  function handleSave() {
    if (!company.trim()) {
      Alert.alert('Required', 'Company / business name is required.');
      return;
    }
    if (!phone.trim() && !email.trim()) {
      Alert.alert('Required', 'Add a mobile number or an email.');
      return;
    }
    if (lines.some(l => !(Number(l.qty) > 0))) {
      Alert.alert('Check quantities', 'Cylinders per month must be greater than 0.');
      return;
    }

    const equipLabel = lines.map(l => `${l.type} ${l.brand === 'Others' ? l.bo || 'Other' : l.brand} × ${l.qty}`).join(' + ');
    const lead = createLead(
      {
        seg: 'retail',
        n: company.trim(),
        city: city.trim() || 'Hyderabad',
        state: stateName,
        plant: 'Hotels, hospitals & laundries',
        equip: equipLabel,
        fuel: 'LPG cylinders',
        biz: bizType === 'Other' ? bizOther.trim() || 'Other' : bizType,
        vendor: vendor.trim(),
        contact: contact.trim() || 'Contact',
        desig: desig.trim(),
        phone: phone.trim(),
        email: email.trim(),
        lines,
        score: calc.score,
        band: calc.band,
        src: src || 'Field visit',
        owner: me.n,
      },
      me.n,
    );
    Alert.alert('Saved', `${lead.id} saved · Deal ${formatLakhCrore(calc.dealYr)}/yr · Score ${calc.score}`);
    router.replace({ pathname: '/(app)/leads/retail/[id]', params: { id: lead.id } } as never);
  }

  return (
    <View style={styles.root}>
      <V101Header
        title="New lead"
        showBack
        showBell={false}
        rightText="Save"
        onRightText={handleSave}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>RETAIL BUSINESS</Text>
        <SerifDisplay prefix="Retail " emphasis="lead" size={24} />

        <Text style={styles.lbl}>Company / business name *</Text>
        <TextInput style={styles.input} value={company} onChangeText={setCompany} placeholder="e.g. Minerva Grand" />

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>City / area</Text>
            <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="e.g. Kompally" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>State</Text>
            <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'state' })}>
              <Text style={styles.selectTxt} numberOfLines={1}>{stateName}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Contact</Text>
            <TextInput style={styles.input} value={contact} onChangeText={setContact} placeholder="Name" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Designation</Text>
            <TextInput style={styles.input} value={desig} onChangeText={setDesig} placeholder="Owner, Chef…" />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Mobile</Text>
            <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="98XXX XXXXX" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Email</Text>
            <TextInput style={styles.input} keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="optional" />
          </View>
        </View>

        <Text style={styles.lbl}>Business type *</Text>
        <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'biz' })}>
          <Text style={styles.selectTxt}>{bizType}</Text>
          <Feather name="chevron-down" size={14} color={Colors.textMuted} />
        </Pressable>
        {bizType === 'Other' ? (
          <TextInput style={[styles.input, { marginTop: 6 }]} value={bizOther} onChangeText={setBizOther} placeholder="Type of business" />
        ) : null}

        <Text style={styles.lbl}>Existing vendor name</Text>
        <TextInput style={styles.input} value={vendor} onChangeText={setVendor} placeholder="Vendor or 'New connection'" />

        <Text style={styles.secHdr}>Cylinders — one line per brand and type</Text>
        {lines.map((ln, idx) => {
          const defPrice = RETAIL_PRICE_LIST.rows[ln.type]?.[0] || 1690;
          return (
            <V101Card key={idx}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={styles.lineHdr}>Line {idx + 1}</Text>
                {lines.length > 1 ? (
                  <Pressable onPress={() => setLines(cur => cur.filter((_, k) => k !== idx))}>
                    <Text style={{ color: Colors.red, fontSize: 12, fontFamily: FontFamily.semibold }}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Existing brand</Text>
                  <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'brand', lineIdx: idx })}>
                    <Text style={styles.selectTxt}>{ln.brand}</Text>
                    <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Cylinder</Text>
                  <Pressable style={styles.selectBox} onPress={() => setPicker({ kind: 'cyl', lineIdx: idx })}>
                    <Text style={styles.selectTxt}>{ln.type}</Text>
                    <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              {ln.brand === 'Others' ? (
                <TextInput
                  style={[styles.input, { marginTop: 6 }]}
                  value={ln.bo || ''}
                  onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, bo: v } : x)))}
                  placeholder="Write brand name"
                />
              ) : null}

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Qty / month</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={ln.qty ? String(ln.qty) : ''}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, qty: Number(v) || 0 } : x)))}
                    placeholder="0"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Their price ₹</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={ln.cur ? String(ln.cur) : ''}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, cur: Number(v) || 0 } : x)))}
                    placeholder="incl. GST"
                  />
                </View>
              </View>

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Our price ₹</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={ln.our === '' ? '' : String(ln.our)}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, our: v === '' ? '' : Number(v) || 0 } : x)))}
                    placeholder={String(defPrice)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Discount we offer ₹</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={ln.od ? String(ln.od) : ''}
                    onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, od: Number(v) || 0 } : x)))}
                    placeholder="0"
                  />
                </View>
              </View>
            </V101Card>
          );
        })}

        <PrimaryButton
          label="+ Add cylinder line"
          variant="outline"
          small
          onPress={() => setLines(cur => [...cur, { brand: cur[cur.length - 1]?.brand || 'Indane', type: '47.5 kg', qty: 0, our: '', od: 0 }])}
        />

        {/* Summary Card */}
        <V101Card highlight style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={styles.lineHdr}>
              {isAdmin ? 'Deal & margin · Admin only' : `Deal value · ${RETAIL_PRICE_LIST.asOf} price list`}
            </Text>
            <TagPill label={`${calc.band} ${calc.score}`} tone={toneForBand(calc.band)} />
          </View>
          {isAdmin ? <KvRow label="Margin / month" value={`₹${inr(calc.mMo)}`} valueColor={Colors.primary} /> : null}
          <KvRow label="Deal value / month" value={formatLakhCrore(calc.dealMo)} />
          <KvRow label="Deal value / year" value={formatLakhCrore(calc.dealYr)} valueColor={Colors.primary} />
          <KvRow label="Cylinders / month" value={inr(calc.cyl)} last />
        </V101Card>

        <PrimaryButton label="Save lead" icon="check" onPress={handleSave} style={{ marginTop: 10 }} />
      </ScrollView>

      <PickerSheet
        visible={picker?.kind === 'state'}
        title="State"
        options={V101_OPTIONS.lists.state.filter(s => s.t !== 'All states').map(s => ({ value: s.t, label: s.t }))}
        selected={stateName}
        onSelect={setStateName}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'biz'}
        title="Business type"
        options={RETAIL_BIZ_TYPES.map(b => ({ value: b, label: b }))}
        selected={bizType}
        onSelect={setBizType}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'brand'}
        title="Existing cylinder brand"
        options={RETAIL_BRANDS.map(b => ({ value: b, label: b }))}
        selected={picker?.lineIdx != null ? lines[picker.lineIdx]?.brand || '' : ''}
        onSelect={v => {
          if (picker?.lineIdx == null) return;
          setLines(cur => cur.map((x, k) => (k === picker.lineIdx ? { ...x, brand: v } : x)));
        }}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker?.kind === 'cyl'}
        title="Cylinder size"
        options={RETAIL_CYLINDER_SIZES.map(c => ({ value: c, label: c }))}
        selected={picker?.lineIdx != null ? lines[picker.lineIdx]?.type || '' : ''}
        onSelect={v => {
          if (picker?.lineIdx == null) return;
          setLines(cur => cur.map((x, k) => (k === picker.lineIdx ? { ...x, type: v } : x)));
        }}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 42 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.7, color: Colors.primary, marginBottom: 4 },
  secHdr: { fontFamily: FontFamily.bold, fontSize: 12.5, textTransform: 'uppercase', color: Colors.primary, marginTop: 16, marginBottom: 8 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text, marginTop: 8, marginBottom: 4 },
  lineHdr: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 10, paddingVertical: 8, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
});
