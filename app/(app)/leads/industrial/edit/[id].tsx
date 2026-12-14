/**
 * M10A — Edit Industrial Lead
 * Pre-populates all editable fields from the existing lead.
 * PATCH /leads/industrial/:id — available to all authenticated roles.
 * Contacts array is replace-all when sent; omitting preserves existing.
 * Owner reassignment: Admin-only picker; non-Admin preserves existing owner.
 * After success: router.back() — detail screen reloads via useFocusEffect.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams, useNavigation } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useAuthStore } from '../../../../../src/auth/store';
import { request } from '../../../../../src/lib/api';
import { canEditMasters } from '../../../../../src/auth/roles';
import { Colors, FontSize, Radius, Spacing } from '../../../../../src/components/theme';
import type {
  IndustrialLeadDetail,
  UpdateIndustrialLeadPayload,
  PlantTypeMaster,
  FuelMaster,
  UserOption,
  PlantEquipmentMappingItem,
  EquipmentItem,
} from '../../../../../src/leads/industrial/types';
import {
  validateCompanyName,
  validateHoursPerDay,
  validateWorkingDays,
  validatePositiveNumber,
  validateContactEmail,
} from '../../../../../src/leads/industrial/utils';

// ─── Static option lists ─────────────────────────────────────────────────────

const INDIA_STATES = [
  'Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat',
  'Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh',
  'Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan',
  'Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal',
  'Delhi','Jammu & Kashmir','Ladakh','Puducherry','Chandigarh',
  'Dadra & Nagar Haveli','Lakshadweep','Andaman & Nicobar',
];

const MOBILITY_OPTIONS = [
  { value: 'FIXED',          label: 'Fixed' },
  { value: 'PORTABLE',       label: 'Portable / Mobile' },
  { value: 'SEMI_PORTABLE',  label: 'Semi-portable' },
];

const SOURCE_OPTIONS = [
  'Cold call','Walk-in','Referral','Website','Trade fair','Existing customer','Other',
];

// ─── Generic picker modal ────────────────────────────────────────────────────

type PickerOption = { value: string; label: string };

function PickerModal({
  visible, title, options, selectedValue, onSelect, onClose,
}: {
  visible: boolean;
  title: string;
  options: PickerOption[];
  selectedValue: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.modalOverlay} onPress={onClose} />
      <View style={styles.pickerSheet}>
        <View style={styles.pickerHandle} />
        <View style={styles.pickerHeader}>
          <Text style={styles.pickerTitle}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Feather name="x" size={20} color={Colors.textMuted} />
          </Pressable>
        </View>
        <ScrollView style={styles.pickerScroll} keyboardShouldPersistTaps="handled">
          <Pressable
            style={[styles.pickerItem, selectedValue === '' && styles.pickerItemActive]}
            onPress={() => { onSelect(''); onClose(); }}
          >
            <Text style={[styles.pickerItemText, selectedValue === '' && styles.pickerItemTextActive]}>
              — None —
            </Text>
            {selectedValue === '' && <Feather name="check" size={14} color={Colors.primary} />}
          </Pressable>
          {options.map(opt => (
            <Pressable
              key={opt.value}
              style={[styles.pickerItem, selectedValue === opt.value && styles.pickerItemActive]}
              onPress={() => { onSelect(opt.value); onClose(); }}
            >
              <Text style={[styles.pickerItemText, selectedValue === opt.value && styles.pickerItemTextActive]}>
                {opt.label}
              </Text>
              {selectedValue === opt.value && <Feather name="check" size={14} color={Colors.primary} />}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

// ─── Form field helpers ──────────────────────────────────────────────────────

function SectionHeader({ title }: { title: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <Text style={styles.fieldLabel}>
      {label}{required && <Text style={styles.fieldRequired}> *</Text>}
    </Text>
  );
}

function FieldInput({
  value, onChangeText, placeholder, multiline, keyboardType, autoCapitalize, editable, maxLength,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'email-address' | 'phone-pad';
  autoCapitalize?: 'none' | 'words' | 'sentences';
  editable?: boolean;
  maxLength?: number;
}) {
  return (
    <TextInput
      style={[styles.textInput, multiline && styles.textInputMulti, editable === false && styles.textInputDisabled]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={Colors.textLight}
      multiline={multiline}
      numberOfLines={multiline ? 3 : 1}
      keyboardType={keyboardType ?? 'default'}
      autoCapitalize={autoCapitalize ?? 'sentences'}
      editable={editable !== false}
      maxLength={maxLength}
      returnKeyType={multiline ? 'default' : 'done'}
    />
  );
}

function PickerButton({
  label, value, onPress, placeholder,
}: {
  label: string; value: string; onPress: () => void; placeholder?: string;
}) {
  return (
    <Pressable style={styles.pickerButton} onPress={onPress}>
      <Text style={[styles.pickerButtonText, !value && styles.pickerButtonPlaceholder]}>
        {value || placeholder || `Select ${label}…`}
      </Text>
      <Feather name="chevron-down" size={14} color={Colors.textMuted} />
    </Pressable>
  );
}

function FieldError({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <Text style={styles.fieldError}>{msg}</Text>;
}

// ─── Contact form type ───────────────────────────────────────────────────────

type ContactForm = {
  name: string;
  designation: string;
  phone: string;
  email: string;
  isPrimary: boolean;
};

function emptyContactForm(): ContactForm {
  return { name: '', designation: '', phone: '', email: '', isPrimary: false };
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function EditIndustrialLeadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, accessToken } = useAuthStore();
  const token = accessToken ?? '';
  const isAdmin = user ? canEditMasters(user.role.key) : false;
  const navigation = useNavigation();

  // Lead loading
  const [lead, setLead] = useState<IndustrialLeadDetail | null>(null);
  const [leadLoading, setLeadLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Master data (Admin-only endpoints degrade silently)
  const [plantTypes, setPlantTypes] = useState<PlantTypeMaster[]>([]);
  const [fuels, setFuels] = useState<FuelMaster[]>([]);
  const [plantEquipMappings, setPlantEquipMappings] = useState<PlantEquipmentMappingItem[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [mastersLoading, setMastersLoading] = useState(false);

  // ── Company fields ────────────────────────────────────────────────────────
  const [companyName, setCompanyName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [source, setSource] = useState('');
  const [remarks, setRemarks] = useState('');

  // ── Owner ─────────────────────────────────────────────────────────────────
  const [ownerId, setOwnerId] = useState('');
  const [ownerDisplay, setOwnerDisplay] = useState('');

  // ── Plant & Fuel ──────────────────────────────────────────────────────────
  const [plantTypeId, setPlantTypeId] = useState('');
  const [fuelId, setFuelId] = useState('');
  const [selectedEquipment, setSelectedEquipment] = useState<EquipmentItem[]>([]);
  const [plantMobility, setPlantMobility] = useState('');
  const [dailyMin, setDailyMin] = useState('');
  const [dailyMax, setDailyMax] = useState('');
  const [dailyUnit, setDailyUnit] = useState('');
  const [hoursPerDay, setHoursPerDay] = useState('');
  const [workingDays, setWorkingDays] = useState('');
  const [currentFuelPrice, setCurrentFuelPrice] = useState('');
  const [fuelNotes, setFuelNotes] = useState('');

  // ── Contacts ──────────────────────────────────────────────────────────────
  const [contacts, setContacts] = useState<ContactForm[]>([emptyContactForm()]);
  const [contactEmailErrs, setContactEmailErrs] = useState<string[]>(['']);

  // ── Validation errors ─────────────────────────────────────────────────────
  const [nameErr, setNameErr] = useState('');
  const [hoursErr, setHoursErr] = useState('');
  const [daysErr, setDaysErr] = useState('');
  const [dailyMinErr, setDailyMinErr] = useState('');
  const [dailyMaxErr, setDailyMaxErr] = useState('');
  const [fuelPriceErr, setFuelPriceErr] = useState('');

  // ── Submit + dirty ────────────────────────────────────────────────────────
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submittingRef = useRef(false);
  const [isDirty, setIsDirty] = useState(false);

  // ── Picker visibility ─────────────────────────────────────────────────────
  const [showState, setShowState] = useState(false);
  const [showPlantType, setShowPlantType] = useState(false);
  const [showFuel, setShowFuel] = useState(false);
  const [showMobility, setShowMobility] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [showOwner, setShowOwner] = useState(false);

  // ── Load lead ─────────────────────────────────────────────────────────────
  const loadLead = useCallback(async () => {
    setLeadLoading(true);
    setLoadError('');
    try {
      const data = await request<IndustrialLeadDetail>(`/leads/industrial/${id}`, {}, token);
      setLead(data);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load lead.');
    } finally {
      setLeadLoading(false);
    }
  }, [id, token]);

  useEffect(() => { void loadLead(); }, [loadLead]);

  // ── Load masters ──────────────────────────────────────────────────────────
  const loadMasters = useCallback(async () => {
    setMastersLoading(true);
    try {
      const promises: Promise<unknown>[] = [
        request<PlantTypeMaster[]>('/admin/masters/plant-types', {}, token),
        request<FuelMaster[]>('/admin/masters/fuels', {}, token),
        request<PlantEquipmentMappingItem[]>('/admin/masters/plant-equipment', {}, token),
      ];
      if (isAdmin) {
        promises.push(request<{ data: UserOption[] }>('/admin/users?limit=200', {}, token));
      }
      const results = await Promise.allSettled(promises);
      if (results[0].status === 'fulfilled') {
        setPlantTypes((results[0].value as PlantTypeMaster[]).filter(p => p.enabled));
      }
      if (results[1].status === 'fulfilled') {
        setFuels(results[1].value as FuelMaster[]);
      }
      if (results[2].status === 'fulfilled') {
        setPlantEquipMappings(results[2].value as PlantEquipmentMappingItem[]);
      }
      if (isAdmin && results[3]?.status === 'fulfilled') {
        setUserOptions((results[3].value as { data: UserOption[] }).data ?? []);
      }
    } finally {
      setMastersLoading(false);
    }
  }, [isAdmin, token]);

  useEffect(() => { void loadMasters(); }, [loadMasters]);

  // ── Pre-populate fields when lead loads ───────────────────────────────────
  useEffect(() => {
    if (!lead) return;

    setCompanyName(lead.companyName);
    setCity(lead.city ?? '');
    setState(lead.state ?? '');
    setAddress(lead.address ?? '');
    setGstin(lead.gstin ?? '');
    setSource(lead.source ?? '');
    setRemarks(lead.remarks ?? '');

    setOwnerId(lead.owner?.id ?? '');
    setOwnerDisplay(lead.owner?.displayName ?? '');

    const ind = lead.industrial;
    if (ind) {
      setPlantTypeId(ind.plantType?.id ?? '');
      setFuelId(ind.fuel?.id ?? '');
      setPlantMobility(ind.plantMobility ?? '');
      setDailyMin(ind.dailyMin ?? '');
      setDailyMax(ind.dailyMax ?? '');
      setDailyUnit(ind.dailyUnit ?? '');
      setHoursPerDay(ind.hoursPerDay ?? '');
      setWorkingDays(ind.workingDays != null ? String(ind.workingDays) : '');
      setCurrentFuelPrice(ind.currentFuelPrice ?? '');
      setFuelNotes(ind.fuelNotes ?? '');
      if (ind.equipmentJson && Array.isArray(ind.equipmentJson)) {
        setSelectedEquipment(ind.equipmentJson as EquipmentItem[]);
      }
    }

    if (lead.contacts.length > 0) {
      setContacts(lead.contacts.map(c => ({
        name: c.name,
        designation: c.designation ?? '',
        phone: c.phone ?? '',
        email: c.email ?? '',
        isPrimary: c.isPrimary,
      })));
      setContactEmailErrs(lead.contacts.map(() => ''));
    }

    setIsDirty(false); // reset dirty flag after pre-population
  }, [lead]);

  // ── Unsaved-changes guard ─────────────────────────────────────────────────
  useEffect(() => {
    // expo-router's useNavigation type doesn't expose 'beforeRemove' — cast to any.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const unsubscribe = (navigation as any).addListener('beforeRemove', (e: any) => {
      if (!isDirty || submitting) return;
      e.preventDefault();
      Alert.alert(
        'Discard changes?',
        'You have unsaved changes that will be lost.',
        [
          { text: 'Keep editing', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ],
      );
    });
    return unsubscribe;
  }, [navigation, isDirty, submitting]);

  // ── Equipment helpers ─────────────────────────────────────────────────────
  function toggleEquipment(eq: { id: string; name: string }) {
    setSelectedEquipment(prev => {
      const idx = prev.findIndex(s => s.equipmentId === eq.id);
      if (idx >= 0) return prev.filter((_, i) => i !== idx);
      return [...prev, { equipmentId: eq.id, name: eq.name, capacity: '' }];
    });
    setIsDirty(true);
  }

  function updateCapacity(equipmentId: string, capacity: string) {
    setSelectedEquipment(prev =>
      prev.map(s => s.equipmentId === equipmentId ? { ...s, capacity } : s),
    );
    setIsDirty(true);
  }

  // ── Contact helpers ───────────────────────────────────────────────────────
  function addContact() {
    setContacts(prev => [...prev, emptyContactForm()]);
    setContactEmailErrs(prev => [...prev, '']);
    setIsDirty(true);
  }

  function removeContact(idx: number) {
    setContacts(prev => prev.filter((_, i) => i !== idx));
    setContactEmailErrs(prev => prev.filter((_, i) => i !== idx));
    setIsDirty(true);
  }

  function updateContact(idx: number, field: keyof ContactForm, value: string | boolean) {
    setContacts(prev => prev.map((c, i) => i === idx ? { ...c, [field]: value } : c));
    setIsDirty(true);
  }

  function clearContactEmailErr(idx: number) {
    setContactEmailErrs(prev => prev.map((e, i) => i === idx ? '' : e));
  }

  // ── Validation ────────────────────────────────────────────────────────────
  function validateAll(): boolean {
    let ok = true;

    const ne = validateCompanyName(companyName);
    setNameErr(ne ?? '');
    if (ne) ok = false;

    const he = validateHoursPerDay(hoursPerDay);
    setHoursErr(he ?? '');
    if (he) ok = false;

    const de = validateWorkingDays(workingDays);
    setDaysErr(de ?? '');
    if (de) ok = false;

    const dmine = validatePositiveNumber(dailyMin);
    setDailyMinErr(dmine ?? '');
    if (dmine) ok = false;

    const dmaxe = validatePositiveNumber(dailyMax);
    setDailyMaxErr(dmaxe ?? '');
    if (dmaxe) ok = false;

    const fpe = validatePositiveNumber(currentFuelPrice);
    setFuelPriceErr(fpe ?? '');
    if (fpe) ok = false;

    const newEmailErrs = contacts.map(c => validateContactEmail(c.email) ?? '');
    setContactEmailErrs(newEmailErrs);
    if (newEmailErrs.some(e => e !== '')) ok = false;

    return ok;
  }

  // ── Submit (PATCH) ────────────────────────────────────────────────────────
  async function handleSubmit() {
    if (submittingRef.current) return;
    if (!validateAll()) return;

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');

    const builtContacts = contacts
      .filter(c => c.name.trim())
      .map(c => ({
        name: c.name.trim(),
        ...(c.designation.trim() && { designation: c.designation.trim() }),
        ...(c.phone.trim() && { phone: c.phone.trim() }),
        ...(c.email.trim() && { email: c.email.trim() }),
        isPrimary: c.isPrimary,
      }));

    const payload: UpdateIndustrialLeadPayload = {
      companyName: companyName.trim(),
      city: city.trim() || null,
      state: state || null,
      address: address.trim() || null,
      gstin: gstin.trim() || null,
      source: source || null,
      remarks: remarks.trim() || null,
      // Only send ownerId if set — avoids accidental owner disconnect
      ...(ownerId && { ownerId }),
      plantTypeId: plantTypeId || null,
      fuelId: fuelId || null,
      plantMobility: plantMobility || null,
      equipmentJson: selectedEquipment,
      dailyMin: dailyMin.trim() ? parseFloat(dailyMin) : null,
      dailyMax: dailyMax.trim() ? parseFloat(dailyMax) : null,
      dailyUnit: dailyUnit.trim() || null,
      hoursPerDay: hoursPerDay.trim() ? parseFloat(hoursPerDay) : null,
      workingDays: workingDays.trim() ? parseInt(workingDays, 10) : null,
      currentFuelPrice: currentFuelPrice.trim() ? parseFloat(currentFuelPrice) : null,
      fuelNotes: fuelNotes.trim() || null,
      contacts: builtContacts,
    };

    try {
      await request<IndustrialLeadDetail>(
        `/leads/industrial/${id}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token,
      );
      setIsDirty(false);
      submittingRef.current = false;
      setSubmitting(false);
      router.back(); // detail screen reloads via useFocusEffect
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save changes.');
      setSubmitting(false);
      submittingRef.current = false;
    }
  }

  // ── Derived display values ────────────────────────────────────────────────
  const selectedPlantType = plantTypes.find(p => p.id === plantTypeId);
  const selectedFuel = fuels.find(f => f.id === fuelId);
  const selectedMobility = MOBILITY_OPTIONS.find(m => m.value === plantMobility);
  const selectedOwner = userOptions.find(u => u.id === ownerId);

  const availableEquipment = plantEquipMappings
    .filter(m => m.plantTypeId === plantTypeId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(m => m.equipment)
    .filter(e => e.active);

  const plantTypeOptions: PickerOption[] = plantTypes.map(p => ({ value: p.id, label: p.name }));
  const fuelOptions: PickerOption[] = fuels
    .filter(f => f.group !== 'GASEOUS')
    .map(f => ({ value: f.id, label: `${f.name} (${f.unit})` }));
  const stateOptions: PickerOption[] = INDIA_STATES.map(s => ({ value: s, label: s }));
  const sourceOptions: PickerOption[] = SOURCE_OPTIONS.map(s => ({ value: s, label: s }));
  const ownerOptions: PickerOption[] = userOptions.map(u => ({ value: u.id, label: u.displayName }));

  // ── Loading / error states ────────────────────────────────────────────────
  if (leadLoading) {
    return (
      <View style={styles.centred}>
        <ActivityIndicator color={Colors.primary} size="large" />
        <Text style={styles.loadingText}>Loading lead…</Text>
      </View>
    );
  }

  if (loadError || !lead) {
    return (
      <View style={styles.centred}>
        <Feather name="wifi-off" size={36} color={Colors.textMuted} />
        <Text style={styles.errorTitle}>Couldn't load lead</Text>
        <Text style={styles.errorBody}>{loadError}</Text>
        <Pressable style={styles.retryBtn} onPress={() => void loadLead()}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <Stack.Screen
        options={{
          headerTitle: `Edit — ${lead.companyName}`,
          headerRight: () => (
            <Pressable onPress={() => void handleSubmit()} disabled={submitting} style={styles.headerSave}>
              {submitting
                ? <ActivityIndicator size="small" color={Colors.primary} />
                : <Text style={styles.headerSaveText}>Save</Text>}
            </Pressable>
          ),
        }}
      />

      {mastersLoading && (
        <View style={styles.mastersBar}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.mastersBarText}>Loading options…</Text>
        </View>
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Company ───────────────────────────────────────────────────── */}
        <SectionHeader title="Company" />
        <View style={styles.card}>
          <FieldLabel label="Company name" required />
          <FieldInput
            value={companyName}
            onChangeText={v => { setCompanyName(v); if (nameErr) setNameErr(''); setIsDirty(true); }}
            placeholder="e.g. SLMI Infra Projects Pvt Ltd"
            autoCapitalize="words"
            maxLength={200}
          />
          <FieldError msg={nameErr} />

          <FieldLabel label="City" />
          <FieldInput value={city} onChangeText={v => { setCity(v); setIsDirty(true); }} placeholder="e.g. Hyderabad" autoCapitalize="words" maxLength={120} />

          <FieldLabel label="State" />
          <PickerButton
            label="State"
            value={state}
            placeholder="Select state…"
            onPress={() => setShowState(true)}
          />

          <FieldLabel label="Address" />
          <FieldInput value={address} onChangeText={v => { setAddress(v); setIsDirty(true); }} placeholder="Site address" multiline maxLength={500} />

          <FieldLabel label="GSTIN" />
          <FieldInput
            value={gstin}
            onChangeText={v => { setGstin(v.toUpperCase()); setIsDirty(true); }}
            placeholder="e.g. 36AAAXX0000X1Z5"
            autoCapitalize="none"
            maxLength={15}
          />

          <FieldLabel label="Source" />
          <PickerButton label="Source" value={source} placeholder="Select source…" onPress={() => setShowSource(true)} />
        </View>

        {/* ── Plant & Fuel ─────────────────────────────────────────────── */}
        <SectionHeader title="Plant & Fuel" />
        <View style={styles.card}>
          {!isAdmin && plantTypes.length === 0 && (
            <View style={styles.infoRow}>
              <Feather name="info" size={13} color={Colors.textMuted} />
              <Text style={styles.infoText}>Plant type and fuel dropdowns require Admin access.</Text>
            </View>
          )}

          <FieldLabel label="Plant type" />
          <PickerButton
            label="Plant type"
            value={selectedPlantType?.name ?? (plantTypeId ? '(unknown type)' : '')}
            placeholder={mastersLoading ? 'Loading…' : 'Select plant type…'}
            onPress={() => setShowPlantType(true)}
          />

          {plantTypeId !== '' && (
            <>
              <FieldLabel label="Equipment to convert" />
              {availableEquipment.length === 0 ? (
                <Text style={styles.equipHint}>
                  {mastersLoading ? 'Loading…' : 'No equipment mapped to this plant type.'}
                </Text>
              ) : (
                availableEquipment.map(eq => {
                  const sel = selectedEquipment.find(s => s.equipmentId === eq.id);
                  return (
                    <View key={eq.id} style={styles.equipRow}>
                      <Pressable
                        style={styles.equipToggle}
                        onPress={() => toggleEquipment(eq)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: !!sel }}
                      >
                        <Feather
                          name={sel ? 'check-square' : 'square'}
                          size={16}
                          color={sel ? Colors.primary : Colors.textMuted}
                        />
                        <Text style={[styles.equipName, !!sel && styles.equipNameActive]}>
                          {eq.name}
                        </Text>
                      </Pressable>
                      {sel && (
                        <TextInput
                          style={styles.equipCapacity}
                          value={sel.capacity}
                          onChangeText={v => updateCapacity(eq.id, v)}
                          placeholder="Capacity"
                          placeholderTextColor={Colors.textLight}
                          keyboardType="numeric"
                          returnKeyType="done"
                        />
                      )}
                    </View>
                  );
                })
              )}
            </>
          )}

          <FieldLabel label="Current fuel" />
          <PickerButton
            label="Fuel"
            value={selectedFuel ? `${selectedFuel.name} (${selectedFuel.unit})` : (fuelId ? '(unknown fuel)' : '')}
            placeholder={mastersLoading ? 'Loading…' : 'Select fuel…'}
            onPress={() => setShowFuel(true)}
          />

          <FieldLabel label="Plant mobility" />
          <PickerButton
            label="Mobility"
            value={selectedMobility?.label ?? ''}
            placeholder="Select mobility…"
            onPress={() => setShowMobility(true)}
          />

          <View style={styles.row2}>
            <View style={styles.col2}>
              <FieldLabel label="Daily min" />
              <FieldInput
                value={dailyMin}
                onChangeText={v => { setDailyMin(v); if (dailyMinErr) setDailyMinErr(''); setIsDirty(true); }}
                placeholder="0"
                keyboardType="numeric"
              />
              <FieldError msg={dailyMinErr} />
            </View>
            <View style={styles.col2}>
              <FieldLabel label="Daily max" />
              <FieldInput
                value={dailyMax}
                onChangeText={v => { setDailyMax(v); if (dailyMaxErr) setDailyMaxErr(''); setIsDirty(true); }}
                placeholder="0"
                keyboardType="numeric"
              />
              <FieldError msg={dailyMaxErr} />
            </View>
          </View>

          <FieldLabel label="Unit" />
          <FieldInput
            value={dailyUnit}
            onChangeText={v => { setDailyUnit(v); setIsDirty(true); }}
            placeholder="e.g. L, KL, kg"
            autoCapitalize="none"
            maxLength={30}
          />

          <View style={styles.row2}>
            <View style={styles.col2}>
              <FieldLabel label="Hours/day" />
              <FieldInput
                value={hoursPerDay}
                onChangeText={v => { setHoursPerDay(v); if (hoursErr) setHoursErr(''); setIsDirty(true); }}
                placeholder="0–24"
                keyboardType="numeric"
              />
              <FieldError msg={hoursErr} />
            </View>
            <View style={styles.col2}>
              <FieldLabel label="Working days/mo" />
              <FieldInput
                value={workingDays}
                onChangeText={v => { setWorkingDays(v); if (daysErr) setDaysErr(''); setIsDirty(true); }}
                placeholder="1–31"
                keyboardType="numeric"
              />
              <FieldError msg={daysErr} />
            </View>
          </View>

          <FieldLabel label="Current fuel price (₹/unit)" />
          <FieldInput
            value={currentFuelPrice}
            onChangeText={v => { setCurrentFuelPrice(v); if (fuelPriceErr) setFuelPriceErr(''); setIsDirty(true); }}
            placeholder="e.g. 73.30"
            keyboardType="numeric"
          />
          <FieldError msg={fuelPriceErr} />

          <FieldLabel label="Fuel notes" />
          <FieldInput
            value={fuelNotes}
            onChangeText={v => { setFuelNotes(v); setIsDirty(true); }}
            placeholder="Notes about fuel or consumption"
            multiline
            maxLength={5000}
          />
        </View>

        {/* ── Contacts ──────────────────────────────────────────────────── */}
        <SectionHeader title="Contacts" />
        <View style={styles.card}>
          {contacts.map((c, i) => (
            <View key={i} style={[styles.contactCard, i > 0 && styles.contactCardTop]}>
              {contacts.length > 1 && (
                <View style={styles.contactCardHeader}>
                  <Text style={styles.contactCardTitle}>Contact {i + 1}</Text>
                  <Pressable onPress={() => removeContact(i)} hitSlop={8}>
                    <Feather name="x" size={16} color={Colors.error} />
                  </Pressable>
                </View>
              )}
              <FieldLabel label="Name" />
              <FieldInput
                value={c.name}
                onChangeText={v => updateContact(i, 'name', v)}
                placeholder="Contact person"
                autoCapitalize="words"
                maxLength={180}
              />
              <FieldLabel label="Designation" />
              <FieldInput
                value={c.designation}
                onChangeText={v => updateContact(i, 'designation', v)}
                placeholder="e.g. Plant Manager"
                autoCapitalize="words"
                maxLength={120}
              />
              <View style={styles.row2}>
                <View style={styles.col2}>
                  <FieldLabel label="Phone" />
                  <FieldInput
                    value={c.phone}
                    onChangeText={v => updateContact(i, 'phone', v)}
                    placeholder="e.g. 9876543210"
                    keyboardType="phone-pad"
                    maxLength={30}
                  />
                </View>
                <View style={styles.col2}>
                  <FieldLabel label="Email" />
                  <FieldInput
                    value={c.email}
                    onChangeText={v => {
                      updateContact(i, 'email', v);
                      if (contactEmailErrs[i]) clearContactEmailErr(i);
                    }}
                    placeholder="email@…"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    maxLength={255}
                  />
                  <FieldError msg={contactEmailErrs[i] ?? null} />
                </View>
              </View>
              <Pressable
                style={styles.isPrimaryRow}
                onPress={() => updateContact(i, 'isPrimary', !c.isPrimary)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: c.isPrimary }}
              >
                <Feather
                  name={c.isPrimary ? 'check-square' : 'square'}
                  size={16}
                  color={c.isPrimary ? Colors.primary : Colors.textMuted}
                />
                <Text style={styles.isPrimaryText}>Primary contact</Text>
              </Pressable>
            </View>
          ))}
          <Pressable style={styles.addLineBtn} onPress={addContact}>
            <Feather name="plus" size={14} color={Colors.primary} />
            <Text style={styles.addLineBtnText}>Add contact</Text>
          </Pressable>
        </View>

        {/* ── Pipeline ─────────────────────────────────────────────────── */}
        <SectionHeader title="Pipeline" />
        <View style={styles.card}>
          <FieldLabel label="Assigned to" />
          {isAdmin && userOptions.length > 0 ? (
            <PickerButton
              label="Owner"
              value={selectedOwner?.displayName ?? ownerDisplay}
              placeholder="Select owner…"
              onPress={() => setShowOwner(true)}
            />
          ) : (
            <View style={styles.ownerDisplay}>
              <Feather name="user" size={13} color={Colors.primary} />
              <Text style={styles.ownerDisplayText}>{ownerDisplay || '—'}</Text>
            </View>
          )}

          <FieldLabel label="Remarks" />
          <FieldInput
            value={remarks}
            onChangeText={v => { setRemarks(v); setIsDirty(true); }}
            placeholder="Notes about the lead"
            multiline
            maxLength={5000}
          />
        </View>

        {/* ── Error + Submit ────────────────────────────────────────────── */}
        {submitError !== '' && (
          <View style={styles.submitError}>
            <Feather name="alert-circle" size={14} color={Colors.error} />
            <Text style={styles.submitErrorText}>{submitError}</Text>
          </View>
        )}

        <Pressable
          style={[styles.submitBtn, submitting && styles.submitBtnBusy]}
          onPress={() => void handleSubmit()}
          disabled={submitting}
        >
          {submitting
            ? <ActivityIndicator size="small" color="#fff" />
            : <Text style={styles.submitBtnText}>Save Changes</Text>}
        </Pressable>

        <View style={styles.bottomPad} />
      </ScrollView>

      {/* ── Pickers ──────────────────────────────────────────────────────── */}
      <PickerModal
        visible={showState} title="State"
        options={stateOptions} selectedValue={state}
        onSelect={v => { setState(v); setIsDirty(true); }} onClose={() => setShowState(false)}
      />
      <PickerModal
        visible={showSource} title="Lead Source"
        options={sourceOptions} selectedValue={source}
        onSelect={v => { setSource(v); setIsDirty(true); }} onClose={() => setShowSource(false)}
      />
      <PickerModal
        visible={showPlantType} title="Plant Type"
        options={plantTypeOptions} selectedValue={plantTypeId}
        onSelect={v => { setPlantTypeId(v); setSelectedEquipment([]); setIsDirty(true); }}
        onClose={() => setShowPlantType(false)}
      />
      <PickerModal
        visible={showFuel} title="Current Fuel"
        options={fuelOptions} selectedValue={fuelId}
        onSelect={v => {
          setFuelId(v);
          if (!v) { setDailyUnit(''); } else {
            const f = fuels.find(x => x.id === v);
            if (f) setDailyUnit(f.unit);
          }
          setIsDirty(true);
        }}
        onClose={() => setShowFuel(false)}
      />
      <PickerModal
        visible={showMobility} title="Plant Mobility"
        options={MOBILITY_OPTIONS} selectedValue={plantMobility}
        onSelect={v => { setPlantMobility(v); setIsDirty(true); }}
        onClose={() => setShowMobility(false)}
      />
      {isAdmin && (
        <PickerModal
          visible={showOwner} title="Assign to"
          options={ownerOptions} selectedValue={ownerId}
          onSelect={v => {
            setOwnerId(v);
            const u = userOptions.find(x => x.id === v);
            setOwnerDisplay(u?.displayName ?? '');
            setIsDirty(true);
          }}
          onClose={() => setShowOwner(false)}
        />
      )}
    </KeyboardAvoidingView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  scroll: { flex: 1 },
  scrollContent: { padding: Spacing.md, gap: Spacing.sm },
  bottomPad: { height: 32 },

  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: 12 },
  loadingText: { fontSize: FontSize.base, color: Colors.textMuted },
  errorTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  errorBody: { fontSize: FontSize.sm, color: Colors.textMuted, textAlign: 'center' },
  retryBtn: { marginTop: 8, paddingHorizontal: 20, paddingVertical: 10, backgroundColor: Colors.primary, borderRadius: Radius.md },
  retryText: { color: '#fff', fontWeight: '700', fontSize: FontSize.base },

  mastersBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: Colors.primarySoft, paddingHorizontal: Spacing.md, paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderSoft,
  },
  mastersBarText: { fontSize: FontSize.xs, color: Colors.primary },

  headerSave: { paddingHorizontal: 4, paddingVertical: 4 },
  headerSaveText: { fontSize: FontSize.base, fontWeight: '700', color: Colors.primary },

  sectionHeader: { paddingTop: Spacing.sm, paddingBottom: 4, paddingHorizontal: 2 },
  sectionTitle: {
    fontSize: FontSize.xs, fontWeight: '700', color: Colors.textMuted,
    textTransform: 'uppercase', letterSpacing: 0.6,
  },

  card: {
    backgroundColor: Colors.surface, borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border,
    padding: Spacing.md, gap: 8,
  },

  fieldLabel: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.textMuted, marginTop: 4 },
  fieldRequired: { color: Colors.error },
  fieldError: { fontSize: FontSize.xs, color: Colors.error, marginTop: 2 },

  textInput: {
    borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border,
    borderRadius: Radius.sm, paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'ios' ? 9 : 7,
    fontSize: FontSize.base, color: Colors.text, backgroundColor: Colors.surface,
  },
  textInputMulti: { minHeight: 72, textAlignVertical: 'top' },
  textInputDisabled: { backgroundColor: Colors.background, color: Colors.textMuted },

  pickerButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border,
    borderRadius: Radius.sm, paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'ios' ? 9 : 8, backgroundColor: Colors.surface,
  },
  pickerButtonText: { fontSize: FontSize.base, color: Colors.text, flex: 1 },
  pickerButtonPlaceholder: { color: Colors.textLight },

  row2: { flexDirection: 'row', gap: 10 },
  col2: { flex: 1 },

  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.background, borderRadius: Radius.sm, padding: 8 },
  infoText: { fontSize: FontSize.xs, color: Colors.textMuted, flex: 1 },

  ownerDisplay: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border,
    borderRadius: Radius.sm, paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'ios' ? 9 : 8, backgroundColor: Colors.background,
  },
  ownerDisplayText: { fontSize: FontSize.base, color: Colors.text },

  equipHint: { fontSize: FontSize.xs, color: Colors.textMuted, fontStyle: 'italic' },
  equipRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderSoft,
  },
  equipToggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  equipName: { fontSize: FontSize.sm, color: Colors.text, flex: 1 },
  equipNameActive: { color: Colors.primary, fontWeight: '600' },
  equipCapacity: {
    width: 90, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border,
    borderRadius: Radius.sm, paddingHorizontal: 8,
    paddingVertical: Platform.OS === 'ios' ? 6 : 4,
    fontSize: FontSize.sm, color: Colors.text, backgroundColor: Colors.surface, textAlign: 'right',
  },

  // Contacts
  contactCard: { gap: 6 },
  contactCardTop: { marginTop: Spacing.sm, paddingTop: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.borderSoft },
  contactCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  contactCardTitle: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.text },
  isPrimaryRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, marginTop: 2 },
  isPrimaryText: { fontSize: FontSize.sm, color: Colors.text },

  addLineBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.primary,
    borderRadius: Radius.sm, paddingVertical: 10, marginTop: 4,
  },
  addLineBtnText: { color: Colors.primary, fontSize: FontSize.sm, fontWeight: '600' },

  submitError: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FEF2F2', borderWidth: StyleSheet.hairlineWidth, borderColor: '#FCA5A5',
    borderRadius: Radius.sm, padding: Spacing.sm,
  },
  submitErrorText: { flex: 1, fontSize: FontSize.sm, color: '#991B1B' },

  submitBtn: {
    backgroundColor: Colors.primary, borderRadius: Radius.md,
    paddingVertical: 14, alignItems: 'center', marginTop: 4,
  },
  submitBtnBusy: { opacity: 0.65 },
  submitBtnText: { color: '#fff', fontSize: FontSize.md, fontWeight: '700' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  pickerSheet: {
    backgroundColor: Colors.surface, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg,
    paddingBottom: Platform.OS === 'ios' ? 32 : 16, maxHeight: '70%',
  },
  pickerHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: Colors.border, alignSelf: 'center', marginTop: 10, marginBottom: 4 },
  pickerHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border,
  },
  pickerTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.primaryDark },
  pickerScroll: { flexGrow: 0 },
  pickerItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.md, paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border,
  },
  pickerItemActive: { backgroundColor: Colors.primarySoft },
  pickerItemText: { fontSize: FontSize.base, color: Colors.text },
  pickerItemTextActive: { color: Colors.primary, fontWeight: '600' },
});
