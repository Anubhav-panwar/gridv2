import React, { useMemo, useState } from 'react';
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
import { SiteCheckinMapCanvas } from '../../../../src/components/v101/V101MapCanvas';
import { calcIndustrialEstimate, cadenceDays } from '../../../../src/v101/calcs';
import { addDaysISO, personForRole, useV101Store, V101_OPTIONS, V101_PEOPLE, V101_TODAY } from '../../../../src/v101/store';
import type { LeadStage } from '../../../../src/v101/types';

export default function NewIndustrialLeadScreen() {
  const { src } = useLocalSearchParams<{ src?: string }>();
  const user = useAuthStore(s => s.user);
  const me = personForRole(user?.role.key);
  const { createLead } = useV101Store();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [savedId, setSavedId] = useState<string | null>(null);

  // Step 1
  const [company, setCompany] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Telangana');
  const [plant, setPlant] = useState('Asphalt / hot mix plants');
  const [otherPlant, setOtherPlant] = useState('');
  const [equip, setEquip] = useState<string[]>(['Dryer drum burner']);
  const [otherEquip, setOtherEquip] = useState('');
  const [contact, setContact] = useState('');
  const [desig, setDesig] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [sitePinned, setSitePinned] = useState(false);

  // Step 2
  const [fuel, setFuel] = useState('Furnace oil (FO)');
  const [dailyUse, setDailyUse] = useState('');
  const [unit, setUnit] = useState<'L/day' | 'L/hr' | 'L/month'>('L/day');
  const [hours, setHours] = useState('10');
  const [mobility, setMobility] = useState('Fixed');

  // Step 3
  const [stage, setStage] = useState<LeadStage>('New');
  const [owner, setOwner] = useState(me.n);
  const [source, setSource] = useState(src || 'Field visit');
  const [note, setNote] = useState('');

  // Sheets
  const [sheet, setSheet] = useState<'state' | 'plant' | 'equip' | 'fuel' | 'stage' | 'owner' | null>(null);
  const [mapModal, setMapModal] = useState(false);

  const liveEst = useMemo(
    () =>
      calcIndustrialEstimate({
        fuel,
        dailyUse: Number(dailyUse) || 0,
        unit,
        hours: Number(hours) || 10,
        desig,
        contact,
        email,
        stage,
      }),
    [fuel, dailyUse, unit, hours, desig, contact, email, stage],
  );

  const equipForSelectedPlant = useMemo(() => {
    const map = V101_OPTIONS.eq as Record<string, string[]>;
    const list = map[plant] || ['Burner', 'Boiler', 'Furnace'];
    return [...list, 'Other — write the equipment'];
  }, [plant]);

  function handleSave() {
    if (!company.trim()) {
      Alert.alert('Missing company', 'Company name is required.');
      setStep(1);
      return;
    }
    const created = createLead(
      {
        seg: 'ind',
        n: company.trim(),
        city: city.trim() || 'Hyderabad',
        state: stateName,
        plant: plant === 'Other' ? otherPlant || 'Other' : plant,
        equip: [...equip, otherEquip].filter(Boolean).join(' · ') || 'Process heating',
        contact: contact.trim() || 'Primary Contact',
        desig: desig.trim(),
        phone: phone.trim() || '+91 98XXX XXXXX',
        email: email.trim(),
        fuel,
        dailyUse: Number(dailyUse) || 0,
        unit,
        hours: Number(hours) || 10,
        st: stage,
        owner,
        src: source,
        note: note.trim(),
      },
      me.n,
    );
    setSavedId(created.id);
  }

  if (savedId) {
    return (
      <View style={styles.root}>
        <V101Header title="Saved" showBack={false} showBell={false} />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.savedHero}>
            <View style={styles.checkBadge}>
              <Feather name="check" size={26} color="#FFF" />
            </View>
            <SerifDisplay prefix={company} size={26} />
            <Text style={styles.savedSub}>{savedId} · {city || 'Hyderabad'}, {stateName}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              <TagPill label={`${liveEst.band} ${liveEst.score}`} tone={toneForBand(liveEst.band)} />
              <TagPill label={stage} tone="blue" />
            </View>
          </View>

          <V101Card highlight>
            <KvRow label="Estimated saving / mo" value={formatLakhCrore(liveEst.savMo)} valueColor={Colors.primary} />
            <KvRow label="LPG draw / month" value={`${inr(liveEst.kgMo)} kg`} mono />
            <KvRow label="CO₂ avoided / year" value={`${inr(liveEst.co2YearT)} t`} />
            <KvRow label="Follow-up created" value={addDaysISO(V101_TODAY, cadenceDays(stage))} last />
          </V101Card>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton label="Open lead" onPress={() => router.replace({ pathname: '/(app)/leads/industrial/[id]', params: { id: savedId } } as never)} style={{ flex: 1 }} />
            <PrimaryButton label="Done" variant="outline" onPress={() => router.replace('/(app)/leads')} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <V101Header
        title={`New lead · ${step} of 3`}
        showBack
        onBack={() => (step > 1 ? setStep((step - 1) as 1 | 2) : router.back())}
        showBell={false}
        rightText="Save draft"
        onRightText={() => Alert.alert('Draft saved', 'Saved offline on this device. Will sync when online.')}
      />

      {/* Step Indicator */}
      <View style={styles.stepBar}>
        {[1, 2, 3].map(n => (
          <Pressable key={n} style={[styles.stepSeg, n <= step && styles.stepSegOn]} onPress={() => setStep(n as 1 | 2 | 3)} />
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 1 ? (
          <>
            <Text style={styles.eyebrow}>STEP 1 OF 3 · SITE, PLANT & CONTACT</Text>
            <Text style={styles.lbl}>Company name *</Text>
            <TextInput style={styles.input} value={company} onChangeText={setCompany} placeholder="e.g. SLMI Infra Projects Pvt Ltd" />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>City / industrial area *</Text>
                <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="e.g. Jeedimetla" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>State</Text>
                <Pressable style={styles.selectBox} onPress={() => setSheet('state')}>
                  <Text style={styles.selectTxt} numberOfLines={1}>{stateName}</Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </Pressable>
              </View>
            </View>

            <Pressable style={styles.mapBtn} onPress={() => setMapModal(true)}>
              <Feather name="map-pin" size={15} color={Colors.primary} />
              <Text style={styles.mapBtnTxt}>
                {sitePinned ? '✓ Site pin saved · 200 m radius' : 'Pin site location on map (optional)'}
              </Text>
            </Pressable>

            <Text style={styles.lbl}>Plant type (industry) *</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('plant')}>
              <Text style={styles.selectTxt} numberOfLines={1}>{plant}</Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>
            {plant === 'Other' ? (
              <TextInput style={[styles.input, { marginTop: 6 }]} value={otherPlant} onChangeText={setOtherPlant} placeholder="Write the industry name…" />
            ) : null}

            <Text style={styles.lbl}>Main equipment ({equip.length} selected)</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('equip')}>
              <Text style={styles.selectTxt} numberOfLines={1}>
                {equip.length ? equip.join(', ') : 'Select equipment…'}
              </Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Other equipment (if not listed)</Text>
            <TextInput style={styles.input} value={otherEquip} onChangeText={setOtherEquip} placeholder="Optional custom equipment" />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Contact name</Text>
                <TextInput style={styles.input} value={contact} onChangeText={setContact} placeholder="Name" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Designation</Text>
                <TextInput style={styles.input} value={desig} onChangeText={setDesig} placeholder="Director / GM / Eng." />
              </View>
            </View>
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Mobile</Text>
                <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="+91 98XXX" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Email</Text>
                <TextInput style={styles.input} keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="optional" />
              </View>
            </View>

            <PrimaryButton label="Next: fuel & consumption ›" onPress={() => setStep(2)} style={{ marginTop: 18 }} />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.eyebrow}>STEP 2 OF 3 · FUEL & CONSUMPTION</Text>
            <Text style={styles.lbl}>Current fuel *</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('fuel')}>
              <Text style={styles.selectTxt}>{fuel}</Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Unit</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
              {(['L/day', 'L/hr', 'L/month'] as const).map(u => (
                <FilterChip key={u} label={u} active={unit === u} onPress={() => setUnit(u)} />
              ))}
            </View>

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Consumption ({unit})</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={dailyUse} onChangeText={setDailyUse} placeholder="e.g. 5000" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Operating hrs / day</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={hours} onChangeText={setHours} placeholder="10" />
              </View>
            </View>

            <Text style={styles.lbl}>Plant mobility</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {['Fixed', 'Portable / Mobile', 'Semi-portable'].map(m => (
                <FilterChip key={m} label={m} active={mobility === m} onPress={() => setMobility(m)} />
              ))}
            </View>

            <V101Card highlight style={{ marginTop: 16 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary }}>Live estimate & priority score</Text>
                <TagPill label={`${liveEst.band} ${liveEst.score}`} tone={toneForBand(liveEst.band)} />
              </View>
              <KvRow label="Monthly LPG eq." value={`${inr(liveEst.kgMo)} kg`} mono />
              <KvRow label="Est. customer saving / mo" value={formatLakhCrore(liveEst.savMo)} valueColor={Colors.primary} />
              <KvRow label="CO₂ avoided / year" value={`${inr(liveEst.co2YearT)} t`} last />
            </V101Card>

            <PrimaryButton label="Next: pipeline & evidence ›" onPress={() => setStep(3)} style={{ marginTop: 16 }} />
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.eyebrow}>STEP 3 OF 3 · PIPELINE & EVIDENCE</Text>
            <Text style={styles.lbl}>Stage</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('stage')}>
              <Text style={styles.selectTxt}>{stage}</Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>
            <Text style={styles.hint}>
              Next follow-up auto-suggested for {addDaysISO(V101_TODAY, cadenceDays(stage))} (+{cadenceDays(stage)} d cadence)
            </Text>

            <Text style={styles.lbl}>Sales engineer (owner)</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('owner')}>
              <Text style={styles.selectTxt}>{owner}</Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Lead source</Text>
            <TextInput style={styles.input} value={source} onChangeText={setSource} />

            <Text style={styles.lbl}>Notes / burner findings</Text>
            <TextInput style={[styles.input, { minHeight: 86, textAlignVertical: 'top' }]} multiline value={note} onChangeText={setNote} placeholder="Observations at plant, decision timeline, fuel supplier…" />

            <PrimaryButton label="Save lead" icon="check" onPress={handleSave} style={{ marginTop: 18 }} />
          </>
        ) : null}
      </ScrollView>

      {/* Site Pin Modal */}
      <Modal visible={mapModal} transparent animationType="slide" onRequestClose={() => setMapModal(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMapModal(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Site location (200 m radius)</Text>
          <SiteCheckinMapCanvas mode="onsite" height={175} />
          <PrimaryButton
            label="Use my current location · Pin set"
            icon="navigation"
            variant="outline"
            onPress={() => { setSitePinned(true); setMapModal(false); }}
          />
          <PrimaryButton
            label="Confirm pin"
            onPress={() => { setSitePinned(true); setMapModal(false); }}
            style={{ marginTop: 8 }}
          />
        </View>
      </Modal>

      <PickerSheet
        visible={sheet === 'state'}
        title="State"
        options={V101_OPTIONS.lists.state.filter(x => x.t !== 'All states').map(x => ({ value: x.t, label: x.t }))}
        selected={stateName}
        onSelect={setStateName}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'plant'}
        title="Plant type (industry)"
        options={V101_OPTIONS.lists.plantForm.map(x => ({ value: x.t, label: x.t, group: x.g }))}
        selected={plant}
        onSelect={v => {
          setPlant(v);
          const nextEq = (V101_OPTIONS.eq as Record<string, string[]>)[v] || [];
          setEquip(nextEq.slice(0, 1));
        }}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'equip'}
        title={`Main equipment · ${plant}`}
        multi
        options={equipForSelectedPlant.map(e => ({ value: e, label: e }))}
        selected={equip}
        onConfirmMulti={vals => setEquip(vals.filter(v => !/^Other/.test(v)))}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'fuel'}
        title="Current fuel"
        options={V101_OPTIONS.lists.fuelForm.map(x => ({ value: x.t, label: x.t, group: x.g }))}
        selected={fuel}
        onSelect={setFuel}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'stage'}
        title="Lead stage"
        options={V101_OPTIONS.lists.stage.filter(x => x.t !== 'All stages').map(x => ({ value: x.t, label: x.t }))}
        selected={stage}
        onSelect={v => setStage(v as LeadStage)}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'owner'}
        title="Sales engineer"
        options={V101_PEOPLE.map(p => ({ value: p.n, label: `${p.n} (${p.r})` }))}
        selected={owner}
        onSelect={setOwner}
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
  hint: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.primary, marginTop: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
  mapBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: Colors.primarySoft, borderRadius: Radius.md, padding: 11, marginTop: 12 },
  mapBtnTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.primary },
  savedHero: { alignItems: 'center', paddingVertical: 18 },
  checkBadge: { width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  savedSub: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.textMuted, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 10 },
});
