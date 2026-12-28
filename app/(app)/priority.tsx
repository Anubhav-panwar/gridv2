/**
 * V101 Priority Parameters & Price Basis History (`app/(app)/priority.tsx`).
 * Live mode fetches `/price-bases`, `/priority-rules`, `/follow-up-rules`, and `/masters/fuels`.
 * Preview mode uses `useV101Store().prices` and `V101_PRIORITY_SEED`.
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
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canEditMasters } from '../../src/auth/roles';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { Colors, FontFamily, Radius, formatDMY, inr } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  KvRow,
  PrimaryButton,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_PRIORITY_SEED, V101_TODAY, personForRole, useV101Store } from '../../src/v101/store';
import {
  createPriceBasis,
  createPriorityRule,
  extractFuelBenchmarks,
  listFollowUpRules,
  listPriceBases,
  listPriorityRules,
  recalculatePriceBasis,
  recalculatePriorityRules,
  updateFollowUpRule,
  updatePriceBasis,
  updatePriorityRule,
  type ServerPriceBasis,
  type ServerPriorityRule,
} from '../../src/services/priceBases';
import { getMasterRecords } from '../../src/services/masters';
import { getLeadOptions } from '../../src/services/leads';
import { istTodayString } from '../../src/checkins/utils';

type PrioritySeg = 'ind' | 'retail' | 'teaas';

const FACTOR_LABELS: Record<string, string> = {
  heatLoad: 'Heat load',
  volume: 'Consumption volume',
  savings: 'Monthly savings',
  fuelFit: 'Current fuel fit',
  contact: 'Contact completeness',
  stage: 'Pipeline stage',
};

const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function PriorityScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && preview) return <PreviewPriorityScreen />;
  return <ServerPriorityScreen />;
}

function ServerPriorityScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);

  const [seg, setSeg] = useState<PrioritySeg>('ind');
  const [showAllPrices, setShowAllPrices] = useState(false);
  const [showAllFuels, setShowAllFuels] = useState(false);
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [editingBasis, setEditingBasis] = useState<ServerPriceBasis | null>(null);
  const [saving, setSaving] = useState(false);
  const [recalcBusy, setRecalcBusy] = useState(false);

  // Score rule / retail margin modal state
  const [showBandsModal, setShowBandsModal] = useState(false);
  const [highInput, setHighInput] = useState('70');
  const [medInput, setMedInput] = useState('45');
  const [retailZeroInput, setRetailZeroInput] = useState('10000');
  const [retailFullInput, setRetailFullInput] = useState('500000');

  // Cadence edit modal state
  const [editingStage, setEditingStage] = useState<{
    id: string;
    name: string;
    days: string;
    version?: number;
  } | null>(null);

  const query = useQuery({
    queryKey: ['priority-pricing', user?.id],
    queryFn: async ({ signal }) => {
      const [priceBases, priorityRules, followUpRules, leadOpts, stagesRes, cylRes] = await Promise.all([
        listPriceBases({}, signal),
        listPriorityRules(signal).catch(() => []),
        listFollowUpRules(signal).catch(() => []),
        getLeadOptions(signal).catch(() => ({ data: {} as Record<string, Array<Record<string, unknown>>> })),
        getMasterRecords('lead-stages', '', 1, signal).catch(() => ({ data: [] })),
        getMasterRecords('cylinder-types', '', 1, signal).catch(() => ({ data: [] })),
      ]);
      const fuels = (leadOpts?.data?.fuels || []) as Array<{ id: string; code?: string; name?: string; [k: string]: unknown }>;
      const stages = (stagesRes?.data || leadOpts?.data?.['lead-stages'] || []) as Array<{ id: string; name?: string; followUpDays?: number }>;
      const leadTypes = (leadOpts?.data?.['lead-types'] || []) as Array<{ id: string; code?: string; name?: string }>;
      const cylinders = (cylRes?.data || leadOpts?.data?.['cylinder-types'] || []) as Array<{ id: string; name?: string; capacityKg?: number }>;
      return { priceBases, priorityRules, followUpRules, fuels, stages, leadTypes, cylinders };
    },
    enabled: !!user?.id,
  });

  const priceBases = query.data?.priceBases || [];
  const latestPrice = priceBases[0];
  const fuels = query.data?.fuels || [];
  const cylinders = query.data?.cylinders || [];
  const leadTypes = query.data?.leadTypes || [];
  const priorityRules = query.data?.priorityRules || [];
  const latestFuels = useMemo(
    () => (latestPrice ? extractFuelBenchmarks(latestPrice, fuels) : {}),
    [latestPrice, fuels],
  );

  // Price record form state (supports create & edit with from-to dates & retail cylinder prices)
  const [effDate, setEffDate] = useState(istTodayString());
  const [effUntil, setEffUntil] = useState('');
  const [lpgPrice, setLpgPrice] = useState('');
  const [netOffPrice, setNetOffPrice] = useState('');
  const [ldoPrice, setLdoPrice] = useState('');
  const [foPrice, setFoPrice] = useState('');
  const [hsdPrice, setHsdPrice] = useState('');
  const [cylInputs, setCylInputs] = useState<Record<string, { price: string; margin: string }>>({});
  const [whyText, setWhyText] = useState('');

  function openPriceModal(basis?: ServerPriceBasis) {
    setEditingBasis(basis || null);
    const fb = basis ? extractFuelBenchmarks(basis, fuels) : latestFuels;
    setEffDate(basis ? basis.effectiveFrom.slice(0, 10) : istTodayString());
    setEffUntil(basis?.effectiveUntil ? basis.effectiveUntil.slice(0, 10) : '');
    setLpgPrice(basis ? String(basis.lpgPricePerKg ?? '79.48') : latestPrice ? String(latestPrice.lpgPricePerKg ?? '79.48') : '79.48');
    setNetOffPrice(
      basis?.internalNetOffPerKg != null
        ? String(basis.internalNetOffPerKg)
        : latestPrice?.internalNetOffPerKg != null
        ? String(latestPrice.internalNetOffPerKg)
        : '2.1',
    );
    setLdoPrice(String(fb.LDO ?? '78.2'));
    setFoPrice(String(fb.FO ?? '53.5'));
    setHsdPrice(String(fb.HSD ?? '92.8'));
    const nextCyl: Record<string, { price: string; margin: string }> = {};
    const srcCyl = basis?.cylinderPrices || latestPrice?.cylinderPrices || [];
    for (const c of cylinders) {
      const m = srcCyl.find(x => x.cylinderTypeId === c.id);
      nextCyl[c.id] = {
        price: m?.sellingPrice != null ? String(m.sellingPrice) : '',
        margin: m?.marginPerCylinder != null ? String(m.marginPerCylinder) : '',
      };
    }
    setCylInputs(nextCyl);
    setWhyText(basis?.reason || '');
    setShowPriceModal(true);
  }

  async function invalidatePricingConsumers() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['priority-pricing'] }),
      queryClient.invalidateQueries({ queryKey: ['leads-board'] }),
      queryClient.invalidateQueries({ queryKey: ['leads'] }),
      queryClient.invalidateQueries({ queryKey: ['lead'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['reports-analytics'] }),
    ]);
  }

  async function handleSavePrice() {
    const lpg = parseFloat(lpgPrice);
    const netOff = parseFloat(netOffPrice || '0');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effDate) || !(lpg > 0) || !whyText.trim()) {
      Alert.alert('Missing fields', 'Enter YYYY-MM-DD effective date, LPG ₹/kg > 0, and a reason.');
      return;
    }
    if (effUntil.trim() && (!/^\d{4}-\d{2}-\d{2}$/.test(effUntil.trim()) || effUntil.trim() < effDate)) {
      Alert.alert('Invalid end date', 'Effective until date must be YYYY-MM-DD and not earlier than Effective from.');
      return;
    }
    if (netOff > lpg) {
      Alert.alert('Invalid net-off', 'Internal net-off cannot exceed LPG ₹/kg price.');
      return;
    }
    setSaving(true);
    try {
      const monthIndex = Math.max(0, Math.min(11, Number(effDate.slice(5, 7)) - 1));
      const priceMonth = `${MO[monthIndex]}-${effDate.slice(0, 4)}`;
      const fuelEntries: Array<{ fuelId: string; benchmarkPrice: number }> = [];
      const pushFuel = (code: string, rawVal: string) => {
        const match = fuels.find(f => String(f.code || '').toUpperCase() === code);
        const val = parseFloat(rawVal);
        if (match && Number.isFinite(val) && val > 0) {
          fuelEntries.push({ fuelId: match.id, benchmarkPrice: val });
        }
      };
      pushFuel('LDO', ldoPrice);
      pushFuel('FO', foPrice);
      pushFuel('HSD', hsdPrice);

      const cylinderEntries = cylinders.flatMap(c => {
        const row = cylInputs[c.id];
        if (!row) return [];
        const price = parseFloat(row.price);
        const margin = parseFloat(row.margin || '0');
        if (!Number.isFinite(price) || price <= 0) return [];
        return [{
          cylinderTypeId: c.id,
          sellingPrice: price,
          ...(isAdmin && Number.isFinite(margin) ? { marginPerCylinder: margin } : {}),
        }];
      });

      const body = {
        effectiveFrom: effDate,
        effectiveUntil: effUntil.trim() || undefined,
        priceMonth,
        lpgPricePerKg: lpg,
        internalNetOffPerKg: Number.isFinite(netOff) ? netOff : 0,
        liquidTransportPerUnit: Number(editingBasis?.liquidTransportPerUnit ?? latestPrice?.liquidTransportPerUnit ?? 2.36),
        maintenancePercent: Number(editingBasis?.maintenancePercent ?? latestPrice?.maintenancePercent ?? 1),
        fuelPrices: fuelEntries.length ? fuelEntries : undefined,
        cylinderPrices: cylinderEntries.length ? cylinderEntries : undefined,
        reason: whyText.trim(),
      };
      const saved = editingBasis
        ? await updatePriceBasis(editingBasis.id, editingBasis.version, body)
        : await createPriceBasis(body);

      await recalculatePriceBasis(saved.id, 'open').catch(() => undefined);
      await invalidatePricingConsumers();
      setShowPriceModal(false);
      Alert.alert('Saved & re-scored', `Price basis updated to ₹${lpg.toFixed(2)}/kg and open leads re-scored.`);
    } catch (e) {
      Alert.alert('Could not save price basis', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRecalculate(basis?: ServerPriceBasis) {
    setRecalcBusy(true);
    try {
      if (basis) {
        await recalculatePriceBasis(basis.id, 'open');
      }
      await recalculatePriorityRules(activeLeadType?.id ? { leadTypeId: activeLeadType.id } : {});
      await invalidatePricingConsumers();
      Alert.alert('Re-scored', 'All leads for this rule set have been recalculated with current parameters.');
    } catch (e) {
      Alert.alert('Recalculation failed', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setRecalcBusy(false);
    }
  }

  const activeLeadType = useMemo(
    () => leadTypes.find(lt => String(lt.code || lt.name || '').toLowerCase().includes(seg)),
    [leadTypes, seg],
  );

  const activeRule: ServerPriorityRule | undefined = useMemo(() => {
    if (activeLeadType) {
      const match = priorityRules.find(r => r.leadTypeId === activeLeadType.id);
      if (match) return match;
    }
    return seg === 'retail'
      ? priorityRules.find(r => r.retailMarginFullPoint != null) || priorityRules[0]
      : priorityRules[0];
  }, [priorityRules, activeLeadType, seg]);

  const highThreshold = Number(activeRule?.highThreshold ?? 70);
  const medThreshold = Number(activeRule?.mediumThreshold ?? 45);
  const retailZero = Number(activeRule?.retailMarginZeroPoint ?? 10000);
  const retailFull = Number(activeRule?.retailMarginFullPoint ?? 500000);

  const liveRubricRows = useMemo(() => {
    const items = activeRule?.rules;
    if (Array.isArray(items) && items.length) {
      return items.map(item => {
        let ruleText = 'Configured rule';
        if (item.conditionType === 'bands' && Array.isArray(item.bands) && item.bands.length) {
          ruleText = item.bands.map(b => `${b.comparison || '>='} ${b.threshold} = ${b.points}`).join(' · ');
        } else if (item.conditionType === 'mapping') {
          ruleText = 'Master mapping points';
        } else if (item.conditionType === 'fixed') {
          ruleText = `Fixed ${String(item.parameters?.points ?? item.maximumPoints ?? 0)} pts`;
        }
        return {
          factor: FACTOR_LABELS[item.factorCode] || item.factorCode,
          max: item.maximumPoints,
          rule: ruleText,
        };
      });
    }
    return V101_PRIORITY_SEED.rubric;
  }, [activeRule]);

  const fallbackFuels = V101_PRIORITY_SEED.fuels27;

  const cadenceRows = useMemo(() => {
    const stages = query.data?.stages || [];
    const rules = query.data?.followUpRules || [];
    if (!stages.length) {
      return V101_PRIORITY_SEED.cadence.map(([name, val]) => ({
        id: name,
        name,
        days: parseInt(val.replace(/[^\d]/g, ''), 10) || 0,
        label: val,
        version: undefined as number | undefined,
      }));
    }
    return stages.map(s => {
      const rule = rules.find(r => r.stageId === s.id);
      const days = Number(rule?.intervalDays ?? s.followUpDays ?? 0);
      return {
        id: s.id,
        name: s.name || s.id,
        days,
        label: Number.isFinite(days) ? `+${days} d` : '—',
        version: rule?.version,
      };
    });
  }, [query.data?.stages, query.data?.followUpRules]);

  function openBandsModal() {
    setHighInput(String(highThreshold));
    setMedInput(String(medThreshold));
    setRetailZeroInput(String(retailZero));
    setRetailFullInput(String(retailFull));
    setShowBandsModal(true);
  }

  async function handleSaveBands() {
    const hi = Number(highInput);
    const med = Number(medInput);
    if (!Number.isFinite(hi) || !Number.isFinite(med) || hi <= med) {
      Alert.alert('Invalid thresholds', 'High threshold must be strictly greater than Medium threshold.');
      return;
    }
    setSaving(true);
    try {
      const rz = Number(retailZeroInput);
      const rf = Number(retailFullInput);
      const body: Record<string, unknown> = {
        highThreshold: hi,
        mediumThreshold: med,
      };
      if (seg === 'retail') {
        if (Number.isFinite(rz)) body.retailMarginZeroPoint = rz;
        if (Number.isFinite(rf)) body.retailMarginFullPoint = rf;
      }
      if (activeRule?.id && activeRule.version != null) {
        await updatePriorityRule(activeRule.id, activeRule.version, body);
      } else if (activeLeadType?.id) {
        await createPriorityRule({
          leadTypeId: activeLeadType.id,
          effectiveFrom: istTodayString(),
          highThreshold: hi,
          mediumThreshold: med,
          rules: activeRule?.rules || [],
          ...(seg === 'retail' && Number.isFinite(rz) ? { retailMarginZeroPoint: rz } : {}),
          ...(seg === 'retail' && Number.isFinite(rf) ? { retailMarginFullPoint: rf } : {}),
        });
      }
      await recalculatePriorityRules(activeLeadType?.id ? { leadTypeId: activeLeadType.id } : {});
      await invalidatePricingConsumers();
      setShowBandsModal(false);
      Alert.alert('Saved & re-scored', 'Score thresholds updated and all matching leads re-scored.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to save priority rules.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCadence() {
    if (!editingStage) return;
    const days = Number(editingStage.days);
    if (!Number.isInteger(days) || days < 0) {
      Alert.alert('Invalid days', 'Follow-up cadence must be a non-negative whole number of days.');
      return;
    }
    setSaving(true);
    try {
      await updateFollowUpRule(editingStage.id, {
        intervalDays: days,
        effectiveFrom: istTodayString(),
        ...(editingStage.version != null ? { version: editingStage.version } : {}),
      });
      await Promise.all([
        invalidatePricingConsumers(),
        queryClient.invalidateQueries({ queryKey: ['lead-lookups'] }),
        queryClient.invalidateQueries({ queryKey: ['follow-ups'] }),
      ]);
      setEditingStage(null);
      Alert.alert('Saved', `${editingStage.name} follow-up cadence set to +${days} days.`);
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Unable to update follow-up rule.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.screen}>
      <V101Header title="Priority parameters" showBack onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={Colors.primary} />
        }
      >
        <BreadcrumbBar parts={['More', 'Priority parameters']} />

        <Text style={styles.sub}>
          {isAdmin
            ? 'Live rubric, price basis history, retail price list & margins, TEaaS rubric, and follow-up cadence. Changes re-score leads immediately.'
            : 'Read-only · set by the admin team. Price basis history drives leads, proposals & reports.'}
        </Text>

        <View style={{ marginVertical: 10 }}>
          <SegmentedTabs<PrioritySeg>
            small
            value={seg}
            onChange={setSeg}
            options={[
              { key: 'ind', label: 'Industrial' },
              { key: 'retail', label: 'Retail' },
              { key: 'teaas', label: 'TEaaS' },
            ]}
          />
        </View>

        {query.isPending ? (
          <V101Card>
            <ActivityIndicator color={Colors.primary} />
            <Text style={[styles.sub, { textAlign: 'center', marginTop: 8 }]}>Loading parameters & price basis…</Text>
          </V101Card>
        ) : null}

        <SectionLabel right={isAdmin ? 'editable' : undefined}>{`${seg.toUpperCase()} score bands`}</SectionLabel>
        <V101Card>
          <KvRow label="High · work daily" value={`≥ ${highThreshold}`} valueColor={Colors.red} mono />
          <KvRow label="Medium · weekly cadence" value={`≥ ${medThreshold}`} valueColor={Colors.amber} mono />
          <KvRow label="Low · nurture monthly" value={`< ${medThreshold}`} valueColor={Colors.blue} mono last={seg !== 'retail'} />
          {seg === 'retail' ? (
            <>
              <KvRow label="Retail margin 0 pts" value={`₹${inr(retailZero)}/mo`} mono />
              <KvRow label="Retail margin max pts" value={`₹${inr(retailFull)}/mo`} mono last />
            </>
          ) : null}
          {isAdmin ? (
            <PrimaryButton
              small
              variant="outline"
              icon="sliders"
              label={seg === 'retail' ? 'Edit bands & Retail margin thresholds' : 'Edit score bands'}
              onPress={openBandsModal}
              style={{ marginTop: 8 }}
            />
          ) : null}
        </V101Card>

        {seg === 'retail' ? (
          <>
            <SectionLabel>Retail cylinder price list & margins</SectionLabel>
            <V101Card>
              {!(latestPrice?.cylinderPrices || []).length ? (
                <Text style={styles.sub}>No cylinder prices saved on the latest price basis yet.</Text>
              ) : (
                (latestPrice?.cylinderPrices || []).map((cp, idx, arr) => {
                  const cyl = cylinders.find(c => c.id === cp.cylinderTypeId);
                  return (
                    <KvRow
                      key={cp.cylinderTypeId}
                      label={cp.cylinderName || cyl?.name || 'Cylinder'}
                      value={`₹${inr(Number(cp.sellingPrice || 0))}${isAdmin && cp.marginPerCylinder != null ? ` · margin ₹${inr(Number(cp.marginPerCylinder))}` : ''}`}
                      mono
                      last={idx === arr.length - 1}
                    />
                  );
                })
              )}
            </V101Card>
          </>
        ) : null}

        <SectionLabel>{`${seg === 'teaas' ? 'TEaaS' : seg === 'retail' ? 'Retail' : 'Industrial'} score rubric · 100 points`}</SectionLabel>
        <V101Card>
          {liveRubricRows.map((r, idx) => (
            <View
              key={`${r.factor}-${idx}`}
              style={[styles.rubricRow, idx === liveRubricRows.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{r.factor}</Text>
                <Text style={styles.sub}>{r.rule}</Text>
              </View>
              <TagPill label={`${r.max} pts`} tone="grn" />
            </View>
          ))}
        </V101Card>

        <SectionLabel right="used by reports">{`Price basis history · ${priceBases.length} records`}</SectionLabel>
        <V101Card style={{ paddingVertical: 4 }}>
          {!priceBases.length ? (
            <Text style={[styles.sub, { paddingVertical: 12 }]}>No price basis records returned from server.</Text>
          ) : (
            (showAllPrices ? priceBases : priceBases.slice(0, 4)).map((p, idx, arr) => {
              const fb = extractFuelBenchmarks(p, fuels);
              return (
                <Pressable
                  key={p.id}
                  onPress={() => (isAdmin ? openPriceModal(p) : undefined)}
                  style={[styles.rubricRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={styles.title}>{`₹${Number(p.lpgPricePerKg || 0).toFixed(2)}/kg · ${p.priceMonth}`}</Text>
                      {idx === 0 ? <TagPill label="in force" tone="grn" /> : null}
                      {isAdmin && p.internalNetOffPerKg != null ? (
                        <TagPill label={`Net-off ₹${Number(p.internalNetOffPerKg).toFixed(2)}`} tone="blue" />
                      ) : null}
                    </View>
                    <Text style={styles.sub}>
                      {`${formatDMY(p.effectiveFrom)} → ${p.effectiveUntil ? formatDMY(p.effectiveUntil) : 'until changed'} · LDO ₹${(fb.LDO || 0).toFixed(2)} · FO ₹${(fb.FO || 0).toFixed(2)}`}
                    </Text>
                    <Text style={styles.sub}>
                      {`${p.reason || 'Monthly basis'}${p.createdBy ? ` · ${p.createdBy}` : ''}`}
                    </Text>
                  </View>
                  {isAdmin ? <Feather name="edit-2" size={14} color={Colors.textMuted} /> : null}
                </Pressable>
              );
            })
          )}
          {priceBases.length > 4 ? (
            <PrimaryButton
              small
              variant="ghost"
              label={showAllPrices ? 'Show fewer' : `Show all ${priceBases.length}`}
              onPress={() => setShowAllPrices(v => !v)}
            />
          ) : null}
        </V101Card>

        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          <PrimaryButton
            small
            variant="outline"
            label="Report 13 (History)"
            onPress={() => router.push('/(app)/reports')}
            style={{ flex: 1 }}
          />
          {isAdmin ? (
            <PrimaryButton
              small
              icon="plus"
              label="New price basis"
              onPress={() => openPriceModal()}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>

        {isAdmin ? (
          <PrimaryButton
            small
            variant="outline"
            icon="refresh-cw"
            label={recalcBusy ? 'Re-scoring all leads…' : 'Recalculate & re-score all leads'}
            disabled={recalcBusy}
            onPress={() => void handleRecalculate(latestPrice)}
            style={{ marginBottom: 12 }}
          />
        ) : null}

        <SectionLabel right={isAdmin ? 'tap stage to edit' : undefined}>Follow-up cadence</SectionLabel>
        <V101Card>
          {cadenceRows.map((c, idx) => (
            <Pressable
              key={c.id}
              onPress={() =>
                isAdmin && query.data?.stages?.length
                  ? setEditingStage({ id: c.id, name: c.name, days: String(c.days), version: c.version })
                  : undefined
              }
            >
              <KvRow label={c.name} value={c.label} mono last={idx === cadenceRows.length - 1} />
            </Pressable>
          ))}
        </V101Card>

        <SectionLabel>{`Conversion fuel table · ${fuels.length || fallbackFuels.length} fuels`}</SectionLabel>
        <V101Card>
          {fuels.length > 0
            ? (showAllFuels ? fuels : fuels.slice(0, 7)).map((f, idx, arr) => {
                const code = String(f.code || '').toUpperCase();
                const bench = code ? latestFuels[code] : undefined;
                return (
                  <View
                    key={f.id}
                    style={[styles.rubricRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.title}>{f.name || code}</Text>
                      <Text style={styles.sub}>{`${code || 'Fuel'} · CO₂ ${f.co2Factor ?? '—'} kg/unit`}</Text>
                    </View>
                    <Text style={{ fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.primary }}>
                      {`${Number(f.lpgConversionFactor || 0).toFixed(3)} kg${bench != null ? ` · ₹${bench.toFixed(2)}` : ''}`}
                    </Text>
                  </View>
                );
              })
            : (showAllFuels ? fallbackFuels : fallbackFuels.slice(0, 7)).map((f, idx, arr) => (
                <View
                  key={f.name}
                  style={[styles.rubricRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{f.name}</Text>
                    <Text style={styles.sub}>{f.meta}</Text>
                  </View>
                  <Text style={{ fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.primary }}>
                    {f.values}
                  </Text>
                </View>
              ))}
          <PrimaryButton
            small
            variant="ghost"
            label={showAllFuels ? 'Show top 7' : `Show all ${fuels.length || fallbackFuels.length} fuels`}
            onPress={() => setShowAllFuels(v => !v)}
          />
        </V101Card>
      </ScrollView>

      {/* Admin Add / Edit Price Basis Modal */}
      <Modal visible={showPriceModal} animationType="slide" onRequestClose={() => setShowPriceModal(false)}>
        <View style={styles.screen}>
          <V101Header
            title={editingBasis ? `Edit ${editingBasis.priceMonth}` : 'New price record'}
            showBack
            onBack={() => setShowPriceModal(false)}
          />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Applies from (YYYY-MM-DD)</Text>
                <TextInput style={styles.input} value={effDate} onChangeText={setEffDate} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Applies until (optional)</Text>
                <TextInput style={styles.input} value={effUntil} onChangeText={setEffUntil} placeholder="YYYY-MM-DD" />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>HPCL LPG (₹/kg)</Text>
                <TextInput style={styles.input} value={lpgPrice} onChangeText={setLpgPrice} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Internal net-off (₹/kg)</Text>
                <TextInput style={styles.input} value={netOffPrice} onChangeText={setNetOffPrice} keyboardType="numeric" />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>LDO (₹/L)</Text>
                <TextInput style={styles.input} value={ldoPrice} onChangeText={setLdoPrice} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Furnace oil (₹/L)</Text>
                <TextInput style={styles.input} value={foPrice} onChangeText={setFoPrice} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>HSD (₹/L)</Text>
                <TextInput style={styles.input} value={hsdPrice} onChangeText={setHsdPrice} keyboardType="numeric" />
              </View>
            </View>

            {cylinders.length ? (
              <>
                <Text style={[styles.label, { marginTop: 14 }]}>Retail cylinder price list & margins</Text>
                {cylinders.map(c => (
                  <View key={c.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6 }}>
                    <Text style={[styles.title, { width: 100 }]} numberOfLines={1}>{c.name || `${c.capacityKg} kg`}</Text>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      keyboardType="numeric"
                      placeholder="Price ₹"
                      value={cylInputs[c.id]?.price || ''}
                      onChangeText={v =>
                        setCylInputs(cur => ({ ...cur, [c.id]: { ...(cur[c.id] || { margin: '' }), price: v } }))
                      }
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      keyboardType="numeric"
                      placeholder="Margin ₹"
                      value={cylInputs[c.id]?.margin || ''}
                      onChangeText={v =>
                        setCylInputs(cur => ({ ...cur, [c.id]: { ...(cur[c.id] || { price: '' }), margin: v } }))
                      }
                    />
                  </View>
                ))}
              </>
            ) : null}

            <Text style={styles.label}>Reason</Text>
            <TextInput
              style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
              value={whyText}
              onChangeText={setWhyText}
              placeholder="e.g. Monthly HPCL price revision"
              multiline
            />

            <PrimaryButton
              icon="check"
              label={saving ? 'Saving…' : editingBasis ? 'Save & re-score leads' : 'Add record & re-score'}
              disabled={saving}
              onPress={() => void handleSavePrice()}
              style={{ marginTop: 14 }}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* Score Bands & Retail Margins Modal */}
      <Modal visible={showBandsModal} transparent animationType="fade" onRequestClose={() => setShowBandsModal(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowBandsModal(false)}>
          <Pressable style={styles.dialog} onPress={e => e.stopPropagation()}>
            <Text style={styles.title}>{`Edit ${seg.toUpperCase()} priority parameters`}</Text>
            <Text style={styles.label}>High priority threshold (≥ score)</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={highInput} onChangeText={setHighInput} />
            <Text style={styles.label}>Medium priority threshold (≥ score)</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={medInput} onChangeText={setMedInput} />
            {seg === 'retail' ? (
              <>
                <Text style={styles.label}>Retail 0-point monthly margin (₹)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={retailZeroInput} onChangeText={setRetailZeroInput} />
                <Text style={styles.label}>Retail max-point monthly margin (₹)</Text>
                <TextInput style={styles.input} keyboardType="numeric" value={retailFullInput} onChangeText={setRetailFullInput} />
              </>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <PrimaryButton small variant="outline" label="Cancel" onPress={() => setShowBandsModal(false)} style={{ flex: 1 }} />
              <PrimaryButton small label={saving ? 'Saving…' : 'Save & re-score'} disabled={saving} onPress={() => void handleSaveBands()} style={{ flex: 1 }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Stage Cadence Modal */}
      <Modal visible={!!editingStage} transparent animationType="fade" onRequestClose={() => setEditingStage(null)}>
        {editingStage ? (
          <Pressable style={styles.backdrop} onPress={() => setEditingStage(null)}>
            <Pressable style={styles.dialog} onPress={e => e.stopPropagation()}>
              <Text style={styles.title}>{`Follow-up cadence · ${editingStage.name}`}</Text>
              <Text style={styles.label}>Follow-up days after stage entry</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={editingStage.days}
                onChangeText={v => setEditingStage(s => (s ? { ...s, days: v } : null))}
              />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <PrimaryButton small variant="outline" label="Cancel" onPress={() => setEditingStage(null)} style={{ flex: 1 }} />
                <PrimaryButton small label={saving ? 'Saving…' : 'Save cadence'} disabled={saving} onPress={() => void handleSaveCadence()} style={{ flex: 1 }} />
              </View>
            </Pressable>
          </Pressable>
        ) : null}
      </Modal>
    </View>
  );
}

function PreviewPriorityScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role?.key === 'ADMIN';
  const me = personForRole(user?.role?.key);

  const { prices, addPriceRecord } = useV101Store();
  const [showAllPrices, setShowAllPrices] = useState(false);
  const [showAllFuels, setShowAllFuels] = useState(false);
  const [showPriceModal, setShowPriceModal] = useState(false);

  const sortedPrices = useMemo(
    () => [...prices].sort((a, b) => (a.eff < b.eff ? 1 : a.eff > b.eff ? -1 : 0)),
    [prices],
  );
  const latestPrice = sortedPrices[0];

  const [effDate, setEffDate] = useState(V101_TODAY);
  const [lpgPrice, setLpgPrice] = useState(String(latestPrice?.lpg || 79.48));
  const [ldoPrice, setLdoPrice] = useState(String(latestPrice?.fuels?.LDO || 78.2));
  const [foPrice, setFoPrice] = useState(String(latestPrice?.fuels?.FO || 53.5));
  const [hsdPrice, setHsdPrice] = useState(String(latestPrice?.fuels?.HSD || 92.8));
  const [whyText, setWhyText] = useState('');

  const handleSavePrice = () => {
    const lpg = parseFloat(lpgPrice);
    if (!effDate || !(lpg > 0) || !whyText.trim()) {
      Alert.alert('Missing fields', 'Enter effective date, LPG ₹/kg price, and a reason.');
      return;
    }
    const monthIndex = Math.max(0, Math.min(11, Number(effDate.slice(5, 7)) - 1));
    const mon = `${MO[monthIndex]}-${effDate.slice(0, 4)}`;
    addPriceRecord({
      eff: effDate,
      to: undefined,
      month: mon,
      lpg,
      netoff: latestPrice?.netoff || 2.1,
      transport: latestPrice?.transport || 2.4,
      maint: latestPrice?.maint || 0.9,
      fuels: {
        ...(latestPrice?.fuels || {}),
        LDO: parseFloat(ldoPrice) || 78.2,
        FO: parseFloat(foPrice) || 53.5,
        HSD: parseFloat(hsdPrice) || 92.8,
      },
      why: whyText.trim(),
      by: me.n,
    });
    setShowPriceModal(false);
    setWhyText('');
    Alert.alert('Saved', `Price basis updated to ₹${lpg.toFixed(2)}/kg from ${effDate}.`);
  };

  const rubric = V101_PRIORITY_SEED.rubric;
  const fuels = V101_PRIORITY_SEED.fuels27;
  const cadence = V101_PRIORITY_SEED.cadence;

  return (
    <View style={styles.screen}>
      <V101Header title="Priority parameters" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Priority parameters']} />

        <Text style={styles.sub}>
          {isAdmin
            ? 'You can update monthly fuel price basis here. Lead priorities follow the 100-point rubric.'
            : 'Read-only · set by the admin team. Ask Rajender Reddy to change them.'}
        </Text>

        <SectionLabel>Score bands</SectionLabel>
        <V101Card>
          <KvRow label="High · work daily" value="≥ 70" valueColor={Colors.red} mono />
          <KvRow label="Medium · weekly cadence" value="≥ 45" valueColor={Colors.amber} mono />
          <KvRow label="Low · nurture monthly" value="< 45" valueColor={Colors.blue} mono last />
        </V101Card>

        <SectionLabel>Score rubric · 100 points</SectionLabel>
        <V101Card>
          {rubric.map((r, idx) => (
            <View
              key={r.factor}
              style={[styles.rubricRow, idx === rubric.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{r.factor}</Text>
                <Text style={styles.sub}>{r.rule}</Text>
              </View>
              <TagPill label={`${r.max} pts`} tone="grn" />
            </View>
          ))}
        </V101Card>

        <SectionLabel>{`Price basis history · ${sortedPrices.length} records`}</SectionLabel>
        <V101Card style={{ paddingVertical: 4 }}>
          {(showAllPrices ? sortedPrices : sortedPrices.slice(0, 4)).map((p, idx) => (
            <View
              key={p.id}
              style={[styles.rubricRow, idx === Math.min(showAllPrices ? sortedPrices.length : 4, sortedPrices.length) - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.title}>{`₹${p.lpg.toFixed(2)}/kg`}</Text>
                  {idx === 0 ? <TagPill label="in force" tone="grn" /> : null}
                </View>
                <Text style={styles.sub}>
                  {`${formatDMY(p.eff)} → ${p.to ? formatDMY(p.to) : 'until changed'} · LDO ₹${(p.fuels.LDO || 0).toFixed(2)} · FO ₹${(p.fuels.FO || 0).toFixed(2)}`}
                </Text>
                <Text style={styles.sub}>{`${p.why} · ${p.by}`}</Text>
              </View>
            </View>
          ))}
          {sortedPrices.length > 4 ? (
            <PrimaryButton
              small
              variant="ghost"
              label={showAllPrices ? 'Show fewer' : `Show all ${sortedPrices.length}`}
              onPress={() => setShowAllPrices(v => !v)}
            />
          ) : null}
        </V101Card>

        {isAdmin ? (
          <PrimaryButton
            small
            icon="plus"
            variant="outline"
            label="New price basis record"
            onPress={() => setShowPriceModal(true)}
            style={{ marginBottom: 12 }}
          />
        ) : null}

        <SectionLabel>Follow-up cadence</SectionLabel>
        <V101Card>
          {cadence.map((c, idx) => (
            <KvRow key={c[0]} label={c[0]} value={c[1]} mono last={idx === cadence.length - 1} />
          ))}
        </V101Card>

        <SectionLabel>{`Conversion fuel table · ${fuels.length} fuels`}</SectionLabel>
        <V101Card>
          {(showAllFuels ? fuels : fuels.slice(0, 7)).map((f, idx, arr) => (
            <View
              key={f.name}
              style={[styles.rubricRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{f.name}</Text>
                <Text style={styles.sub}>{f.meta}</Text>
              </View>
              <Text style={{ fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.primary }}>
                {f.values}
              </Text>
            </View>
          ))}
          <PrimaryButton
            small
            variant="ghost"
            label={showAllFuels ? 'Show top 7' : `Show all ${fuels.length} fuels`}
            onPress={() => setShowAllFuels(v => !v)}
          />
        </V101Card>
      </ScrollView>

      <Modal visible={showPriceModal} animationType="slide" onRequestClose={() => setShowPriceModal(false)}>
        <View style={styles.screen}>
          <V101Header title="New price record" showBack onBack={() => setShowPriceModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Applies from (YYYY-MM-DD)</Text>
            <TextInput style={styles.input} value={effDate} onChangeText={setEffDate} />

            <Text style={styles.label}>HPCL LPG (₹/kg)</Text>
            <TextInput style={styles.input} value={lpgPrice} onChangeText={setLpgPrice} keyboardType="numeric" />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>LDO (₹/L)</Text>
                <TextInput style={styles.input} value={ldoPrice} onChangeText={setLdoPrice} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Furnace oil (₹/L)</Text>
                <TextInput style={styles.input} value={foPrice} onChangeText={setFoPrice} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>HSD (₹/L)</Text>
                <TextInput style={styles.input} value={hsdPrice} onChangeText={setHsdPrice} keyboardType="numeric" />
              </View>
            </View>

            <Text style={styles.label}>Reason</Text>
            <TextInput
              style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
              value={whyText}
              onChangeText={setWhyText}
              placeholder="e.g. Monthly HPCL price revision"
              multiline
            />

            <PrimaryButton icon="check" label="Add record" onPress={handleSavePrice} style={{ marginTop: 14 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  rubricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  label: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.textMuted, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.text,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,24,20,0.45)', justifyContent: 'center', padding: 18 },
  dialog: { backgroundColor: '#FFF', borderRadius: Radius.lg, padding: 16 },
});
