/**
 * V101 Masters Reference Screen (`app/(app)/masters.tsx`).
 * Mirrors V101 `SCR.masters` and `mastersSeed.json`:
 * - Plant types (22 primary + 37 extra = 59 industrial sectors with mapped equipment)
 * - Equipment master (40 industrial conversion templates)
 * - Fuel master (32 fuels with NCV, efficiency, LPG equivalence & benchmark ₹/unit)
 * - Summary table of all master picklists
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../../src/auth/store';
import { canEditMasters } from '../../src/auth/roles';
import { Colors, FontFamily, Radius } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  FoldableCard,
  KvRow,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import { V101_MASTERS_SEED } from '../../src/v101/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createMasterRecord,
  createPlantEquipmentMapping,
  getMasterRecords,
  getMasterTypes,
  listAllMasterRecords,
  setMasterRecordStatus,
  updateMasterRecord,
  type MasterRecord,
} from '../../src/services/masters';

type MastersTab = 'plant' | 'equip' | 'fuel' | 'mapping' | 'all';

const ALL_LIST_SUMMARY: Array<[string, string]> = [
  ['Plant type → main equipment', '22 + Other'],
  ['More plant types', '37 · Admin-enabled'],
  ['Equipment master', '39 + Other'],
  ['Fuel master', '32 · 27 with an estimate'],
  ['Items (Zoho)', '927 · 17 categories'],
  ['Vendor categories (BOQ heads)', '14'],
  ['Stages', '9 · with cadence'],
  ['Payment terms · units', '6 · L · KL · kg · MT · No.'],
];

export default function MastersScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewMastersScreen /> : <ServerMastersScreen />;
}

function ServerMastersScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<MastersTab>('plant');
  const [selectedType, setSelectedType] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MasterRecord | null>(null);
  const [fName, setFName] = useState('');
  const [fCode, setFCode] = useState('');
  const [fLpgFactor, setFLpgFactor] = useState('');
  const [fCo2Factor, setFCo2Factor] = useState('');
  const [fCapacityKg, setFCapacityKg] = useState('');
  const [fScorePoints, setFScorePoints] = useState('');
  const [saving, setSaving] = useState(false);

  const [selectedPlantId, setSelectedPlantId] = useState('');
  const [eqPickerOpen, setEqPickerOpen] = useState(false);

  const activeType =
    tab === 'plant'
      ? 'plant-types'
      : tab === 'equip'
      ? 'equipment-types'
      : tab === 'fuel'
      ? 'fuels'
      : tab === 'mapping'
      ? 'plant-equipment-mappings'
      : selectedType;

  const types = useQuery({
    queryKey: ['master-types', user?.id],
    queryFn: ({ signal }) => getMasterTypes(signal),
    enabled: tab === 'all',
  });

  const records = useQuery({
    queryKey: ['master', user?.id, activeType, query, page],
    queryFn: ({ signal }) => getMasterRecords(activeType, query, page, signal),
    enabled: !!activeType && tab !== 'mapping',
  });

  const mappingData = useQuery({
    queryKey: ['master-mappings', user?.id],
    queryFn: async ({ signal }) => {
      const [plants, equips, mappings] = await Promise.all([
        listAllMasterRecords('plant-types', signal),
        listAllMasterRecords('equipment-types', signal),
        listAllMasterRecords('plant-equipment-mappings', signal),
      ]);
      return { plants, equips, mappings };
    },
    enabled: !!user?.id && tab === 'mapping',
  });

  const activePlantId = selectedPlantId || mappingData.data?.plants?.[0]?.id || '';
  const plantEquipRows = useMemo(() => {
    const eqMap = new Map((mappingData.data?.equips || []).map(e => [e.id, e]));
    return (mappingData.data?.mappings || [])
      .filter(m => m.plantTypeId === activePlantId)
      .map(m => ({ ...m, equipName: eqMap.get(m.equipmentTypeId || '')?.name || m.equipmentTypeId || 'Equipment' }));
  }, [mappingData.data, activePlantId]);

  const changeTab = (next: MastersTab) => {
    setTab(next);
    setSelectedType('');
    setQuery('');
    setPage(1);
  };

  async function invalidateLeadMasters() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['master'] }),
      queryClient.invalidateQueries({ queryKey: ['master-mappings'] }),
      queryClient.invalidateQueries({ queryKey: ['lead-lookups'] }),
      queryClient.invalidateQueries({ queryKey: ['lead-options'] }),
      queryClient.invalidateQueries({ queryKey: ['priority-pricing'] }),
    ]);
  }

  function openEditor(item?: MasterRecord) {
    setEditingItem(item || null);
    setFName(item?.name || '');
    setFCode(item?.code || '');
    setFLpgFactor(item?.lpgConversionFactor != null ? String(item.lpgConversionFactor) : '');
    setFCo2Factor(item?.co2Factor != null ? String(item.co2Factor) : '');
    setFCapacityKg(item?.capacityKg != null ? String(item.capacityKg) : '');
    setFScorePoints(item?.scorePoints != null ? String(item.scorePoints) : '');
    setEditorOpen(true);
  }

  async function handleSaveMaster() {
    if (!activeType || !fName.trim()) {
      Alert.alert('Missing name', 'Master item name is required.');
      return;
    }
    const payload: Record<string, unknown> = {
      name: fName.trim(),
      ...(fCode.trim() ? { code: fCode.trim() } : {}),
    };
    if (activeType === 'fuels') {
      if (fLpgFactor.trim()) payload.lpgConversionFactor = Number(fLpgFactor);
      if (fCo2Factor.trim()) payload.co2Factor = Number(fCo2Factor);
      if (fScorePoints.trim()) payload.scorePoints = Number(fScorePoints);
    }
    if (activeType === 'cylinder-types' && fCapacityKg.trim()) {
      payload.capacityKg = Number(fCapacityKg);
    }
    setSaving(true);
    try {
      if (editingItem) {
        await updateMasterRecord(activeType, editingItem.id, Number(editingItem.version ?? 1), payload);
      } else {
        await createMasterRecord(activeType, {
          ...payload,
          code: fCode.trim() || fName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          active: true,
        });
      }
      await invalidateLeadMasters();
      setEditorOpen(false);
      Alert.alert('Saved', editingItem ? 'Master record updated.' : 'Master record created.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to save master record.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(type: string, item: MasterRecord) {
    try {
      await setMasterRecordStatus(type, item.id, item.active === false, Number(item.version ?? 1));
      await invalidateLeadMasters();
    } catch (e) {
      Alert.alert('Status change failed', e instanceof Error ? e.message : 'Unable to update status.');
    }
  }

  async function handleAddPlantMapping(equipmentTypeId: string) {
    if (!activePlantId || !equipmentTypeId) return;
    try {
      await createPlantEquipmentMapping({
        plantTypeId: activePlantId,
        equipmentTypeId,
        sortOrder: plantEquipRows.length + 1,
      });
      await invalidateLeadMasters();
      Alert.alert('Mapped', 'Equipment mapped to plant/industry and available immediately in Lead forms.');
    } catch (e) {
      Alert.alert('Mapping failed', e instanceof Error ? e.message : 'Already mapped or invalid.');
    }
  }

  return (
    <View style={styles.screen}>
      <V101Header title="Masters" showBack showBell={false} showAvatar={false} />
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 80 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={records.isRefetching || types.isRefetching || mappingData.isRefetching}
            onRefresh={() => {
              if (tab === 'mapping') void mappingData.refetch();
              else if (activeType) void records.refetch();
              if (tab === 'all') void types.refetch();
            }}
          />
        }
      >
        <BreadcrumbBar parts={['More', 'Masters']} />
        <Text style={styles.sub}>
          {isAdmin
            ? 'Create, edit, and map Plant types, Equipment, Fuels, and TEaaS industry → equipment. Changes sync immediately to Lead forms.'
            : 'Read-only · reference picklists from the server.'}
        </Text>

        <View style={{ marginVertical: 10 }}>
          <SegmentedTabs<MastersTab>
            small
            value={tab}
            onChange={changeTab}
            options={[
              { key: 'plant', label: 'Plants' },
              { key: 'equip', label: 'Equipment' },
              { key: 'fuel', label: 'Fuels' },
              { key: 'mapping', label: 'Industry→Eq' },
              { key: 'all', label: 'All lists' },
            ]}
          />
        </View>

        {tab === 'mapping' ? (
          mappingData.isPending ? (
            <ActivityIndicator color={Colors.primary} />
          ) : (
            <>
              <SectionLabel>Select Plant Type / TEaaS Industry</SectionLabel>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
                {(mappingData.data?.plants || []).map(p => (
                  <FilterChip
                    key={p.id}
                    label={p.name || p.id}
                    active={activePlantId === p.id}
                    onPress={() => setSelectedPlantId(p.id)}
                  />
                ))}
              </ScrollView>

              <SectionLabel>{`Mapped Equipment (${plantEquipRows.length})`}</SectionLabel>
              {plantEquipRows.length === 0 ? (
                <V101Card>
                  <Text style={styles.sub}>No equipment mapped yet for this plant type / industry.</Text>
                </V101Card>
              ) : (
                plantEquipRows.map(m => (
                  <V101Card key={m.id}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.title}>{m.equipName}</Text>
                      <TagPill label={m.active === false ? 'Inactive' : 'Active'} tone={m.active === false ? 'gry' : 'grn'} />
                    </View>
                    {isAdmin ? (
                      <PrimaryButton
                        small
                        variant="outline"
                        label={m.active === false ? 'Enable mapping' : 'Disable mapping'}
                        onPress={() => void handleToggleActive('plant-equipment-mappings', m)}
                        style={{ marginTop: 8 }}
                      />
                    ) : null}
                  </V101Card>
                ))
              )}
              {isAdmin && activePlantId ? (
                <PrimaryButton
                  icon="plus"
                  label="Map equipment to this plant / industry"
                  onPress={() => setEqPickerOpen(true)}
                  style={{ marginTop: 8 }}
                />
              ) : null}
            </>
          )
        ) : tab === 'all' && !selectedType ? (
          types.isPending ? (
            <ActivityIndicator color={Colors.primary} />
          ) : types.isError ? (
            <Text style={styles.sub} onPress={() => void types.refetch()}>
              {`${types.error.message} · Tap to retry`}
            </Text>
          ) : (
            Object.keys(types.data.data)
              .sort()
              .map(key => (
                <Pressable
                  key={key}
                  onPress={() => {
                    setSelectedType(key);
                    setPage(1);
                  }}
                >
                  <V101Card>
                    <Text style={[styles.title, { textTransform: 'capitalize' }]}>
                      {key.replace(/-/g, ' ')}
                    </Text>
                  </V101Card>
                </Pressable>
              ))
          )
        ) : (
          <>
            {tab === 'all' ? (
              <Text
                style={styles.countMeta}
                onPress={() => {
                  setSelectedType('');
                  setPage(1);
                }}
              >
                {`‹ All lists · ${activeType}`}
              </Text>
            ) : null}
            <SearchBar
              value={query}
              onChangeText={value => {
                setQuery(value);
                setPage(1);
              }}
              placeholder="Search master items…"
            />
            {records.isPending ? (
              <ActivityIndicator color={Colors.primary} />
            ) : records.isError ? (
              <Text style={styles.sub} onPress={() => void records.refetch()}>
                {`${records.error.message} · Tap to retry`}
              </Text>
            ) : (
              <>
                <Text style={styles.countMeta}>{`${records.data.meta.total} records`}</Text>
                {records.data.data.length ? (
                  records.data.data.map(item => (
                    <V101Card key={item.id}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.title}>{item.name || item.code || item.id}</Text>
                        <TagPill label={item.active === false ? 'Inactive' : 'Active'} tone={item.active === false ? 'gry' : 'grn'} />
                      </View>
                      {item.code ? <Text style={styles.sub}>{item.code}</Text> : null}
                      {Object.entries(item)
                        .filter(
                          ([key, value]) =>
                            ['lpgConversionFactor', 'co2Factor', 'capacityKg', 'dimension', 'scorePoints', 'followUpDays'].includes(key) &&
                            value != null,
                        )
                        .map(([key, value]) => (
                          <KvRow key={key} label={key} value={String(value)} mono />
                        ))}
                      {isAdmin ? (
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                          <PrimaryButton
                            small
                            variant="outline"
                            icon="edit-2"
                            label="Edit"
                            onPress={() => openEditor(item)}
                            style={{ flex: 1 }}
                          />
                          <PrimaryButton
                            small
                            variant="outline"
                            label={item.active === false ? 'Activate' : 'Deactivate'}
                            onPress={() => void handleToggleActive(activeType, item)}
                            style={{ flex: 1 }}
                          />
                        </View>
                      ) : null}
                    </V101Card>
                  ))
                ) : (
                  <Text style={styles.sub}>No records found.</Text>
                )}
                <View style={styles.rowBetween}>
                  <Text style={styles.countMeta} onPress={() => setPage(Math.max(1, page - 1))}>
                    {page > 1 ? 'Previous' : ''}
                  </Text>
                  <Text style={styles.countMeta}>{`Page ${page}`}</Text>
                  <Text
                    style={styles.countMeta}
                    onPress={() => {
                      if (page * records.data.meta.pageSize < records.data.meta.total) setPage(page + 1);
                    }}
                  >
                    {page * records.data.meta.pageSize < records.data.meta.total ? 'Next' : ''}
                  </Text>
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {isAdmin && activeType && tab !== 'mapping' ? (
        <FloatingFab onPress={() => openEditor()} />
      ) : null}

      <Modal visible={editorOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditorOpen(false)}>
        <View style={styles.screen}>
          <V101Header
            title={editingItem ? `Edit ${activeType}` : `Add ${activeType}`}
            showBack
            onBack={() => setEditorOpen(false)}
            showBell={false}
            showAvatar={false}
          />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.lbl}>NAME *</Text>
            <TextInput style={styles.input} value={fName} onChangeText={setFName} placeholder="Display name" />

            <Text style={styles.lbl}>CODE</Text>
            <TextInput style={styles.input} value={fCode} onChangeText={setFCode} placeholder="Auto-generated if blank" />

            {activeType === 'fuels' ? (
              <>
                <Text style={styles.lbl}>LPG CONVERSION FACTOR</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fLpgFactor} onChangeText={setFLpgFactor} placeholder="e.g. 0.78" />
                <Text style={styles.lbl}>CO2 FACTOR (KG / UNIT)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fCo2Factor} onChangeText={setFCo2Factor} placeholder="e.g. 2.68" />
                <Text style={styles.lbl}>FIT SCORE POINTS</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fScorePoints} onChangeText={setFScorePoints} placeholder="e.g. 15" />
              </>
            ) : null}

            {activeType === 'cylinder-types' ? (
              <>
                <Text style={styles.lbl}>CAPACITY (KG)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={fCapacityKg} onChangeText={setFCapacityKg} placeholder="19 or 47.5" />
              </>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <PrimaryButton variant="outline" label="Cancel" onPress={() => setEditorOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton label={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={() => void handleSaveMaster()} style={{ flex: 2 }} />
            </View>
          </ScrollView>
        </View>
      </Modal>

      <PickerSheet
        visible={eqPickerOpen}
        title="Map equipment to plant / industry"
        selected=""
        options={(mappingData.data?.equips || [])
          .filter(e => e.active !== false)
          .map(e => ({ value: e.id, label: e.name || e.id }))}
        onSelect={eqId => void handleAddPlantMapping(eqId)}
        onClose={() => setEqPickerOpen(false)}
      />
    </View>
  );
}

function PreviewMastersScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role.key === 'ADMIN';

  const [tab, setTab] = useState<MastersTab>('plant');
  const [query, setQuery] = useState('');

  const plantCards = useMemo(() => {
    const p1 = V101_MASTERS_SEED.phones.find(p => p.idx === 1)?.cards || [];
    const p2 = V101_MASTERS_SEED.phones.find(p => p.idx === 2)?.cards || [];
    const combined = [...p1, ...p2];
    const q = query.trim().toLowerCase();
    return q ? combined.filter(c => c.raw.toLowerCase().includes(q)) : combined;
  }, [query]);

  const equipCards = useMemo(() => {
    const cards = V101_MASTERS_SEED.phones.find(p => p.idx === 3)?.cards || [];
    const q = query.trim().toLowerCase();
    return q ? cards.filter(c => c.raw.toLowerCase().includes(q)) : cards;
  }, [query]);

  const fuelCards = useMemo(() => {
    const cards = V101_MASTERS_SEED.phones.find(p => p.idx === 4)?.cards || [];
    const q = query.trim().toLowerCase();
    return q ? cards.filter(c => c.raw.toLowerCase().includes(q)) : cards;
  }, [query]);

  return (
    <View style={styles.screen}>
      <V101Header title="Masters" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <BreadcrumbBar parts={['More', 'Masters']} />
        <Text style={styles.sub}>
          {isAdmin
            ? 'Master reference lists · pickers across Leads, Proposals and Vendors read from these tables.'
            : 'Read-only · edited by the admin team. Pickers on the lead form use these lists offline.'}
        </Text>

        <View style={{ marginVertical: 10 }}>
          <SegmentedTabs<MastersTab>
            small
            value={tab}
            onChange={setTab}
            options={[
              { key: 'plant', label: 'Plants' },
              { key: 'equip', label: 'Equipment' },
              { key: 'fuel', label: 'Fuels' },
              { key: 'all', label: 'All lists' },
            ]}
          />
        </View>

        {tab !== 'all' ? (
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search master items…" />
        ) : null}

        {tab === 'plant' ? (
          <View>
            <Text style={styles.countMeta}>{`${plantCards.length} plant types`}</Text>
            {plantCards.map((c, idx) => (
              <FoldableCard
                key={`${c.title}-${idx}`}
                title={c.title || 'Plant type'}
                defaultCollapsed={idx > 3 && !query}
              >
                <Text style={styles.rawText}>{c.raw.replace(c.title, '').trim() || c.ps.join(', ')}</Text>
              </FoldableCard>
            ))}
          </View>
        ) : null}

        {tab === 'equip' ? (
          <View>
            <Text style={styles.countMeta}>{`${equipCards.length} equipment specifications`}</Text>
            {equipCards.map((c, idx) => (
              <V101Card key={idx}>
                <Text style={styles.title}>{c.raw.split('Today')[0]?.trim()}</Text>
                <Text style={styles.sub}>{c.ps[0] || c.raw}</Text>
              </V101Card>
            ))}
          </View>
        ) : null}

        {tab === 'fuel' ? (
          <View>
            <Text style={styles.countMeta}>{`${fuelCards.length} fuels`}</Text>
            {fuelCards.map((c, idx) => (
              <V101Card key={idx}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{c.raw.split('Liquid')[0]?.split('Solid')[0]?.split('Electric')[0]?.split('Gaseous')[0]?.trim()}</Text>
                  {c.tags[0] ? <TagPill label={c.tags[0]} tone="grn" /> : null}
                </View>
                <Text style={styles.sub}>{c.ps[0]}</Text>
                <View style={{ marginTop: 6 }}>
                  {c.kvs.map((kv, ki) => (
                    <KvRow key={kv[0]} label={kv[0]} value={kv[1]} mono last={ki === c.kvs.length - 1} />
                  ))}
                </View>
              </V101Card>
            ))}
          </View>
        ) : null}

        {tab === 'all' ? (
          <V101Card>
            {ALL_LIST_SUMMARY.map((m, idx) => (
              <KvRow key={m[0]} label={m[0]} value={m[1]} mono last={idx === ALL_LIST_SUMMARY.length - 1} />
            ))}
          </V101Card>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  countMeta: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.textMuted, marginBottom: 8 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, flex: 1 },
  rawText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.text, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  lbl: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.medium,
    fontSize: 13,
    color: Colors.text,
    marginBottom: 8,
  },
});
