import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../../../src/auth/store';
import { isValidEmail, isValidPhone } from '../../../../src/utils/validation';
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
import { usePreviewStore } from '../../../../src/mocks/preview-store';
import type { TeaasEquipmentLine } from '../../../../src/v101/types';
import {
  checkDuplicateLead,
  createLead,
  getLeadReferenceLookups,
  previewLeadEstimate,
  resolveArchivedLeadMasterOptions,
  resolveLeadTypeId,
  toNumber,
  updateLead,
  type LeadCalculation,
  type ServerLead,
} from '../../../../src/services/leads';
import { notifyLeadAssigned } from '../../../../src/services/notificationEvents';

type ServerThermalLine = {
  equipmentTypeId: string;
  otherName: string;
  steamKgPerHour: string;
  heatKcalPerHour: string;
  hoursPerDay: string;
  workingDaysPerMonth: string;
};

export default function NewTeaasLeadScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  const { src, sourceId, leadTypeId } = useLocalSearchParams<{
    src?: string;
    sourceId?: string;
    leadTypeId?: string;
  }>();
  return __DEV__ && preview ? (
    <PreviewNewTeaasLeadScreen src={src} />
  ) : (
    <ServerTeaasLeadForm
      initialSrc={src}
      initialSourceId={sourceId}
      initialLeadTypeId={leadTypeId}
    />
  );
}

export function ServerTeaasLeadForm({
  initialSrc,
  initialSourceId,
  initialLeadTypeId,
  editLead,
}: {
  initialSrc?: string;
  initialSourceId?: string;
  initialLeadTypeId?: string;
  editLead?: ServerLead;
}) {
  const isEdit = !!editLead;
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const client = useQueryClient();

  const lookupsQuery = useQuery({
    queryKey: ['lead-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getLeadReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });
  const lookups = lookupsQuery.data;
  const baseOptions = lookups?.options;

  const archivedQuery = useQuery({
    queryKey: ['lead-archived-masters-teaas', editLead?.id, !!baseOptions],
    queryFn: ({ signal }) => resolveArchivedLeadMasterOptions(editLead, baseOptions, signal),
    enabled: isEdit && !!baseOptions && !!editLead,
  });

  const options = useMemo(() => {
    if (!baseOptions) return undefined;
    const arch = archivedQuery.data;
    if (!arch || (!arch.extraPlants.length && !arch.extraEquipment.length && !arch.extraFuels.length)) {
      return baseOptions;
    }
    return {
      ...baseOptions,
      'plant-types': [...(baseOptions['plant-types'] || []), ...arch.extraPlants],
      'equipment-types': [...(baseOptions['equipment-types'] || []), ...arch.extraEquipment],
      fuels: [...(baseOptions.fuels || []), ...arch.extraFuels],
    };
  }, [baseOptions, archivedQuery.data]);

  const resolvedLeadTypeId =
    editLead?.leadTypeId || initialLeadTypeId || resolveLeadTypeId(options, 'teaas') || '';
  const defaultSourceId =
    editLead?.sourceId || initialSourceId || options?.['lead-sources']?.[0]?.id || '';

  const [company, setCompany] = useState(editLead?.companyName || '');
  const [city, setCity] = useState(editLead?.city || '');
  const [stateId, setStateId] = useState(editLead?.stateId || '');
  const [contact, setContact] = useState(editLead?.contactName || '');
  const [desig, setDesig] = useState(editLead?.designation || '');
  const [phone, setPhone] = useState(editLead?.phone || '');
  const [email, setEmail] = useState(editLead?.email || '');
  const [plantTypeId, setPlantTypeId] = useState(editLead?.plantTypeId || '');
  const [teq, setTeq] = useState<ServerThermalLine[]>(() =>
    editLead?.thermalEquipment?.length
      ? editLead.thermalEquipment.map(item => ({
          equipmentTypeId: item.equipmentTypeId || '',
          otherName: item.otherName || '',
          steamKgPerHour: item.steamKgPerHour != null ? String(item.steamKgPerHour) : '',
          heatKcalPerHour: item.heatKcalPerHour != null ? String(item.heatKcalPerHour) : '',
          hoursPerDay: item.hoursPerDay != null ? String(item.hoursPerDay) : '16',
          workingDaysPerMonth: item.workingDaysPerMonth != null ? String(item.workingDaysPerMonth) : '26',
        }))
      : [],
  );

  const [proposedGas, setProposedGas] = useState(true);
  const [proposedBio, setProposedBio] = useState(false);
  const [biomassTypeId, setBiomassTypeId] = useState(editLead?.biomassTypeId || '');
  const [fuelId, setFuelId] = useState(editLead?.fuelId || '');
  const [curQty, setCurQty] = useState(
    editLead?.currentFuelQuantity != null ? String(editLead.currentFuelQuantity) : '',
  );
  const [curPrice, setCurPrice] = useState(
    editLead?.currentFuelPrice != null ? String(editLead.currentFuelPrice) : '',
  );
  const [tariffSteam, setTariffSteam] = useState(
    editLead?.steamTariff != null ? String(editLead.steamTariff) : '',
  );
  const [tariffKcal, setTariffKcal] = useState(
    editLead?.heatTariff != null ? String(editLead.heatTariff) : '',
  );
  const [tenure, setTenure] = useState<number>(
    editLead?.tenureYears != null ? Number(editLead.tenureYears) || 10 : 10,
  );
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<'state' | 'plant' | 'fuel' | 'bio' | 'addEq' | null>(null);

  const eqTypes = options?.['equipment-types'] || [];
  const mappedEquipIds = useMemo(() => {
    const mappings = options?.['plant-equipment-mappings'] || [];
    const ids = new Set<string>();
    if (plantTypeId) {
      for (const m of mappings) {
        if (m.plantTypeId === plantTypeId && m.active !== false && m.equipmentTypeId) {
          ids.add(String(m.equipmentTypeId));
        }
      }
    }
    return ids;
  }, [options, plantTypeId]);
  const mappedEquipOptions = useMemo(() => {
    if (!mappedEquipIds.size) return eqTypes.map(e => ({ value: e.id, label: e.name || e.code || e.id }));
    const mapped = eqTypes
      .filter(e => mappedEquipIds.has(e.id))
      .map(e => ({ value: e.id, label: `${e.name || e.code || e.id} (mapped)` }));
    const rest = eqTypes
      .filter(e => !mappedEquipIds.has(e.id))
      .map(e => ({ value: e.id, label: e.name || e.code || e.id }));
    return [...mapped, ...rest];
  }, [eqTypes, mappedEquipIds]);
  const gasFuel = useMemo(
    () => (options?.fuels || []).find(f => /lpg|gas/i.test(`${f.code || ''} ${f.name || ''}`)),
    [options?.fuels],
  );
  const bioFuel = useMemo(
    () => (options?.fuels || []).find(f => /bio|briq|pellet/i.test(`${f.code || ''} ${f.name || ''}`)),
    [options?.fuels],
  );

  useEffect(() => {
    if (!options) return;
    if (!isEdit && !stateId && lookups?.states?.length) {
      const ts = lookups.states.find(s => /telangana/i.test(s.name || '')) || lookups.states[0];
      if (ts) setStateId(ts.id);
    }
    if (!isEdit && !plantTypeId && options['plant-types']?.length) {
      const dairy =
        options['plant-types'].find(p => /dairy|food/i.test(p.name || '')) || options['plant-types'][0];
      if (dairy) setPlantTypeId(dairy.id);
    }
    if (!isEdit && !fuelId && options.fuels?.length) {
      const fo = options.fuels.find(f => /fo|furnace/i.test(f.code || f.name || '')) || options.fuels[0];
      if (fo) setFuelId(fo.id);
    }
    if (!isEdit && !teq.length && eqTypes.length) {
      const boiler = eqTypes.find(e => e.code === 'boiler' || /boiler/i.test(e.name || '')) || eqTypes[0];
      if (boiler) {
        setTeq([
          {
            equipmentTypeId: boiler.id,
            otherName: '',
            steamKgPerHour: '2000',
            heatKcalPerHour: '',
            hoursPerDay: '16',
            workingDaysPerMonth: '26',
          },
        ]);
      }
    }
    if (isEdit && editLead?.proposedFuelIds?.length) {
      if (gasFuel) setProposedGas(editLead.proposedFuelIds.includes(gasFuel.id));
      if (bioFuel) setProposedBio(editLead.proposedFuelIds.includes(bioFuel.id) || !!editLead.biomassTypeId);
    }
  }, [options, lookups?.states, eqTypes, isEdit, stateId, plantTypeId, fuelId, teq.length, editLead, gasFuel, bioFuel]);

  const isSteamEquipment = (equipmentTypeId: string) => {
    const eq = eqTypes.find(e => e.id === equipmentTypeId);
    return eq?.code === 'boiler' || /boiler/i.test(eq?.name || '');
  };

  const stateName = lookups?.states.find(s => s.id === stateId)?.name || 'Select state';
  const plantName = options?.['plant-types']?.find(p => p.id === plantTypeId)?.name || 'Select industry';
  const fuelObj = options?.fuels?.find(f => f.id === fuelId);
  const fuelName = fuelObj?.name || 'Select fuel';
  const fuelUnitCode = options?.units?.find(u => u.id === fuelObj?.unitId)?.code || 'unit';
  const bioName = options?.['biomass-types']?.find(b => b.id === biomassTypeId)?.name || '';

  const thermalPayload = useMemo(() => {
    return teq
      .filter(line => !!line.equipmentTypeId)
      .map(line => ({
        equipmentTypeId: line.equipmentTypeId,
        otherName: line.otherName.trim() || undefined,
        steamKgPerHour: isSteamEquipment(line.equipmentTypeId) && toNumber(line.steamKgPerHour, 0) > 0
          ? line.steamKgPerHour.trim()
          : undefined,
        heatKcalPerHour: !isSteamEquipment(line.equipmentTypeId) && toNumber(line.heatKcalPerHour, 0) > 0
          ? line.heatKcalPerHour.trim()
          : undefined,
        hoursPerDay: line.hoursPerDay.trim() || '16',
        workingDaysPerMonth: line.workingDaysPerMonth.trim() || '26',
      }));
  }, [teq, eqTypes]);

  const buildPayload = (forPreview = false): Record<string, unknown> => {
    const proposedFuelIds: string[] = [];
    if (proposedGas && gasFuel) proposedFuelIds.push(gasFuel.id);
    if (proposedBio && bioFuel) proposedFuelIds.push(bioFuel.id);
    const hasQty = curQty.trim().length > 0 && toNumber(curQty, -1) >= 0;
    const hasPrice = curPrice.trim().length > 0 && toNumber(curPrice, -1) >= 0;

    return {
      companyName: company.trim() || (forPreview ? 'Draft TEaaS Lead' : ''),
      leadTypeId: resolvedLeadTypeId,
      sourceId: defaultSourceId,
      city: city.trim() || undefined,
      stateId: stateId || undefined,
      contactName: contact.trim() || undefined,
      designation: desig.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      ownerId: editLead?.ownerId || user?.employeeId || undefined,
      plantTypeId: plantTypeId || undefined,
      fuelId: fuelId || undefined,
      thermalEquipment: thermalPayload.length ? thermalPayload : undefined,
      currentFuelQuantity: hasQty && hasPrice ? curQty.trim() : undefined,
      currentFuelUnitId: hasQty && hasPrice ? fuelObj?.unitId || undefined : undefined,
      currentFuelPrice: hasQty && hasPrice ? curPrice.trim() : undefined,
      steamTariff: toNumber(tariffSteam, 0) > 0 ? tariffSteam.trim() : undefined,
      heatTariff: toNumber(tariffKcal, 0) > 0 ? tariffKcal.trim() : undefined,
      proposedFuelIds: proposedFuelIds.length ? proposedFuelIds : undefined,
      biomassTypeId: proposedBio && biomassTypeId ? biomassTypeId : undefined,
      tenureYears: String(tenure),
    };
  };

  const [previewCalc, setPreviewCalc] = useState<LeadCalculation | null>(editLead?.calculation || null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedLeadTypeId || !thermalPayload.length) {
      setPreviewCalc(editLead?.calculation || null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      previewLeadEstimate(buildPayload(true), undefined, controller.signal)
        .then(res => {
          setPreviewCalc(res.data);
          setPreviewErr(null);
        })
        .catch(err => {
          if (err?.name === 'AbortError') return;
          setPreviewErr(err instanceof Error ? err.message : null);
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    resolvedLeadTypeId,
    defaultSourceId,
    thermalPayload,
    fuelId,
    curQty,
    curPrice,
    tariffSteam,
    tariffKcal,
    contact,
    desig,
    email,
  ]);

  async function handleSave() {
    if (!company.trim()) {
      Alert.alert('Required', 'Company name is required.');
      return;
    }
    if (!isEdit && !phone.trim() && !email.trim()) {
      Alert.alert('Required', 'Mobile number or email is required.');
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      Alert.alert('Invalid mobile', 'Enter a valid 10-digit mobile number.');
      return;
    }
    if (email.trim() && !isValidEmail(email)) {
      Alert.alert('Invalid email', 'Enter a valid email address.');
      return;
    }
    if (!plantTypeId) {
      Alert.alert('Required', 'Select an Industry.');
      return;
    }
    if (!teq.length) {
      Alert.alert('Required', 'Add at least one boiler or heater.');
      return;
    }
    const invalidEq = teq.find(e =>
      isSteamEquipment(e.equipmentTypeId)
        ? !(toNumber(e.steamKgPerHour, 0) > 0)
        : !(toNumber(e.heatKcalPerHour, 0) > 0),
    );
    if (invalidEq) {
      Alert.alert(
        'Check equipment capacity',
        isSteamEquipment(invalidEq.equipmentTypeId)
          ? 'Steam kg/hr must be more than 0 for every boiler.'
          : 'Heat kcal/hr must be more than 0 for every heater.',
      );
      return;
    }
    if (!proposedGas && !proposedBio) {
      Alert.alert('Required', 'Pick Gas, Biomass, or both.');
      return;
    }
    if (proposedBio && !biomassTypeId) {
      Alert.alert('Required', 'Pick a Biomass type.');
      return;
    }
    const qFilled = curQty.trim().length > 0;
    const pFilled = curPrice.trim().length > 0;
    if (qFilled !== pFilled) {
      Alert.alert('Check current fuel', 'Provide both current fuel quantity and price together, or leave both blank.');
      return;
    }
    if (!resolvedLeadTypeId || !defaultSourceId) {
      Alert.alert('Master data missing', 'Lead options are not ready yet.');
      return;
    }

    setSaving(true);
    try {
      if (!isEdit) {
        try {
          const dup = await checkDuplicateLead(company.trim());
          if (dup.data.duplicate && dup.data.lead) {
            setSaving(false);
            Alert.alert('Duplicate company', `${dup.data.lead.companyName} already exists.`);
            return;
          }
        } catch {
          // Non-blocking precheck
        }
      }

      const payload = buildPayload(false);
      const savedRes = isEdit && editLead
        ? await updateLead(editLead.id, { ...payload, version: editLead.version })
        : await createLead(payload);
      const saved = savedRes.data;
      if (!isEdit && saved.ownerId) {
        void notifyLeadAssigned({
          leadId: saved.id,
          companyName: saved.companyName || company.trim(),
          ownerId: saved.ownerId,
          actorName: user?.displayName || 'Teammate',
          actorUserId: user?.id,
          actorEmployeeId: user?.employeeId,
          version: saved.version,
        });
      }

      await Promise.all([
        client.invalidateQueries({ queryKey: ['leads-board'] }),
        client.invalidateQueries({ queryKey: ['lead', saved.id] }),
        client.invalidateQueries({ queryKey: ['today'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
        client.invalidateQueries({ queryKey: ['master-other-queue'] }),
        client.invalidateQueries({ queryKey: ['masters-sync'] }),
      ]);

      if (isEdit) {
        router.back();
        return;
      }
      const sScore = Math.round(toNumber(saved.score ?? previewCalc?.score, 0));
      const sBand = saved.priorityBand || previewCalc?.priorityBand || 'Low';
      Alert.alert('Saved', `${saved.code || saved.id} saved · Score ${sScore} (${sBand})`);
      router.replace({ pathname: '/(app)/leads/teaas/[id]', params: { id: saved.id } } as never);
    } catch (err) {
      Alert.alert('Unable to save lead', err instanceof Error ? err.message : 'Please check your inputs.');
    } finally {
      setSaving(false);
    }
  }

  const heatKcal = Math.round(toNumber(previewCalc?.heatKcalPerHour, 0));
  const billMo = toNumber(previewCalc?.monthlyBill, 0);
  const savMo = previewCalc?.monthlySavings != null ? toNumber(previewCalc.monthlySavings, 0) : null;
  const band = previewCalc?.priorityBand || 'Low';
  const score = Math.round(toNumber(previewCalc?.score, 0));

  return (
    <View style={styles.root}>
      <V101Header
        title={isEdit ? 'Edit TEaaS lead' : 'New lead'}
        showBack
        showBell={false}
        rightText={saving ? 'Saving…' : 'Save'}
        onRightText={saving ? undefined : () => void handleSave()}
      />

      {lookupsQuery.isPending ? (
        <View style={{ padding: 28, alignItems: 'center' }}>
          <ActivityIndicator color={Colors.primary} />
          <Text style={[styles.lbl, { color: Colors.textMuted }]}>Loading TEaaS options…</Text>
        </View>
      ) : (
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

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Contact</Text>
              <TextInput style={styles.input} value={contact} onChangeText={setContact} placeholder="Name" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Designation</Text>
              <TextInput style={styles.input} value={desig} onChangeText={setDesig} placeholder="MD / Plant Head" />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Mobile</Text>
              <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="+91 98XXX" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Email</Text>
              <TextInput
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                placeholder="optional"
              />
            </View>
          </View>

          <Text style={styles.lbl}>Industry *</Text>
          <Pressable style={styles.selectBox} onPress={() => setPicker('plant')}>
            <Text style={styles.selectTxt}>{plantName}</Text>
            <Feather name="chevron-down" size={14} color={Colors.textMuted} />
          </Pressable>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 6 }}>
            <Text style={styles.secHdr}>Equipment ({teq.length})</Text>
            <Pressable onPress={() => setPicker('addEq')}>
              <Text style={{ fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.primary }}>+ Add equipment</Text>
            </Pressable>
          </View>

          {teq.map((e, idx) => {
            const eqObj = eqTypes.find(x => x.id === e.equipmentTypeId);
            const eqLabel = eqObj?.name || 'Equipment';
            const steamMode = isSteamEquipment(e.equipmentTypeId);
            const showOtherName = !!e.otherName || /other/i.test(`${eqObj?.code || ''} ${eqLabel}`);
            return (
              <V101Card key={idx}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={styles.lineHdr}>{`${idx + 1}. ${eqLabel}`}</Text>
                  <Pressable onPress={() => setTeq(cur => cur.filter((_, k) => k !== idx))}>
                    <Text style={{ color: Colors.red, fontSize: 12, fontFamily: FontFamily.semibold }}>Remove</Text>
                  </Pressable>
                </View>
                {showOtherName ? (
                  <>
                    <Text style={styles.lbl}>Custom equipment name (queued for Admin)</Text>
                    <TextInput
                      style={styles.input}
                      value={e.otherName}
                      onChangeText={v => setTeq(cur => cur.map((x, k) => (k === idx ? { ...x, otherName: v } : x)))}
                      placeholder="Write the equipment"
                    />
                  </>
                ) : null}
                <View style={styles.row2}>
                  {steamMode ? (
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>Steam kg/hr *</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={e.steamKgPerHour}
                        onChangeText={v => setTeq(cur => cur.map((x, k) => (k === idx ? { ...x, steamKgPerHour: v } : x)))}
                      />
                    </View>
                  ) : (
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbl}>Heat kcal/hr *</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={e.heatKcalPerHour}
                        onChangeText={v => setTeq(cur => cur.map((x, k) => (k === idx ? { ...x, heatKcalPerHour: v } : x)))}
                      />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Hours / day</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={e.hoursPerDay}
                      onChangeText={v => setTeq(cur => cur.map((x, k) => (k === idx ? { ...x, hoursPerDay: v } : x)))}
                    />
                  </View>
                </View>
              </V101Card>
            );
          })}

          <Text style={[styles.secHdr, { marginTop: 14, marginBottom: 8 }]}>Fuel &amp; TEaaS tariff</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <FilterChip label="Gas" active={proposedGas} onPress={() => setProposedGas(v => !v)} />
            <FilterChip label="Biomass" active={proposedBio} onPress={() => setProposedBio(v => !v)} />
            {proposedBio ? (
              <FilterChip label={bioName || 'Pick biomass'} active={!!biomassTypeId} onPress={() => setPicker('bio')} />
            ) : null}
          </View>

          <Text style={styles.lbl}>Current fuel</Text>
          <Pressable style={styles.selectBox} onPress={() => setPicker('fuel')}>
            <Text style={styles.selectTxt}>{fuelName}</Text>
            <Feather name="chevron-down" size={14} color={Colors.textMuted} />
          </Pressable>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Qty / month ({fuelUnitCode})</Text>
              <TextInput style={styles.input} keyboardType="decimal-pad" value={curQty} onChangeText={setCurQty} placeholder="60000" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Price ₹/{fuelUnitCode}</Text>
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
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {TEAAS_TENURES.map(t => (
              <FilterChip key={t} label={`${t} yrs`} active={tenure === t} onPress={() => setTenure(t)} />
            ))}
          </View>

          <V101Card highlight style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <Text style={styles.lineHdr}>TEaaS estimate</Text>
              {previewCalc ? <TagPill label={`${band} ${score}`} tone={toneForBand(band)} /> : null}
            </View>
            {previewErr ? (
              <Text style={{ fontFamily: FontFamily.regular, fontSize: 12, color: Colors.red, marginBottom: 4 }}>
                {previewErr}
              </Text>
            ) : null}
            <KvRow label="Heat load" value={`${inr(heatKcal)} kcal/hr`} />
            <KvRow label="TEaaS bill / month" value={billMo > 0 ? formatLakhCrore(billMo) : '—'} />
            <KvRow label="Saving / month" value={savMo != null ? formatLakhCrore(savMo) : '—'} valueColor={Colors.primary} last />
          </V101Card>

          <PrimaryButton
            label={saving ? 'Saving lead…' : isEdit ? 'Save changes' : 'Save lead'}
            icon="check"
            disabled={saving}
            onPress={() => void handleSave()}
            style={{ marginTop: 10 }}
          />
        </ScrollView>
      )}

      <PickerSheet
        visible={picker === 'state'}
        title="State"
        options={(lookups?.states || []).map(s => ({ value: s.id, label: s.name || s.code || s.id }))}
        selected={stateId}
        onSelect={setStateId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'plant'}
        title="Industry"
        options={(options?.['plant-types'] || []).map(p => {
          const isOther = /other/i.test(`${p.code || ''} ${p.name || ''}`);
          const isArchived = p.active === false;
          const isMore = !isOther && !isArchived && Number(p.sortOrder ?? 0) >= 23;
          return {
            value: p.id,
            label: p.name || p.code || p.id,
            group: isOther ? 'Other' : isArchived ? 'Saved on lead' : isMore ? 'More plant types' : 'Plant types',
          };
        })}
        selected={plantTypeId}
        onSelect={setPlantTypeId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'fuel'}
        title="Current fuel"
        options={(options?.fuels || []).map(f => ({ value: f.id, label: f.name || f.code || f.id }))}
        selected={fuelId}
        onSelect={setFuelId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'bio'}
        title="Biomass type"
        options={(options?.['biomass-types'] || []).map(b => ({ value: b.id, label: b.name || b.code || b.id }))}
        selected={biomassTypeId}
        onSelect={setBiomassTypeId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'addEq'}
        title={`Add equipment (${plantName})`}
        options={mappedEquipOptions}
        selected=""
        onSelect={v =>
          setTeq(cur => [
            ...cur,
            {
              equipmentTypeId: v,
              otherName: '',
              steamKgPerHour: isSteamEquipment(v) ? '2000' : '',
              heatKcalPerHour: isSteamEquipment(v) ? '' : '500000',
              hoursPerDay: '16',
              workingDaysPerMonth: '26',
            },
          ])
        }
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

function PreviewNewTeaasLeadScreen({ src }: { src?: string }) {
  const user = useAuthStore(s => s.user);
  const me = personForRole(user?.role.key);
  const { createLead: createPreviewLead } = useV101Store();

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
    if (!phone.trim() && !email.trim()) {
      Alert.alert('Required', 'Add a mobile number or an email.');
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      Alert.alert('Invalid mobile', 'Enter a valid 10-digit mobile number.');
      return;
    }
    if (email.trim() && !isValidEmail(email)) {
      Alert.alert('Invalid email', 'Enter a valid email address.');
      return;
    }
    if (!teq.length) {
      Alert.alert('Required', 'Add at least one boiler or heater.');
      return;
    }
    const invalidEq = teq.find(e => (e.t === 'Boiler' ? !(Number(e.steam) > 0) : !(Number(e.kcal) > 0)));
    if (invalidEq) {
      Alert.alert(
        'Check equipment capacity',
        invalidEq.t === 'Boiler' ? 'Steam kg/hr must be more than 0.' : 'Heat kcal/hr must be more than 0.',
      );
      return;
    }
    if (!gas && !bio) {
      Alert.alert('Required', 'Pick Gas, Biomass, or both.');
      return;
    }
    if (bio && !bioType) {
      Alert.alert('Required', 'Pick a Biomass type.');
      return;
    }

    const lead = createPreviewLead(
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

        <Text style={styles.secHdr}>Contact (mobile or email *)</Text>
        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Contact person</Text>
            <TextInput style={styles.input} value={contact} onChangeText={setContact} placeholder="Plant head name" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Designation</Text>
            <TextInput style={styles.input} value={desig} onChangeText={setDesig} placeholder="Director / Manager" />
          </View>
        </View>
        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Mobile</Text>
            <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="+91 98..." />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Email</Text>
            <TextInput style={styles.input} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} placeholder="name@company.com" />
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

        <Text style={styles.secHdr}>Fuel &amp; TEaaS tariff</Text>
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
  root: { flex: 1, backgroundColor: '#FFFFFF' },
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
