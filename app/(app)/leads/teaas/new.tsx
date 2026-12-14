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
import {
  Colors,
  FontFamily,
  Radius,
  formatLakhCrore,
  inr,
} from '../../../../src/components/theme';
import { V101Header } from '../../../../src/components/v101/V101Header';
import {
  FilterChip,
  KvRow,
  PrimaryButton,
  SerifDisplay,
  TagPill,
  V101Card,
  toneForBand,
} from '../../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../../src/components/v101/V101Sheets';
import {
  TEAAS_BIO_TYPES,
  TEAAS_TENURES,
  calcTeaasLead,
  teaasEquipForPlant,
} from '../../../../src/v101/calcs';
import { personForRole, useV101Store, V101_OPTIONS } from '../../../../src/v101/store';
import type { TeaasEquipmentLine } from '../../../../src/v101/types';

export default function NewTeaasLeadScreen() {
  const { src } = useLocalSearchParams<{ src?: string }>();
  const user = useAuthStore(s => s.user);
  const me = personForRole(user?.role.key);
  const { createLead } = useV101Store();

  const [company, setCompany] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Telangana');
  const [contact, setContact] = useState('');
  const [desig, setDesig] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [plant, setPlant] = useState('Dairy');

  const [teq, setTeq] = useState<TeaasEquipmentLine[]>([
    { t: 'Boiler', steam: 2000, hrs: 16, dpm: 26, dpy: 310 },
  ]);

  const [gas, setGas] = useState(true);
  const [bio, setBio] = useState(false);
  const [bioType, setBioType] = useState('');
  const [curFuel, setCurFuel] = useState('Furnace oil (FO)');
  const [curQty, setCurQty] = useState('');
  const [curUnit, setCurUnit] = useState<'L' | 'kg' | 'SCM'>('L');
  const [curPrice, setCurPrice] = useState('');
  const [tariffSteam, setTariffSteam] = useState('');
  const [tariffKcal, setTariffKcal] = useState('');
  const [tenure, setTenure] = useState<number>(10);

  const [picker, setPicker] = useState<'state' | 'plant' | 'fuel' | 'bio' | 'addEq' | null>(null);

  const calc = useMemo(
    () =>
      calcTeaasLead({
        teq,
        cur: { fuel: curFuel, qty: Number(curQty) || 0, price: Number(curPrice) || 0 },
        tariff: { steam: Number(tariffSteam) || 0, kcal: Number(tariffKcal) || 0 },
        desig,
        contact,
        email,
        st: 'New',
      }),
    [teq, curFuel, curQty, curPrice, tariffSteam, tariffKcal, desig, contact, email],
  );

  function handleSave() {
    if (!company.trim()) {
      Alert.alert('Required', 'Company name is required.');
      return;
    }
    if (!teq.length) {
      Alert.alert('Required', 'Add at least one boiler or heater.');
      return;
    }
    if (!gas && !bio) {
      Alert.alert('Required', 'Pick Gas, Biomass, or both.');
      return;
    }

    const lead = createLead(
      {
        seg: 'teaas',
        n: company.trim(),
        city: city.trim() || 'Hyderabad',
        state: stateName,
        plant,
        equip: teq.map(e => (e.t === 'Boiler' ? `${e.t} ${e.steam} kg/hr` : `${e.t} ${e.kcal || 0} kcal/hr`)).join(' · '),
        fuel: curFuel,
        contact: contact.trim() || 'Contact',
        desig: desig.trim(),
        phone: phone.trim(),
        email: email.trim(),
        teq,
        cur: { fuel: curFuel, qty: Number(curQty) || 0, unit: curUnit, price: Number(curPrice) || 0 },
        tariff: { steam: Number(tariffSteam) || 0, kcal: Number(tariffKcal) || 0 },
        tfuel: { gas, bio, bioType },
        tenure,
        score: calc.score,
        band: calc.band,
        savN: calc.saving && calc.saving > 0 ? Math.round(calc.saving) : 0,
        src: src || 'Field visit',
        owner: me.n,
      },
      me.n,
    );
    Alert.alert('Saved', `${lead.id} saved · Score ${calc.score} (${calc.band})`);
    router.replace({ pathname: '/(app)/leads/teaas/[id]', params: { id: lead.id } } as never);
  }

  return (
    <View style={styles.root}>
      <V101Header title="New lead" showBack showBell={false} rightText="Save" onRightText={handleSave} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>SAAS / TEAAS</Text>
        <SerifDisplay prefix="TEaaS " emphasis="lead" size={24} />

        <Text style={styles.lbl}>Company name *</Text>
        <TextInput style={styles.input} value={company} onChangeText={setCompany} placeholder="e.g. Sri Lakshmi Dairy" />

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>City</Text>
            <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="City" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>State</Text>
            <Pressable style={styles.selectBox} onPress={() => setPicker('state')}>
              <Text style={styles.selectTxt} numberOfLines={1}>{stateName}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <Text style={styles.lbl}>Industry *</Text>
        <Pressable style={styles.selectBox} onPress={() => setPicker('plant')}>
          <Text style={styles.selectTxt}>{plant}</Text>
          <Feather name="chevron-down" size={14} color={Colors.textMuted} />
        </Pressable>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 6 }}>
          <Text style={styles.secHdr}>Equipment ({teq.length})</Text>
          <Pressable onPress={() => setPicker('addEq')}>
            <Text style={{ fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.primary }}>+ Add equipment</Text>
          </Pressable>
        </View>

        {teq.map((e, idx) => (
          <V101Card key={idx}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={styles.lineHdr}>{idx + 1}. {e.t}</Text>
              <Pressable onPress={() => setTeq(cur => cur.filter((_, k) => k !== idx))}>
                <Text style={{ color: Colors.red, fontSize: 12, fontFamily: FontFamily.semibold }}>Remove</Text>
              </Pressable>
            </View>
            <View style={styles.row2}>
              {e.t === 'Boiler' ? (
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Steam kg/hr</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={e.steam ? String(e.steam) : ''}
                    onChangeText={v => setTeq(cur => cur.map((x, k) => (k === idx ? { ...x, steam: Number(v) || 0 } : x)))}
                  />
                </View>
              ) : (
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Heat kcal/hr</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={e.kcal ? String(e.kcal) : ''}
                    onChangeText={v => setTeq(cur => cur.map((x, k) => (k === idx ? { ...x, kcal: Number(v) || 0 } : x)))}
                  />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Hours / day</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={e.hrs ? String(e.hrs) : ''}
                  onChangeText={v => setTeq(cur => cur.map((x, k) => (k === idx ? { ...x, hrs: Number(v) || 0 } : x)))}
                />
              </View>
            </View>
          </V101Card>
        ))}

        <Text style={styles.secHdr}>Fuel & TEaaS tariff</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <FilterChip label="Gas" active={gas} onPress={() => setGas(v => !v)} />
          <FilterChip label="Biomass" active={bio} onPress={() => setBio(v => !v)} />
          {bio ? (
            <FilterChip label={bioType || 'Pick biomass'} active={!!bioType} onPress={() => setPicker('bio')} />
          ) : null}
        </View>

        <Text style={styles.lbl}>Current fuel</Text>
        <Pressable style={styles.selectBox} onPress={() => setPicker('fuel')}>
          <Text style={styles.selectTxt}>{curFuel}</Text>
          <Feather name="chevron-down" size={14} color={Colors.textMuted} />
        </Pressable>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Qty / month</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={curQty} onChangeText={setCurQty} placeholder="60000" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Price ₹/{curUnit}</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={curPrice} onChangeText={setCurPrice} placeholder="74.00" />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>₹ / tonne steam</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={tariffSteam} onChangeText={setTariffSteam} placeholder="boilers" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>₹ / 1,000 kcal</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={tariffKcal} onChangeText={setTariffKcal} placeholder="heaters" />
          </View>
        </View>

        <Text style={styles.lbl}>Contract tenure (years)</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {TEAAS_TENURES.map(t => (
            <FilterChip key={t} label={`${t} yrs`} active={tenure === t} onPress={() => setTenure(t)} />
          ))}
        </View>

        <V101Card highlight style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={styles.lineHdr}>TEaaS estimate</Text>
            <TagPill label={`${calc.band} ${calc.score}`} tone={toneForBand(calc.band)} />
          </View>
          <KvRow label="Heat load" value={`${inr(calc.kcal)} kcal/hr`} />
          <KvRow label="TEaaS bill / month" value={calc.bill ? formatLakhCrore(calc.bill) : '—'} />
          <KvRow label="Saving / month" value={calc.saving != null ? formatLakhCrore(calc.saving) : '—'} valueColor={Colors.primary} last />
        </V101Card>

        <PrimaryButton label="Save lead" icon="check" onPress={handleSave} style={{ marginTop: 10 }} />
      </ScrollView>

      <PickerSheet
        visible={picker === 'state'}
        title="State"
        options={V101_OPTIONS.lists.state.filter(s => s.t !== 'All states').map(s => ({ value: s.t, label: s.t }))}
        selected={stateName}
        onSelect={setStateName}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'plant'}
        title="Industry"
        options={V101_OPTIONS.lists.plantForm.map(p => ({ value: p.t, label: p.t, group: p.g }))}
        selected={plant}
        onSelect={setPlant}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'fuel'}
        title="Current fuel"
        options={V101_OPTIONS.lists.fuelForm.map(f => ({ value: f.t, label: f.t, group: f.g }))}
        selected={curFuel}
        onSelect={setCurFuel}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'bio'}
        title="Biomass type"
        options={TEAAS_BIO_TYPES.map(b => ({ value: b, label: b }))}
        selected={bioType}
        onSelect={setBioType}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'addEq'}
        title={`Add equipment (${plant})`}
        options={teaasEquipForPlant(plant).map(e => ({ value: e, label: e }))}
        selected=""
        onSelect={v => setTeq(cur => [...cur, { t: v, hrs: 16, dpm: 26, dpy: 310 }])}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 42 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.7, color: Colors.primary, marginBottom: 4 },
  secHdr: { fontFamily: FontFamily.bold, fontSize: 12.5, textTransform: 'uppercase', color: Colors.primary },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text, marginTop: 8, marginBottom: 4 },
  lineHdr: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 10, paddingVertical: 8, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
});
