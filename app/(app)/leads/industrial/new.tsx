import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  InputAccessoryView,
  Keyboard,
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

const NUM_ACCESSORY_ID = 'grid-num-done';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../../../src/auth/store';
import { canManageTeam } from '../../../../src/auth/roles';
import { validateIndustrialStep1, validateIndustrialStep2 } from '../../../../src/utils/validation';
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
import { InteractiveSiteMap } from '../../../../src/components/v101/InteractiveSiteMap';
import { SiteCheckinMapCanvas } from '../../../../src/components/v101/V101MapCanvas';
import { calcIndustrialEstimate, cadenceDays } from '../../../../src/v101/calcs';
import { addDaysISO, personForRole, useV101Store, V101_OPTIONS, V101_PEOPLE, V101_TODAY } from '../../../../src/v101/store';
import { usePreviewStore } from '../../../../src/mocks/preview-store';
import type { LeadStage } from '../../../../src/v101/types';
import {
  addDaysIso,
  cadenceDaysForStage,
  checkDuplicateLead,
  createLead,
  getLeadReferenceLookups,
  previewLeadEstimate,
  resolveArchivedLeadMasterOptions,
  resolveLeadTypeId,
  toNumber,
  updateLead,
  updateLeadOwner,
  updateLeadStage,
  type LeadCalculation,
  type ServerLead,
} from '../../../../src/services/leads';
import {
  notifyLeadAssigned,
  notifyLeadStageChanged,
} from '../../../../src/services/notificationEvents';

export default function NewIndustrialLeadScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  const { src, sourceId, leadTypeId } = useLocalSearchParams<{
    src?: string;
    sourceId?: string;
    leadTypeId?: string;
  }>();
  return __DEV__ && preview ? (
    <PreviewNewIndustrialLeadScreen src={src} />
  ) : (
    <ServerIndustrialLeadForm
      initialSrc={src}
      initialSourceId={sourceId}
      initialLeadTypeId={leadTypeId}
    />
  );
}

export function ServerIndustrialLeadForm({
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
  const isMgr = canManageTeam(roleKey);
  const client = useQueryClient();

  const lookupsQuery = useQuery({
    queryKey: ['lead-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getLeadReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });
  const lookups = lookupsQuery.data;
  const baseOptions = lookups?.options;

  const archivedQuery = useQuery({
    queryKey: ['lead-archived-masters', editLead?.id, !!baseOptions],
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
    editLead?.leadTypeId || initialLeadTypeId || resolveLeadTypeId(options, 'ind') || '';
  const defaultSourceId =
    editLead?.sourceId || initialSourceId || options?.['lead-sources']?.[0]?.id || '';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [savedLead, setSavedLead] = useState<ServerLead | null>(null);

  // Step 1
  const [company, setCompany] = useState(editLead?.companyName || '');
  const [gstin, setGstin] = useState(editLead?.gstin || '');
  const [city, setCity] = useState(editLead?.city || '');
  const [stateId, setStateId] = useState(editLead?.stateId || '');
  const [resolvedStateName, setResolvedStateName] = useState('');
  const [plantTypeId, setPlantTypeId] = useState(editLead?.plantTypeId || '');
  const [otherPlant, setOtherPlant] = useState(editLead?.otherPlantType || '');
  const [equipIds, setEquipIds] = useState<string[]>(
    (editLead?.equipment || []).map(e => e.equipmentTypeId).filter((x): x is string => !!x),
  );
  const [otherEquip, setOtherEquip] = useState(
    (editLead?.equipment || []).find(e => !e.equipmentTypeId && e.otherName)?.otherName || '',
  );
  const [contact, setContact] = useState(editLead?.contactName || '');
  const [desig, setDesig] = useState(editLead?.designation || '');
  const [phone, setPhone] = useState(editLead?.phone || '');
  const [email, setEmail] = useState(editLead?.email || '');
  const [sitePin, setSitePin] = useState<{ lat: number; lng: number; addr?: string; accuracy?: number | null } | null>(
    editLead?.siteLatitude != null && editLead?.siteLongitude != null
      ? {
          lat: Number(editLead.siteLatitude),
          lng: Number(editLead.siteLongitude),
          addr: editLead.siteAddress || undefined,
        }
      : null,
  );
  const [mapSearch, setMapSearch] = useState('');

  // Step 2
  const [fuelId, setFuelId] = useState(editLead?.fuelId || '');
  const [dailyUse, setDailyUse] = useState(
    editLead?.dailyConsumption != null ? String(editLead.dailyConsumption) : '',
  );
  const [dailyUseMax, setDailyUseMax] = useState(
    editLead?.dailyConsumptionMax != null ? String(editLead.dailyConsumptionMax) : '',
  );
  const [dailyUnitId, setDailyUnitId] = useState(editLead?.dailyUnitId || '');
  const [monthlyUse, setMonthlyUse] = useState(
    editLead?.monthlyConsumption != null ? String(editLead.monthlyConsumption) : '',
  );
  const [customerPrice, setCustomerPrice] = useState(
    editLead?.customerFuelPrice != null ? String(editLead.customerFuelPrice) : '',
  );
  const [hours, setHours] = useState(
    editLead?.operatingHoursPerDay != null ? String(editLead.operatingHoursPerDay) : '10',
  );
  const [workingDays, setWorkingDays] = useState(
    editLead?.workingDaysPerMonth != null ? String(editLead.workingDaysPerMonth) : '30',
  );
  const [mobility, setMobility] = useState(editLead?.plantMobilityId || 'Fixed');
  const [consumptionNotes, setConsumptionNotes] = useState(editLead?.consumptionNotes || '');

  // Step 3
  const [stageId, setStageId] = useState(editLead?.stageId || '');
  const [ownerId, setOwnerId] = useState(editLead?.ownerId || user?.employeeId || '');
  const [sourceId, setSourceId] = useState(defaultSourceId);
  const [note, setNote] = useState(editLead?.notes || '');

  // Sheets & modals
  const [sheet, setSheet] = useState<
    'state' | 'plant' | 'equip' | 'fuel' | 'stage' | 'owner' | 'source' | null
  >(null);
  const [mapModal, setMapModal] = useState(false);

  // Populate default master IDs once lookups arrive on create
  useEffect(() => {
    if (!options) return;
    if (!sourceId && defaultSourceId) setSourceId(defaultSourceId);
    if (!stageId) {
      const newStage = options['lead-stages']?.find(s => /new/i.test(s.code || s.name || ''));
      if (newStage) setStageId(newStage.id);
    }
    if (!isEdit && !plantTypeId && options['plant-types']?.length) {
      setPlantTypeId(options['plant-types'][0].id);
    }
    if (!isEdit && !fuelId && options.fuels?.length) {
      const fo = options.fuels.find(f => /fo|furnace/i.test(f.code || f.name || '')) || options.fuels[0];
      if (fo) setFuelId(fo.id);
    }
    if (!isEdit && !stateId && !resolvedStateName && lookups?.states?.length) {
      const ts = lookups.states.find(s => /telangana/i.test(s.name || '')) || lookups.states[0];
      if (ts) setStateId(ts.id);
    }
  }, [options, lookups?.states, isEdit, defaultSourceId, sourceId, stageId, plantTypeId, fuelId, stateId, resolvedStateName]);

  const selectedFuel = useMemo(
    () => options?.fuels?.find(f => f.id === fuelId),
    [options?.fuels, fuelId],
  );

  // Units compatible with selected fuel (or volume/mass options)
  const unitChips = useMemo(() => {
    const allUnits = options?.units || [];
    const targetUnit = allUnits.find(u => u.id === selectedFuel?.unitId);
    if (!targetUnit) return allUnits.slice(0, 4);
    const matches = allUnits.filter(
      u => u.dimension === targetUnit.dimension && u.baseUnitCode === targetUnit.baseUnitCode,
    );
    return (matches.length ? matches : [targetUnit]).slice(0, 4);
  }, [options?.units, selectedFuel]);

  useEffect(() => {
    if (!unitChips.length) return;
    if (!dailyUnitId || !unitChips.some(u => u.id === dailyUnitId)) {
      setDailyUnitId(selectedFuel?.unitId || unitChips[0].id);
    }
  }, [unitChips, dailyUnitId, selectedFuel?.unitId]);

  const mappedEquipment = useMemo(() => {
    const allEq = options?.['equipment-types'] || [];
    const mappings = (options?.['plant-equipment-mappings'] || []).filter(
      m => m.plantTypeId === plantTypeId,
    );
    const savedSet = new Set(
      (editLead?.equipment || [])
        .map(e => e.equipmentTypeId)
        .filter((id): id is string => !!id),
    );
    if (mappings.length) {
      const ids = new Set(mappings.map(m => m.equipmentTypeId));
      const matched = allEq.filter(e => ids.has(e.id));
      const preserved = allEq.filter(e => !ids.has(e.id) && savedSet.has(e.id));
      if (matched.length || preserved.length) return [...matched, ...preserved];
    }
    return allEq;
  }, [options, plantTypeId, editLead?.equipment]);

  const stateName = lookups?.states.find(s => s.id === stateId)?.name || resolvedStateName || 'Select state';
  const plantObj = options?.['plant-types']?.find(p => p.id === plantTypeId);
  const plantName = plantObj?.name || 'Select plant type';
  const fuelName = selectedFuel?.name || 'Select fuel';
  const stageName = options?.['lead-stages']?.find(s => s.id === stageId)?.name || 'New';
  const sourceName =
    options?.['lead-sources']?.find(s => s.id === sourceId)?.name || initialSrc || 'Select source';
  const ownerName =
    lookups?.employees.find(e => e.id === ownerId)?.fullName ||
    (ownerId === user?.id || ownerId === user?.employeeId ? user?.displayName : undefined) ||
    'Assign owner';

  const equipDisplay = useMemo(() => {
    const names = (options?.['equipment-types'] || [])
      .filter(e => equipIds.includes(e.id))
      .map(e => e.name || e.code || e.id);
    if (otherEquip.trim()) names.push(otherEquip.trim());
    return names.length ? names.join(', ') : 'Select equipment…';
  }, [options, equipIds, otherEquip]);

  const buildPayload = (forPreview = false): Record<string, unknown> => {
    const equipmentLines = [
      ...equipIds.map(id => ({ equipmentTypeId: id })),
      ...(otherEquip.trim() ? [{ otherName: otherEquip.trim() }] : []),
    ];
    const effectiveDaily =
      toNumber(dailyUse, 0) > 0
        ? dailyUse.trim()
        : toNumber(dailyUseMax, 0) > 0
          ? dailyUseMax.trim()
          : toNumber(monthlyUse, 0) > 0
            ? String(Number((toNumber(monthlyUse, 0) / Math.max(1, toNumber(workingDays, 30))).toFixed(4)))
            : undefined;
    const effectiveDailyMax =
      effectiveDaily && toNumber(dailyUseMax, 0) >= toNumber(effectiveDaily, 0)
        ? dailyUseMax.trim()
        : undefined;
    return {
      companyName: company.trim() || (forPreview ? 'Draft Lead' : ''),
      gstin: gstin.trim() ? gstin.trim().toUpperCase() : undefined,
      leadTypeId: resolvedLeadTypeId,
      sourceId: sourceId || defaultSourceId,
      plantTypeId: plantTypeId || undefined,
      otherPlantType: plantOtherNeeded(plantObj) ? otherPlant.trim() : undefined,
      city: city.trim() || undefined,
      stateId: stateId || undefined,
      contactName: contact.trim() || undefined,
      designation: desig.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      ownerId: ownerId || undefined,
      siteLatitude: sitePin ? sitePin.lat : undefined,
      siteLongitude: sitePin ? sitePin.lng : undefined,
      siteAddress: sitePin?.addr || undefined,
      equipment: equipmentLines.length ? equipmentLines : undefined,
      fuelId: fuelId || undefined,
      dailyConsumption: effectiveDaily,
      dailyConsumptionMax: effectiveDailyMax,
      dailyUnitId: dailyUnitId || undefined,
      monthlyConsumption: toNumber(monthlyUse, 0) > 0 ? monthlyUse.trim() : undefined,
      monthlyUnitId: dailyUnitId || undefined,
      customerFuelPrice: toNumber(customerPrice, 0) > 0 ? customerPrice.trim() : undefined,
      operatingHoursPerDay: toNumber(hours, 0) > 0 ? hours.trim() : undefined,
      workingDaysPerMonth: toNumber(workingDays, 0) > 0 ? workingDays.trim() : undefined,
      plantMobilityId: mobility || undefined,
      consumptionNotes: consumptionNotes.trim() || undefined,
      notes: note.trim() || undefined,
    };
  };

  // Live backend estimate preview (debounced)
  const [liveEst, setLiveEst] = useState<LeadCalculation | null>(editLead?.calculation || null);
  const [estError, setEstError] = useState<string | null>(null);

  useEffect(() => {
    const hasConsumption =
      toNumber(dailyUse, 0) > 0 || toNumber(dailyUseMax, 0) > 0 || toNumber(monthlyUse, 0) > 0;
    if (!resolvedLeadTypeId || !fuelId || !hasConsumption) {
      setLiveEst(editLead?.calculation || null);
      setEstError(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      previewLeadEstimate(buildPayload(true), undefined, controller.signal)
        .then(res => {
          setLiveEst(res.data);
          setEstError(null);
        })
        .catch(err => {
          if (err?.name === 'AbortError') return;
          setEstError(err instanceof Error ? err.message : null);
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    resolvedLeadTypeId,
    defaultSourceId,
    sourceId,
    fuelId,
    dailyUse,
    dailyUseMax,
    dailyUnitId,
    monthlyUse,
    customerPrice,
    hours,
    workingDays,
    desig,
    contact,
    phone,
    email,
  ]);

  const todayIso = lookups?.todayDate || new Date().toISOString().slice(0, 10);
  const cadenceDaysVal = cadenceDaysForStage(options, stageId);
  const suggestedFollowUp = addDaysIso(todayIso, cadenceDaysVal);

  function applyResolvedPlace(cityCandidate?: string, stateCandidate?: string) {
    const cleanCity = cityCandidate?.trim();
    if (cleanCity) {
      setCity(cleanCity);
    }
    const rawState = stateCandidate?.trim();
    const cleanState = rawState?.toLowerCase();
    if (cleanState) {
      setResolvedStateName(rawState!);
      if (lookups?.states?.length) {
        const matched = lookups.states.find(s => {
          const n = (s.name || '').trim().toLowerCase();
          const c = (s.code || '').trim().toLowerCase();
          return (
            (n && (n === cleanState || n.includes(cleanState) || cleanState.includes(n))) ||
            (c && c === cleanState)
          );
        });
        if (matched) {
          setStateId(matched.id);
        } else {
          setStateId('');
        }
      } else {
        setStateId('');
      }
    }
  }

  function extractGoogleCityAndState(components?: Array<{ long_name?: string; types?: string[] }>) {
    if (!Array.isArray(components)) return { cityName: undefined, stateName: undefined };
    const findType = (t: string) => components.find(c => c.types?.includes(t))?.long_name;
    const cityName =
      findType('locality') ||
      findType('administrative_area_level_2') ||
      findType('sublocality_level_1');
    const stateNameVal = findType('administrative_area_level_1');
    return { cityName, stateName: stateNameVal };
  }

  async function resolveLocationDetails(lat: number, lng: number): Promise<{ addr?: string; cityName?: string; stateName?: string }> {
    const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
    if (mapsKey) {
      try {
        const geoRes = await fetch(
          `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(mapsKey)}`,
        );
        const geoJson = (await geoRes.json()) as {
          status?: string;
          results?: Array<{
            formatted_address?: string;
            address_components?: Array<{ long_name?: string; types?: string[] }>;
          }>;
        };
        const hit = geoJson.results?.[0];
        if (geoJson.status === 'OK' && hit) {
          const { cityName, stateName: stateVal } = extractGoogleCityAndState(hit.address_components);
          return { addr: hit.formatted_address, cityName, stateName: stateVal };
        }
      } catch {
        // Fall back to expo-location reverse geocode
      }
    }
    try {
      const Location = await import('expo-location');
      const rev = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (rev[0]) {
        const parts = [rev[0].name || rev[0].street, rev[0].city || rev[0].district, rev[0].postalCode].filter(Boolean);
        return {
          addr: parts.length ? parts.join(', ') : undefined,
          cityName: rev[0].city || rev[0].district || rev[0].subregion || undefined,
          stateName: rev[0].region || undefined,
        };
      }
    } catch {
      // Reverse geocode is best-effort
    }
    return {};
  }

  async function useCurrentLocation(closeAfter = false) {
    setLocating(true);
    try {
      const Location = await import('expo-location');
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Location permission required', 'Allow location access to pin this plant on the map.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const resolved = await resolveLocationDetails(lat, lng);
      applyResolvedPlace(resolved.cityName, resolved.stateName);
      setSitePin({
        lat,
        lng,
        addr: resolved.addr || city.trim() || undefined,
        accuracy: pos.coords.accuracy ?? null,
      });
      if (closeAfter) setMapModal(false);
    } catch {
      Alert.alert('GPS unavailable', 'Unable to read device GPS right now.');
    } finally {
      setLocating(false);
    }
  }

  async function handleMapPinMove(lat: number, lng: number) {
    const cleanLat = Number(lat.toFixed(6));
    const cleanLng = Number(lng.toFixed(6));
    setSitePin(prev => ({
      lat: cleanLat,
      lng: cleanLng,
      addr: prev?.addr,
      accuracy: null,
    }));
    const resolved = await resolveLocationDetails(cleanLat, cleanLng);
    applyResolvedPlace(resolved.cityName, resolved.stateName);
    if (resolved.addr) {
      setSitePin(prev => (prev ? { ...prev, addr: resolved.addr } : { lat: cleanLat, lng: cleanLng, addr: resolved.addr, accuracy: null }));
    }
  }

  async function searchAddressOnMap() {
    const q = mapSearch.trim();
    if (!q) return;
    setLocating(true);
    try {
      const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
      if (mapsKey) {
        try {
          const geoRes = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&key=${encodeURIComponent(mapsKey)}`,
          );
          const geoJson = (await geoRes.json()) as {
            status?: string;
            results?: Array<{
              formatted_address?: string;
              address_components?: Array<{ long_name?: string; types?: string[] }>;
              geometry?: { location?: { lat: number; lng: number } };
            }>;
          };
          const hit = geoJson.results?.[0];
          if (geoJson.status === 'OK' && hit?.geometry?.location) {
            const { cityName, stateName: stateVal } = extractGoogleCityAndState(hit.address_components);
            applyResolvedPlace(cityName || q, stateVal);
            setSitePin({
              lat: Number(hit.geometry.location.lat.toFixed(6)),
              lng: Number(hit.geometry.location.lng.toFixed(6)),
              addr: hit.formatted_address || q,
              accuracy: null,
            });
            return;
          }
        } catch {
          // Fall back to expo-location geocodeAsync
        }
      }
      const Location = await import('expo-location');
      const results = await Location.geocodeAsync(q);
      if (!results.length) {
        Alert.alert('Not found', 'Could not find coordinates for that address.');
        return;
      }
      const lat = Number(results[0].latitude.toFixed(6));
      const lng = Number(results[0].longitude.toFixed(6));
      const resolved = await resolveLocationDetails(lat, lng);
      applyResolvedPlace(resolved.cityName || q, resolved.stateName);
      setSitePin({
        lat,
        lng,
        addr: resolved.addr || q,
        accuracy: results[0].accuracy ?? null,
      });
    } catch {
      Alert.alert('Search unavailable', 'Unable to look up address right now.');
    } finally {
      setLocating(false);
    }
  }

  async function handleSave() {
    const err1 = validateIndustrialStep1({
      company,
      plantSelected: Boolean(plantTypeId),
      isOtherPlant,
      otherPlant,
      requirePhoneOrEmail: !isEdit,
      phone,
      email,
      gstin,
    });
    if (err1) {
      Alert.alert('Check Step 1 fields', err1);
      setStep(1);
      return;
    }
    const err2 = validateIndustrialStep2({
      fuelSelected: Boolean(fuelId),
      hours,
      workingDays,
      dailyUse,
      monthlyUse,
    });
    if (err2) {
      Alert.alert('Check Step 2 fields', err2);
      setStep(2);
      return;
    }
    if (!resolvedLeadTypeId || !(sourceId || defaultSourceId)) {
      Alert.alert('Master data missing', 'Lead type or source options are not ready yet.');
      return;
    }

    setSaving(true);
    try {
      if (!isEdit) {
        try {
          const dup = await checkDuplicateLead(company.trim());
          if (dup.data.duplicate && dup.data.lead) {
            setSaving(false);
            Alert.alert(
              'Duplicate company',
              `${dup.data.lead.companyName} (${dup.data.lead.code || dup.data.lead.id}) already exists.`,
            );
            return;
          }
        } catch {
          // Non-blocking duplicate pre-check; POST /leads still validates server-side
        }
      }

      const payload = buildPayload(false);
      let result: ServerLead;
      if (isEdit && editLead) {
        const res = await updateLead(editLead.id, { ...payload, version: editLead.version });
        result = res.data;
        if (stageId && stageId !== result.stageId) {
          const stageRes = await updateLeadStage(result.id, stageId, result.version);
          result = stageRes.data;
          const nextStageName = options?.['lead-stages']?.find(s => s.id === stageId)?.name || 'Updated';
          void notifyLeadStageChanged({
            leadId: result.id,
            companyName: result.companyName || company.trim(),
            stageName: nextStageName,
            ownerId: ownerId || result.ownerId,
            employees: lookups?.employees || [],
            actorName: user?.displayName || 'Teammate',
            actorUserId: user?.id,
            actorEmployeeId: user?.employeeId,
            version: result.version,
          });
        }
        if (isMgr && (ownerId || null) !== (result.ownerId || null)) {
          const ownerRes = await updateLeadOwner(result.id, ownerId || null, result.version);
          result = ownerRes.data;
          if (ownerId) {
            void notifyLeadAssigned({
              leadId: result.id,
              companyName: result.companyName || company.trim(),
              ownerId,
              actorName: user?.displayName || 'Manager',
              actorUserId: user?.id,
              actorEmployeeId: user?.employeeId,
              version: result.version,
            });
          }
        }
      } else {
        const res = await createLead(payload);
        result = res.data;
        if (result.ownerId) {
          void notifyLeadAssigned({
            leadId: result.id,
            companyName: result.companyName || company.trim(),
            ownerId: result.ownerId,
            actorName: user?.displayName || 'Teammate',
            actorUserId: user?.id,
            actorEmployeeId: user?.employeeId,
            version: result.version,
          });
        }
        if (stageId && stageId !== result.stageId) {
          try {
            const stageRes = await updateLeadStage(result.id, stageId, result.version);
            result = stageRes.data;
          } catch {
            // Lead already saved in New stage cleanly
          }
        }
      }

      await Promise.all([
        client.invalidateQueries({ queryKey: ['leads-board'] }),
        client.invalidateQueries({ queryKey: ['lead', result.id] }),
        client.invalidateQueries({ queryKey: ['today'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
        client.invalidateQueries({ queryKey: ['master-other-queue'] }),
        client.invalidateQueries({ queryKey: ['masters-sync'] }),
      ]);

      if (isEdit) {
        router.back();
        return;
      }
      setSavedLead(result);
    } catch (err) {
      Alert.alert('Unable to save lead', err instanceof Error ? err.message : 'Please check your inputs.');
    } finally {
      setSaving(false);
    }
  }

  const plantPickerOptions = useMemo(() => {
    const allEq = options?.['equipment-types'] || [];
    const mappings = options?.['plant-equipment-mappings'] || [];
    const plants = options?.['plant-types'] || [];
    const primaryCount = plants.filter(
      p => !/other/i.test(`${p.code || ''} ${p.name || ''}`) && p.active !== false && Number(p.sortOrder ?? 0) < 23,
    ).length;
    const moreCount = plants.filter(
      p => !/other/i.test(`${p.code || ''} ${p.name || ''}`) && p.active !== false && Number(p.sortOrder ?? 0) >= 23,
    ).length;

    return plants.map(p => {
      const mappedNames = mappings
        .filter(m => m.plantTypeId === p.id)
        .map(m => allEq.find(e => e.id === m.equipmentTypeId)?.name)
        .filter((x): x is string => !!x);
      const isOther = /other/i.test(`${p.code || ''} ${p.name || ''}`);
      const isArchived = p.active === false;
      const isMore = !isOther && !isArchived && Number(p.sortOrder ?? 0) >= 23;
      const group = isOther
        ? 'Other'
        : isArchived
          ? 'Saved on lead'
          : isMore
            ? `More plant types · ${moreCount}`
            : `Plant types · ${primaryCount}`;
      return {
        value: p.id,
        label: p.name || p.code || p.id,
        group,
        sub: isOther ? 'equipment typed too' : isArchived ? 'Saved previously' : mappedNames.join(' · ') || undefined,
      };
    });
  }, [options]);

  if (savedLead) {
    const band =
      (toNumber(savedLead.score, 0) > 0 ? savedLead.priorityBand : undefined) ||
      liveEst?.priorityBand ||
      savedLead.priorityBand ||
      'Low';
    const score = Math.round(
      toNumber(toNumber(savedLead.score, 0) > 0 ? savedLead.score : liveEst?.score, 0),
    );
    const savMo = toNumber(savedLead.calculation?.monthlySavings ?? liveEst?.monthlySavings, 0);
    const kgMo = Math.round(toNumber(savedLead.calculation?.lpgKgPerMonth ?? liveEst?.lpgKgPerMonth, 0));
    const co2YrT = Math.round((toNumber(savedLead.calculation?.co2AvoidedKg ?? liveEst?.co2AvoidedKg, 0) * 12) / 1000);
    return (
      <View style={styles.root}>
        <V101Header title="Saved" showBack={false} showBell={false} />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.savedHero}>
            <View style={styles.checkBadge}>
              <Feather name="check" size={26} color="#FFF" />
            </View>
            <SerifDisplay prefix={savedLead.companyName} size={26} />
            <Text style={styles.savedSub}>
              {`${savedLead.code || savedLead.id}${city ? ` · ${city}` : ''}${stateName !== 'Select state' ? `, ${stateName}` : ''}`}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              <TagPill label={`${band} ${score}`} tone={toneForBand(band)} />
              <TagPill label={stageName} tone="blue" />
            </View>
          </View>

          <V101Card highlight>
            <KvRow label="Estimated saving / mo" value={savMo > 0 ? formatLakhCrore(savMo) : '—'} valueColor={Colors.primary} />
            <KvRow label="LPG draw / month" value={kgMo > 0 ? `${inr(kgMo)} kg` : '—'} mono />
            <KvRow label="CO₂ avoided / year" value={co2YrT > 0 ? `${inr(co2YrT)} t` : '—'} />
            <KvRow label="Follow-up created" value={savedLead.followUpDate || suggestedFollowUp} last />
          </V101Card>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton
              label="Open lead"
              onPress={() => router.replace({ pathname: '/(app)/leads/industrial/[id]', params: { id: savedLead.id } } as never)}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="Done"
              variant="outline"
              onPress={() => router.replace('/(app)/leads' as never)}
              style={{ flex: 1 }}
            />
          </View>
        </ScrollView>
      </View>
    );
  }

  const activeUnitCode = unitChips.find(u => u.id === dailyUnitId)?.code || 'L';
  const estSavMo = toNumber(liveEst?.monthlySavings, 0);
  const estKgMo = Math.round(toNumber(liveEst?.lpgKgPerMonth, 0));
  const estCo2Yr = Math.round((toNumber(liveEst?.co2AvoidedKg, 0) * 12) / 1000);
  const estBand = liveEst?.priorityBand || 'Low';
  const estScore = Math.round(toNumber(liveEst?.score, 0));

  const isOtherPlant = plantOtherNeeded(plantObj);
  const gstinValid = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin.replace(/[\s\-_]/g, '').toUpperCase());

  return (
    <View style={styles.root}>
      <V101Header
        title={isEdit ? 'Edit lead' : 'New lead'}
        showBack
        onBack={() => (step > 1 ? setStep((step - 1) as 1 | 2) : router.back())}
        showBell={false}
        rightText={saving ? 'Saving…' : isEdit ? 'Save' : 'Save draft'}
        onRightText={saving ? undefined : handleSave}
      />

      <View style={styles.stepBar}>
        {[1, 2, 3].map(n => (
          <Pressable key={n} style={[styles.stepSeg, n <= step && styles.stepSegOn]} onPress={() => setStep(n as 1 | 2 | 3)} />
        ))}
      </View>

      {lookupsQuery.isPending ? (
        <View style={{ padding: 28, alignItems: 'center' }}>
          <ActivityIndicator color={Colors.primary} />
          <Text style={styles.hint}>Loading form options…</Text>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
        >
          {step === 1 ? (
            <>
              <Text style={styles.eyebrow}>STEP 1 OF 3</Text>
              <SerifDisplay prefix="Company & " emphasis="contact" size={22} />

              <Text style={styles.lbl}>
                Company <Text style={{ color: Colors.terracotta }}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                value={company}
                onChangeText={setCompany}
                placeholder="e.g. Vintage Coffee and Beverages Ltd"
              />

              <Text style={styles.lbl}>
                Plant type / industry <Text style={{ color: Colors.terracotta }}>*</Text>
              </Text>
              <Pressable style={[styles.selectBox, !!plantTypeId && styles.selectBoxOn]} onPress={() => setSheet('plant')}>
                <Text style={styles.selectTxt} numberOfLines={1}>{plantName}</Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>

              <Text style={styles.lbl}>If Other — name of the plant type</Text>
              <TextInput
                style={[styles.input, !isOtherPlant && styles.inputDisabled]}
                editable={isOtherPlant}
                value={otherPlant}
                onChangeText={setOtherPlant}
                placeholder="Write the plant type"
                placeholderTextColor={Colors.textLight}
              />

              <Text style={styles.lbl}>GSTIN</Text>
              <View style={styles.inlineInputBox}>
                <TextInput
                  style={styles.inlineInput}
                  value={gstin}
                  onChangeText={t => setGstin(t.toUpperCase())}
                  autoCapitalize="characters"
                  maxLength={15}
                  placeholder="e.g. 36AABCV1234A1Z5"
                  placeholderTextColor={Colors.textLight}
                />
                {gstinValid ? <Text style={styles.validBadge}>✓ valid</Text> : null}
              </View>

              <Text style={styles.lbl}>City / Location</Text>
              <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="e.g. Mahabubnagar" />

              <Text style={styles.lbl}>
                Site location — used for check-in <Text style={styles.lblMuted}>· pin on Google Maps</Text>
              </Text>
              <View style={styles.inlineInputBox}>
                <Text style={[styles.coordTxt, !sitePin && { color: Colors.textLight }]}>
                  {sitePin ? `${sitePin.lat.toFixed(4)}, ${sitePin.lng.toFixed(4)}` : 'No pin set yet'}
                </Text>
                {sitePin ? <Text style={styles.validBadge}>📍 pin set · 200 m</Text> : null}
              </View>
              <View style={styles.row2}>
                <PrimaryButton
                  label={locating ? 'Locating…' : 'Use my current location'}
                  icon="map-pin"
                  variant="outline"
                  disabled={locating}
                  onPress={() => void useCurrentLocation(false)}
                  style={{ flex: 1, marginTop: 8 }}
                />
                <PrimaryButton
                  label="Pin on map"
                  variant="outline"
                  onPress={() => setMapModal(true)}
                  style={{ flex: 1, marginTop: 8 }}
                />
              </View>

              <Text style={styles.lbl}>State</Text>
              <Pressable style={styles.selectBox} onPress={() => setSheet('state')}>
                <Text style={styles.selectTxt} numberOfLines={1}>{stateName}</Text>
                <Feather name="chevron-down" size={14} color={Colors.textMuted} />
              </Pressable>

              <Text style={styles.lbl}>Contact person</Text>
              <TextInput style={styles.input} value={contact} onChangeText={setContact} placeholder="Plant head (name to confirm)" />

              <Text style={styles.lbl}>Designation</Text>
              <TextInput style={styles.input} value={desig} onChangeText={setDesig} placeholder="Plant Head / Director / GM" />
              <Text style={styles.helperTxt}>
                Decision-maker titles (MD, Director, Owner, GM, Plant Head…) add 8 score points
              </Text>

              <Text style={styles.lbl}>Phone / Mobile</Text>
              <TextInput
                style={styles.input}
                keyboardType="phone-pad"
                returnKeyType="done"
                inputAccessoryViewID={Platform.OS === 'ios' ? NUM_ACCESSORY_ID : undefined}
                value={phone}
                onChangeText={setPhone}
                placeholder="+91 98XXX XXXXX"
              />

              <Text style={styles.lbl}>Email</Text>
              <TextInput
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                placeholder="name@company.com"
              />

              <Text style={styles.lbl}>Owner (sales engineer)</Text>
              <Pressable
                style={[styles.selectBox, !!ownerId && styles.selectBoxOn]}
                onPress={isMgr || !isEdit ? () => setSheet('owner') : undefined}
              >
                <Text style={styles.selectTxt} numberOfLines={1}>{ownerName}</Text>
                {isMgr || !isEdit ? <Feather name="chevron-down" size={16} color={Colors.textMuted} /> : null}
              </Pressable>

              <PrimaryButton
                label="Next: fuel & consumption ›"
                onPress={() => {
                  const err1 = validateIndustrialStep1({
                    company,
                    plantSelected: Boolean(plantTypeId),
                    isOtherPlant,
                    otherPlant,
                    requirePhoneOrEmail: !isEdit,
                    phone,
                    email,
                    gstin,
                  });
                  if (err1) {
                    Alert.alert('Required fields', err1);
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
              <Text style={styles.eyebrow}>STEP 2 OF 3 · FUEL &amp; CONSUMPTION</Text>
              <Text style={styles.lbl}>Current fuel *</Text>
              <Pressable style={styles.selectBox} onPress={() => setSheet('fuel')}>
                <Text style={styles.selectTxt}>{fuelName}</Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>

              <Text style={styles.lbl}>
                Main equipment to change for LPG <Text style={styles.lblMuted}>({equipIds.length} selected)</Text>
              </Text>
              <Pressable style={styles.selectBox} onPress={() => setSheet('equip')}>
                <Text style={styles.selectTxt} numberOfLines={1}>{equipDisplay}</Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>

              <Text style={styles.lbl}>If Other — name of the equipment</Text>
              <TextInput
                style={styles.input}
                value={otherEquip}
                onChangeText={setOtherEquip}
                placeholder="Write the equipment"
              />
              <Text style={styles.helperTxt}>
                Saved on this lead and queued for Admin in Masters
              </Text>

              <Text style={styles.lbl}>Daily consumption ({activeUnitCode}/day)</Text>
              <View style={styles.rangeRow}>
                <TextInput
                  style={[styles.input, styles.rangeInput]}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  inputAccessoryViewID={Platform.OS === 'ios' ? NUM_ACCESSORY_ID : undefined}
                  value={dailyUse}
                  onChangeText={setDailyUse}
                  placeholder="Min"
                  placeholderTextColor={Colors.textLight}
                />
                <Text style={styles.rangeTo}>to</Text>
                <TextInput
                  style={[styles.input, styles.rangeInput]}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  inputAccessoryViewID={Platform.OS === 'ios' ? NUM_ACCESSORY_ID : undefined}
                  value={dailyUseMax}
                  onChangeText={setDailyUseMax}
                  placeholder="Max"
                  placeholderTextColor={Colors.textLight}
                />
                {unitChips.length ? (
                  <View style={styles.unitSeg}>
                    {unitChips.slice(0, 2).map(u => {
                      const active = dailyUnitId === u.id;
                      return (
                        <Pressable
                          key={u.id}
                          style={[styles.unitSegBtn, active && styles.unitSegBtnOn]}
                          onPress={() => setDailyUnitId(u.id)}
                        >
                          <Text style={[styles.unitSegTxt, active && styles.unitSegTxtOn]}>
                            {u.code || u.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
              <Text style={styles.helperTxt}>Enter a daily amount or range</Text>

              <Text style={styles.lbl}>Monthly ({activeUnitCode}/mo)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                returnKeyType="done"
                inputAccessoryViewID={Platform.OS === 'ios' ? NUM_ACCESSORY_ID : undefined}
                value={monthlyUse}
                onChangeText={setMonthlyUse}
                placeholder="auto from daily"
              />

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Operating hrs / day</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    inputAccessoryViewID={Platform.OS === 'ios' ? NUM_ACCESSORY_ID : undefined}
                    value={hours}
                    onChangeText={setHours}
                    placeholder="10"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Working days / mo</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    returnKeyType="done"
                    inputAccessoryViewID={Platform.OS === 'ios' ? NUM_ACCESSORY_ID : undefined}
                    value={workingDays}
                    onChangeText={setWorkingDays}
                    placeholder="30"
                  />
                </View>
              </View>

              <Text style={styles.lbl}>Their fuel price (₹/{activeUnitCode} before GST)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                returnKeyType="done"
                inputAccessoryViewID={Platform.OS === 'ios' ? NUM_ACCESSORY_ID : undefined}
                value={customerPrice}
                onChangeText={setCustomerPrice}
                placeholder="Blank → benchmark from Price basis"
              />

              <Text style={styles.lbl}>Plant mobility</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {['Fixed', 'Portable / Mobile', 'Semi-portable'].map(m => (
                  <FilterChip key={m} label={m} active={mobility === m} onPress={() => setMobility(m)} />
                ))}
              </View>

              <Text style={styles.lbl}>Notes — fuel &amp; consumption</Text>
              <TextInput
                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                multiline
                value={consumptionNotes}
                onChangeText={setConsumptionNotes}
                placeholder="Tank size, shift pattern, seasonal variance…"
              />

              <V101Card highlight style={{ marginTop: 16 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary }}>Live estimate &amp; priority score</Text>
                  {liveEst ? <TagPill label={`${estBand} ${estScore}`} tone={toneForBand(estBand)} /> : null}
                </View>
                {liveEst ? (
                  <>
                    <KvRow label="Monthly LPG eq." value={`${inr(estKgMo)} kg`} mono />
                    <KvRow label="Est. customer saving / mo" value={formatLakhCrore(estSavMo)} valueColor={Colors.primary} />
                    <KvRow label="CO₂ avoided / year" value={`${inr(estCo2Yr)} t`} last />
                  </>
                ) : (
                  <Text style={styles.hint}>
                    {estError || 'Enter daily fuel consumption to preview the server estimate.'}
                  </Text>
                )}
              </V101Card>

              <PrimaryButton
                label="Next: pipeline & evidence ›"
                onPress={() => {
                  const err2 = validateIndustrialStep2({
                    fuelSelected: Boolean(fuelId),
                    hours,
                    workingDays,
                    dailyUse,
                    monthlyUse,
                  });
                  if (err2) {
                    Alert.alert('Check fuel & consumption', err2);
                    return;
                  }
                  setStep(3);
                }}
                style={{ marginTop: 16 }}
              />
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Text style={styles.eyebrow}>STEP 3 OF 3 · PIPELINE &amp; EVIDENCE</Text>
              <Text style={styles.lbl}>Stage</Text>
              <Pressable style={styles.selectBox} onPress={() => setSheet('stage')}>
                <Text style={styles.selectTxt}>{stageName}</Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>
              <Text style={styles.hint}>
                Next follow-up auto-suggested for {suggestedFollowUp} (+{cadenceDaysVal} d cadence)
              </Text>

              <Text style={styles.lbl}>Sales engineer (owner)</Text>
              <Pressable style={styles.selectBox} onPress={isMgr || !isEdit ? () => setSheet('owner') : undefined}>
                <Text style={styles.selectTxt}>{ownerName}</Text>
                {isMgr || !isEdit ? <Feather name="chevron-down" size={16} color={Colors.textMuted} /> : null}
              </Pressable>

              <Text style={styles.lbl}>Lead source</Text>
              <Pressable style={styles.selectBox} onPress={() => setSheet('source')}>
                <Text style={styles.selectTxt}>{sourceName}</Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>

              <Text style={styles.lbl}>Notes / burner findings</Text>
              <TextInput
                style={[styles.input, { minHeight: 86, textAlignVertical: 'top' }]}
                multiline
                value={note}
                onChangeText={setNote}
                placeholder="Observations at plant, decision timeline, fuel supplier…"
              />

              <PrimaryButton
                label={saving ? 'Saving lead…' : isEdit ? 'Save changes' : 'Save lead'}
                icon="check"
                disabled={saving}
                onPress={() => void handleSave()}
                style={{ marginTop: 18 }}
              />
            </>
          ) : null}
        </ScrollView>
      )}

      {Platform.OS === 'ios' ? (
        <InputAccessoryView nativeID={NUM_ACCESSORY_ID}>
          <View style={styles.kbBar}>
            <View style={{ flex: 1 }} />
            <Pressable onPress={Keyboard.dismiss} hitSlop={8} style={styles.kbDoneBtn}>
              <Text style={styles.kbDoneTxt}>Done</Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      ) : null}

      <Modal visible={mapModal} transparent animationType="slide" onRequestClose={() => setMapModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={styles.backdrop} onPress={() => setMapModal(false)} />
          <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.modalTopRow}>
            <Pressable onPress={() => setMapModal(false)} hitSlop={8}>
              <Text style={styles.modalLink}>Cancel</Text>
            </Pressable>
            <Text style={[styles.sheetTitle, { marginBottom: 0 }]}>Site location</Text>
            <Pressable onPress={() => setMapModal(false)} hitSlop={8}>
              <Text style={styles.modalLink}>Done</Text>
            </Pressable>
          </View>

          <InteractiveSiteMap
            lat={sitePin?.lat ?? 17.385}
            lng={sitePin?.lng ?? 78.4867}
            height={210}
            onPinChange={(lat, lng) => void handleMapPinMove(lat, lng)}
          />

          <View style={[styles.inlineInputBox, { marginTop: 10 }]}>
            <Feather name="search" size={14} color={Colors.textMuted} />
            <TextInput
              style={[styles.inlineInput, { marginLeft: 8 }]}
              value={mapSearch}
              onChangeText={setMapSearch}
              placeholder="Search address or drop a pin…"
              placeholderTextColor={Colors.textLight}
              returnKeyType="search"
              onSubmitEditing={() => void searchAddressOnMap()}
            />
            {mapSearch.length > 0 ? (
              <Pressable onPress={() => setMapSearch('')} hitSlop={8} accessibilityLabel="Clear address search">
                <Feather name="x-circle" size={14} color={Colors.textLight} />
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.helperTxt}>
            Visits are checked against this 200 m pin. You or a manager can adjust it later; earlier visits keep their coordinates.
          </Text>

          <V101Card style={{ marginTop: 10 }}>
            <KvRow
              label="Coordinates"
              value={sitePin ? `${sitePin.lat.toFixed(4)}, ${sitePin.lng.toFixed(4)}` : 'Not set'}
              mono
            />
            <KvRow
              label="Address"
              value={sitePin?.addr || city.trim() || '—'}
            />
            <KvRow
              label="Accuracy"
              value={sitePin?.accuracy != null ? `±${Math.round(sitePin.accuracy)} m (GPS + network)` : '±9 m (GPS + network)'}
              last
            />
          </V101Card>

          <View style={styles.row2}>
            <PrimaryButton
              label={locating ? 'Locating…' : 'Use my current location'}
              icon="map-pin"
              variant="outline"
              disabled={locating}
              onPress={() => void useCurrentLocation(false)}
              style={{ flex: 1, marginTop: 8 }}
            />
            <PrimaryButton
              label="Confirm pin"
              onPress={() => {
                if (!sitePin) {
                  void useCurrentLocation(true);
                } else {
                  setMapModal(false);
                }
              }}
              style={{ flex: 1, marginTop: 8 }}
            />
          </View>

          <Text style={[styles.helperTxt, { marginTop: 10 }]}>
            Visits are checked against this point. If it is wrong, the engineer or manager can move the pin later; earlier visits keep their own coordinates.
          </Text>
          </View>
        </View>
      </Modal>

      <PickerSheet
        visible={sheet === 'state'}
        title="State"
        options={(lookups?.states || []).map(s => ({ value: s.id, label: s.name || s.code || s.id }))}
        selected={stateId}
        onSelect={v => {
          setStateId(v);
          setResolvedStateName('');
        }}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'plant'}
        title="Plant type / industry"
        options={plantPickerOptions}
        selected={plantTypeId}
        onSelect={v => {
          setPlantTypeId(v);
          const mappings = (options?.['plant-equipment-mappings'] || []).filter(m => m.plantTypeId === v);
          if (mappings.length) setEquipIds([String(mappings[0].equipmentTypeId)]);
        }}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'equip'}
        title={`Main equipment · ${plantName}`}
        multi
        options={mappedEquipment.map(e => ({ value: e.id, label: e.name || e.code || e.id }))}
        selected={equipIds}
        onConfirmMulti={setEquipIds}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'fuel'}
        title="Current fuel"
        options={(options?.fuels || []).map(f => ({ value: f.id, label: f.name || f.code || f.id }))}
        selected={fuelId}
        onSelect={setFuelId}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'stage'}
        title="Lead stage"
        options={(options?.['lead-stages'] || []).map(s => ({ value: s.id, label: s.name || s.code || s.id }))}
        selected={stageId}
        onSelect={setStageId}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'owner'}
        title="Sales engineer"
        options={(lookups?.employees || []).map(e => ({ value: e.id, label: e.fullName }))}
        selected={ownerId}
        onSelect={setOwnerId}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'source'}
        title="Lead source"
        options={(options?.['lead-sources'] || []).map(s => ({ value: s.id, label: s.name || s.code || s.id }))}
        selected={sourceId}
        onSelect={setSourceId}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

function plantOtherNeeded(plantObj?: { code?: string | null; name?: string }) {
  return !!plantObj && /other/i.test(`${plantObj.code || ''} ${plantObj.name || ''}`);
}

function PreviewNewIndustrialLeadScreen({ src }: { src?: string }) {
  const user = useAuthStore(s => s.user);
  const me = personForRole(user?.role.key);
  const { createLead: createPreviewLead } = useV101Store();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [savedId, setSavedId] = useState<string | null>(null);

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

  const [fuel, setFuel] = useState('Furnace oil (FO)');
  const [dailyUse, setDailyUse] = useState('');
  const [unit, setUnit] = useState<'L/day' | 'L/hr' | 'L/month'>('L/day');
  const [hours, setHours] = useState('10');
  const [mobility, setMobility] = useState('Fixed');

  const [stage, setStage] = useState<LeadStage>('New');
  const [owner, setOwner] = useState(me.n);
  const [source, setSource] = useState(src || 'Field visit');
  const [note, setNote] = useState('');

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
    const err1 = validateIndustrialStep1({
      company,
      plantSelected: Boolean(plant),
      isOtherPlant: plant === 'Other',
      otherPlant,
      requirePhoneOrEmail: true,
      phone,
      email,
    });
    if (err1) {
      Alert.alert('Required', err1);
      setStep(1);
      return;
    }
    const err2 = validateIndustrialStep2({
      fuelSelected: Boolean(fuel),
      isOtherEquip: equip.includes('Other — write the equipment'),
      otherEquip,
      hours,
      dailyUse,
    });
    if (err2) {
      Alert.alert('Check Step 2', err2);
      setStep(2);
      return;
    }
    const created = createPreviewLead(
      {
        seg: 'ind',
        n: company.trim(),
        city: city.trim() || 'Hyderabad',
        state: stateName,
        plant: plant === 'Other' ? otherPlant.trim() || 'Other' : plant,
        equip: [...equip, otherEquip.trim()].filter(Boolean).join(', ') || 'Burner',
        fuel,
        dailyUse: Number(dailyUse) || 0,
        unit,
        hours: Number(hours) || 10,
        contact: contact.trim() || 'Contact',
        desig: desig.trim(),
        phone: phone.trim(),
        email: email.trim(),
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

      <View style={styles.stepBar}>
        {[1, 2, 3].map(n => (
          <Pressable key={n} style={[styles.stepSeg, n <= step && styles.stepSegOn]} onPress={() => setStep(n as 1 | 2 | 3)} />
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 1 ? (
          <>
            <Text style={styles.eyebrow}>STEP 1 OF 3 · SITE, PLANT &amp; CONTACT</Text>
            <Text style={styles.lbl}>Company name *</Text>
            <TextInput style={styles.input} value={company} onChangeText={setCompany} placeholder="e.g. SLMI Infra Projects Pvt Ltd" />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>City / industrial area</Text>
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

            <PrimaryButton
              label="Next: fuel & consumption ›"
              onPress={() => {
                const err1 = validateIndustrialStep1({
                  company,
                  plantSelected: Boolean(plant),
                  isOtherPlant: plant === 'Other',
                  otherPlant,
                  requirePhoneOrEmail: true,
                  phone,
                  email,
                });
                if (err1) {
                  Alert.alert('Required fields', err1);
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
            <Text style={styles.eyebrow}>STEP 2 OF 3 · FUEL &amp; CONSUMPTION</Text>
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
                <Text style={{ fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary }}>Live estimate &amp; priority score</Text>
                <TagPill label={`${liveEst.band} ${liveEst.score}`} tone={toneForBand(liveEst.band)} />
              </View>
              <KvRow label="Monthly LPG eq." value={`${inr(liveEst.kgMo)} kg`} mono />
              <KvRow label="Est. customer saving / mo" value={formatLakhCrore(liveEst.savMo)} valueColor={Colors.primary} />
            <KvRow label="CO₂ avoided / year" value={`${inr(liveEst.co2YearT)} t`} last />
            </V101Card>

            <PrimaryButton
              label="Next: pipeline & evidence ›"
              onPress={() => {
                const err2 = validateIndustrialStep2({
                  fuelSelected: Boolean(fuel),
                  isOtherEquip: equip.includes('Other — write the equipment'),
                  otherEquip,
                  hours,
                  dailyUse,
                });
                if (err2) {
                  Alert.alert('Check fuel & consumption', err2);
                  return;
                }
                setStep(3);
              }}
              style={{ marginTop: 16 }}
            />
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.eyebrow}>STEP 3 OF 3 · PIPELINE &amp; EVIDENCE</Text>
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

      <Modal visible={mapModal} transparent animationType="slide" onRequestClose={() => setMapModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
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
        </View>
      </Modal>

      <PickerSheet
        visible={sheet === 'state'}
        title="State"
        options={V101_OPTIONS.lists.state.filter(s => s.t !== 'All states').map(s => ({ value: s.t, label: s.t }))}
        selected={stateName}
        onSelect={setStateName}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'plant'}
        title="Plant type (industry)"
        options={V101_OPTIONS.lists.plantForm.map(p => ({ value: p.t, label: p.t, group: p.g }))}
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
        options={V101_OPTIONS.lists.fuelForm.map(f => ({ value: f.t, label: f.t, group: f.g }))}
        selected={fuel}
        onSelect={setFuel}
        onClose={() => setSheet(null)}
      />

      <PickerSheet
        visible={sheet === 'stage'}
        title="Lead stage"
        options={V101_OPTIONS.lists.stage.filter(s => s.t !== 'All stages').map(s => ({ value: s.t, label: s.t }))}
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
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  stepBar: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  stepSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.border },
  stepSegOn: { backgroundColor: Colors.primary },
  content: { padding: 14, paddingBottom: 36 },
  kbBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F4F6', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border, paddingHorizontal: 14, paddingVertical: 8 },
  kbDoneBtn: { paddingHorizontal: 10, paddingVertical: 4 },
  kbDoneTxt: { fontFamily: FontFamily.bold, fontSize: 15, color: Colors.primary },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rangeInput: { flex: 1, minWidth: 68 },
  rangeTo: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.textMuted },
  unitSeg: { flexDirection: 'row', borderRadius: Radius.md, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.cream },
  unitSegBtn: { paddingHorizontal: 11, paddingVertical: 10, justifyContent: 'center', alignItems: 'center' },
  unitSegBtnOn: { backgroundColor: Colors.primary },
  unitSegTxt: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text },
  unitSegTxtOn: { color: '#FFFFFF' },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.7, color: Colors.primary, marginBottom: 6 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  hint: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.primary, marginTop: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  inputDisabled: { backgroundColor: '#F3F5F1', color: Colors.textLight },
  inlineInputBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, minHeight: 42 },
  inlineInput: { flex: 1, fontFamily: FontFamily.mono, fontSize: 13.5, color: Colors.text, paddingVertical: 8 },
  coordTxt: { fontFamily: FontFamily.mono, fontSize: 12.5, color: Colors.text },
  validBadge: { fontFamily: FontFamily.bold, fontSize: 11.5, color: Colors.primary, marginLeft: 8 },
  lblMuted: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted },
  helperTxt: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 4, lineHeight: 16 },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectBoxOn: { borderColor: Colors.primary },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
  modalTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalLink: { fontFamily: FontFamily.semibold, fontSize: 14, color: Colors.primary },
  staticMapWrap: { height: 155, borderRadius: Radius.md, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border, backgroundColor: '#EEF1EA' },
  staticMapImg: { width: '100%', height: '100%' },
  staticMapLegend: { position: 'absolute', left: 8, bottom: 8, backgroundColor: 'rgba(255,255,255,0.92)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  staticMapLegendTxt: { fontFamily: FontFamily.medium, fontSize: 10.5, color: Colors.text },
  mapBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: Colors.primarySoft, borderRadius: Radius.md, padding: 11, marginTop: 12 },
  mapBtnTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.primary },
  savedHero: { alignItems: 'center', paddingVertical: 18 },
  checkBadge: { width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  savedSub: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.textMuted, marginTop: 2 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 10 },
});
