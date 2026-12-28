import { hasModuleAccess, type ModulePermission } from '../auth/roles';
import { request } from '../lib/api';
import {
  listAllMasterRecords,
  type MasterRecord,
} from './masters';
import {
  getEffectivePriceBasis,
  listFollowUpRules,
  listPriceBases,
  type ServerPriceBasis,
} from './priceBases';

const CACHE_DB_NAME = 'grid-masters-sync.db';
const SNAPSHOT_KEY = 'masters_snapshot_v1';
const LEAD_OPTIONS_KEY = 'lead_options_snapshot_v1';
const ACK_HASH_KEY = 'masters_acknowledged_hash_v1';

export type MastersSnapshot = {
  version: 1;
  syncedAt: string;
  revisionHash: string;
  primaryPlantsCount: number;
  morePlantsCount: number;
  activeMorePlantsCount: number;
  equipmentCount: number;
  fuelCount: number;
  fuelEstimateCount: number;
  mappingCount: number;
  vendorCategoriesCount: number;
  stagesCount: number;
  paymentTermsCount: number;
  unitsCount: number;
  itemCategoriesCount: number;
  leadsTotal: number;
  vendorsTotal: number;
  itemsTotal: number;
  plantTypes: MasterRecord[];
  equipmentTypes: MasterRecord[];
  plantEquipmentMappings: MasterRecord[];
  fuels: MasterRecord[];
  fuelGroups: MasterRecord[];
  units: MasterRecord[];
  vendorCategories: MasterRecord[];
  leadStages: MasterRecord[];
  paymentTerms: MasterRecord[];
  followUpRules: Array<{ stageId: string; intervalDays: number | string }>;
  itemCategories: MasterRecord[];
  states: MasterRecord[];
  effectivePriceBasis: ServerPriceBasis | null;
};

export type PendingCustomMasterItem = {
  kind: 'plant' | 'equipment';
  name: string;
  leadCount: number;
  sampleLeadCode?: string;
  sampleCompanyName?: string;
  suggestedPlantTypeId?: string;
  suggestedPlantName?: string;
};

export type MastersSyncResult = {
  snapshot: MastersSnapshot;
  changed: boolean;
  changeSummary: string | null;
  fromCache?: boolean;
};

const memKv = new Map<string, string>();
let sqliteDbPromise: Promise<{
  execAsync(sql: string): Promise<void>;
  getFirstAsync<T>(sql: string, ...params: any[]): Promise<T | null>;
  runAsync(sql: string, ...params: any[]): Promise<unknown>;
} | null> | null = null;

async function getCacheDb() {
  if (!sqliteDbPromise) {
    sqliteDbPromise = (async () => {
      try {
        const SQLite = await import('expo-sqlite');
        if (typeof SQLite?.openDatabaseAsync !== 'function') return null;
        const db = await SQLite.openDatabaseAsync(CACHE_DB_NAME);
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS masters_kv (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL,
            updatedAt TEXT NOT NULL
          );
        `);
        return db;
      } catch {
        return null;
      }
    })();
  }
  return sqliteDbPromise;
}

async function kvGet(key: string): Promise<string | null> {
  const db = await getCacheDb();
  if (db) {
    try {
      const row = await db.getFirstAsync<{ value: string }>(
        'SELECT value FROM masters_kv WHERE key = ?',
        key,
      );
      if (row?.value != null) {
        memKv.set(key, row.value);
        return row.value;
      }
    } catch {
      // Fall through to browser/memory storage
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const val = localStorage.getItem(`grid_${key}`);
      if (val != null) return val;
    }
  } catch {
    // Ignore storage restriction
  }
  return memKv.get(key) ?? null;
}

async function kvSet(key: string, value: string): Promise<void> {
  memKv.set(key, value);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`grid_${key}`, value);
    }
  } catch {
    // Ignore storage restriction
  }
  const db = await getCacheDb();
  if (db) {
    try {
      await db.runAsync(
        `INSERT INTO masters_kv(key, value, updatedAt) VALUES(?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
        key,
        value,
        new Date().toISOString(),
      );
    } catch {
      // Non-fatal cache write failure
    }
  }
}

export async function readCachedMastersSnapshot(): Promise<MastersSnapshot | null> {
  const raw = await kvGet(SNAPSHOT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MastersSnapshot;
  } catch {
    return null;
  }
}

export async function writeCachedMastersSnapshot(snapshot: MastersSnapshot): Promise<void> {
  await kvSet(SNAPSHOT_KEY, JSON.stringify(snapshot));
}

export async function readCachedLeadOptions<T = Record<string, unknown>>(): Promise<T | null> {
  const raw = await kvGet(LEAD_OPTIONS_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function writeCachedLeadOptions(options: unknown): Promise<void> {
  if (!options) return;
  await kvSet(LEAD_OPTIONS_KEY, JSON.stringify(options));
}

export async function getAcknowledgedRevisionHash(): Promise<string | null> {
  return kvGet(ACK_HASH_KEY);
}

export async function acknowledgeRevisionHash(hash: string): Promise<void> {
  if (!hash) return;
  await kvSet(ACK_HASH_KEY, hash);
}

function stableHashString(input: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

export function isOtherPlantRecord(plant: MasterRecord): boolean {
  const code = String(plant.code || '').trim().toLowerCase();
  const name = String(plant.name || '').trim().toLowerCase();
  return code === 'other' || name === 'other' || plant.otherAllowed === true;
}

export function classifyPlantTypes(plants: MasterRecord[]): {
  primaryActive: MasterRecord[];
  otherPlant: MasterRecord | null;
  morePlants: MasterRecord[];
  enabledMorePlants: MasterRecord[];
} {
  const sorted = [...plants].sort(
    (a, b) => Number(a.sortOrder ?? 9999) - Number(b.sortOrder ?? 9999),
  );
  const otherPlant = sorted.find(p => isOtherPlantRecord(p)) || null;
  const nonOther = sorted.filter(p => !isOtherPlantRecord(p));
  // Seeded primary plant types occupy sortOrder 0..21 (22 items); extended ("More plant types") are sortOrder >= 23 or inactive.
  const primaryActive = nonOther.filter(
    p => p.active !== false && Number(p.sortOrder ?? 0) < 23,
  );
  const morePlants = nonOther.filter(
    p => Number(p.sortOrder ?? 0) >= 23 || p.active === false,
  );
  const enabledMorePlants = morePlants.filter(p => p.active !== false);
  return { primaryActive, otherPlant, morePlants, enabledMorePlants };
}

export function computeMastersRevisionHash(parts: {
  plantTypes: MasterRecord[];
  equipmentTypes: MasterRecord[];
  plantEquipmentMappings: MasterRecord[];
  fuels: MasterRecord[];
  leadStages: MasterRecord[];
  vendorCategories: MasterRecord[];
  paymentTerms: MasterRecord[];
  units: MasterRecord[];
  followUpRules: Array<{ stageId: string; intervalDays: number | string }>;
  effectivePriceBasis: ServerPriceBasis | null;
}): string {
  const compact = [
    parts.plantTypes.map(r => `${r.id}:${r.active !== false ? 1 : 0}:${r.version ?? 1}:${r.sortOrder ?? 0}:${r.name || ''}`).join(','),
    parts.equipmentTypes.map(r => `${r.id}:${r.active !== false ? 1 : 0}:${r.version ?? 1}:${r.sortOrder ?? 0}:${r.name || ''}`).join(','),
    parts.plantEquipmentMappings.map(r => `${r.id}:${r.plantTypeId || ''}:${r.equipmentTypeId || ''}:${r.active !== false ? 1 : 0}`).join(','),
    parts.fuels.map(r => `${r.id}:${r.active !== false ? 1 : 0}:${r.version ?? 1}:${r.lpgConversionFactor ?? ''}:${r.netCalorificValue ?? ''}`).join(','),
    parts.leadStages.map(r => `${r.id}:${r.active !== false ? 1 : 0}:${r.followUpDays ?? ''}`).join(','),
    parts.vendorCategories.map(r => `${r.id}:${r.active !== false ? 1 : 0}`).join(','),
    parts.paymentTerms.map(r => `${r.id}:${r.active !== false ? 1 : 0}`).join(','),
    parts.units.map(r => `${r.id}:${r.code || ''}`).join(','),
    parts.followUpRules.map(r => `${r.stageId}:${r.intervalDays}`).join(','),
    parts.effectivePriceBasis ? `${parts.effectivePriceBasis.id}:${parts.effectivePriceBasis.version}` : 'none',
  ].join('|');
  return stableHashString(compact);
}

export function describeSnapshotDelta(
  prev: MastersSnapshot | null,
  next: MastersSnapshot,
): string | null {
  if (!prev || prev.revisionHash === next.revisionHash) return null;
  const changes: string[] = [];
  const dEquip = next.mappingCount - prev.mappingCount;
  if (dEquip !== 0) changes.push(`${dEquip > 0 ? `+${dEquip}` : dEquip} plant→equipment mapping`);
  const dPlants = (next.primaryPlantsCount + next.activeMorePlantsCount) - (prev.primaryPlantsCount + prev.activeMorePlantsCount);
  if (dPlants !== 0) changes.push(`${dPlants > 0 ? `+${dPlants}` : dPlants} active plant type`);
  const dEquipMaster = next.equipmentCount - prev.equipmentCount;
  if (dEquipMaster !== 0) changes.push(`${dEquipMaster > 0 ? `+${dEquipMaster}` : dEquipMaster} equipment master`);
  const dFuels = next.fuelCount - prev.fuelCount;
  if (dFuels !== 0) changes.push(`${dFuels > 0 ? `+${dFuels}` : dFuels} fuel`);
  if (prev.effectivePriceBasis?.id !== next.effectivePriceBasis?.id || prev.effectivePriceBasis?.version !== next.effectivePriceBasis?.version) {
    changes.push('updated price basis');
  }
  if (!changes.length) changes.push('master picklists updated on server');
  return `${changes.join(' · ')} — tap to refresh pickers.`;
}

export function extractPendingOtherEntries(
  leads: Array<{
    code?: string | null;
    companyName?: string;
    plantTypeId?: string | null;
    otherPlantType?: string | null;
    equipment?: Array<{ equipmentTypeId?: string | null; otherName?: string | null }>;
    thermalEquipment?: Array<{ equipmentTypeId?: string | null; otherName?: string | null }>;
  }>,
  plantTypes: MasterRecord[],
  equipmentTypes: MasterRecord[],
): PendingCustomMasterItem[] {
  const existingPlants = new Set(
    plantTypes.map(p => String(p.name || '').trim().toLowerCase()).filter(Boolean),
  );
  const existingEquips = new Set(
    equipmentTypes.map(e => String(e.name || '').trim().toLowerCase()).filter(Boolean),
  );
  const plantNameById = new Map(plantTypes.map(p => [p.id, String(p.name || p.code || '')]));
  const items = new Map<string, PendingCustomMasterItem>();

  const pushEntry = (
    kind: 'plant' | 'equipment',
    rawName: string | null | undefined,
    lead: (typeof leads)[number],
  ) => {
    const clean = String(rawName || '').trim();
    if (!clean) return;
    const norm = clean.toLowerCase();
    if (norm === 'other' || norm === 'others') return;
    if (kind === 'plant' && existingPlants.has(norm)) return;
    if (kind === 'equipment' && existingEquips.has(norm)) return;
    const key = `${kind}:${norm}`;
    const existing = items.get(key);
    if (existing) {
      existing.leadCount += 1;
      if (!existing.suggestedPlantTypeId && lead.plantTypeId) {
        existing.suggestedPlantTypeId = lead.plantTypeId;
        existing.suggestedPlantName = plantNameById.get(lead.plantTypeId);
      }
      return;
    }
    items.set(key, {
      kind,
      name: clean,
      leadCount: 1,
      sampleLeadCode: lead.code || undefined,
      sampleCompanyName: lead.companyName || undefined,
      suggestedPlantTypeId: lead.plantTypeId || undefined,
      suggestedPlantName: lead.plantTypeId ? plantNameById.get(lead.plantTypeId) : undefined,
    });
  };

  for (const lead of leads) {
    pushEntry('plant', lead.otherPlantType, lead);
    for (const eq of lead.equipment || []) {
      pushEntry('equipment', eq.otherName, lead);
    }
    for (const te of lead.thermalEquipment || []) {
      pushEntry('equipment', te.otherName, lead);
    }
  }

  return [...items.values()].sort((a, b) => b.leadCount - a.leadCount || a.name.localeCompare(b.name));
}

export function formatRelativeSyncAge(iso?: string | null, nowMs = Date.now()): string {
  if (!iso) return 'Not synced yet';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return 'Recently synced';
  const diffMin = Math.max(0, Math.round((nowMs - parsed) / 60000));
  if (diffMin < 1) return 'Synced just now';
  if (diffMin < 60) return `Synced ${diffMin} min ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `Synced ${diffHr} h ago`;
  const diffDays = Math.round(diffHr / 24);
  return `Synced ${diffDays} d ago`;
}

async function fetchCollectionCount(path: string, signal?: AbortSignal): Promise<number | null> {
  try {
    const res = await request<{ meta?: { total?: number }; data?: unknown[] }>(
      `${path}?page=1&pageSize=1`,
      { signal },
    );
    if (typeof res?.meta?.total === 'number') return res.meta.total;
    return Array.isArray(res?.data) ? res.data.length : null;
  } catch {
    return null;
  }
}

export async function syncMastersSnapshot(params: {
  signal?: AbortSignal;
  permissions?: ModulePermission[];
  roleKey?: string;
} = {}): Promise<MastersSyncResult> {
  const { signal, permissions = [], roleKey = 'MEMBER' } = params;
  const previous = await readCachedMastersSnapshot();
  const ackHash = await getAcknowledgedRevisionHash();
  const canReadMasters = hasModuleAccess(permissions, roleKey, 'masters');
  const canReadLeads = hasModuleAccess(permissions, roleKey, 'leads');
  const canReadVendors = hasModuleAccess(permissions, roleKey, 'vendors');
  const canReadItems = hasModuleAccess(permissions, roleKey, 'items');
  const canReadRules = hasModuleAccess(permissions, roleKey, 'priority-rules');

  let networkSucceeded = 0;
  let firstError: unknown = null;
  const track = async <T>(promise: Promise<T>): Promise<T | null> => {
    try {
      const value = await promise;
      networkSucceeded += 1;
      return value;
    } catch (err) {
      if (!firstError) firstError = err;
      return null;
    }
  };

  try {
    const [
      formOptionsRes,
      plantTypes,
      equipmentTypes,
      plantEquipmentMappings,
      fuels,
      fuelGroups,
      units,
      vendorCategories,
      leadStages,
      paymentTerms,
      itemCategories,
      states,
      followUpRules,
      effectivePriceBasis,
      leadsCount,
      vendorsCount,
      itemsCount,
    ] = await Promise.all([
      track(request<{ data: Record<string, MasterRecord[]> }>('/leads/form-options', { signal })),
      canReadMasters ? track(listAllMasterRecords('plant-types', signal)) : Promise.resolve(null),
      canReadMasters ? track(listAllMasterRecords('equipment-types', signal)) : Promise.resolve(null),
      canReadMasters ? track(listAllMasterRecords('plant-equipment-mappings', signal)) : Promise.resolve(null),
      canReadMasters ? track(listAllMasterRecords('fuels', signal)) : Promise.resolve(null),
      canReadMasters ? track(listAllMasterRecords('fuel-groups', signal)) : Promise.resolve(null),
      canReadMasters ? track(listAllMasterRecords('units', signal)) : Promise.resolve(null),
      canReadMasters ? track(listAllMasterRecords('vendor-categories', signal)) : Promise.resolve([] as MasterRecord[]),
      canReadMasters ? track(listAllMasterRecords('lead-stages', signal)) : Promise.resolve(null),
      canReadMasters ? track(listAllMasterRecords('payment-terms', signal)) : Promise.resolve([] as MasterRecord[]),
      canReadMasters ? track(listAllMasterRecords('item-categories', signal)) : Promise.resolve([] as MasterRecord[]),
      canReadMasters ? track(listAllMasterRecords('states', signal)) : Promise.resolve([] as MasterRecord[]),
      canReadRules ? track(listFollowUpRules(signal)) : Promise.resolve([]),
      track(
        getEffectivePriceBasis(new Date().toISOString().slice(0, 10), signal).catch(async () => {
          const list = await listPriceBases({ pageSize: 5 }, signal);
          return list[0] ?? null;
        }),
      ),
      canReadLeads ? fetchCollectionCount('/leads', signal) : Promise.resolve(null),
      canReadVendors ? fetchCollectionCount('/vendors', signal) : Promise.resolve(null),
      canReadItems ? fetchCollectionCount('/items', signal) : Promise.resolve(null),
    ]);

    if (networkSucceeded === 0 && leadsCount === null && vendorsCount === null && itemsCount === null) {
      if (previous) {
        return { snapshot: previous, changed: false, changeSummary: null, fromCache: true };
      }
      throw firstError instanceof Error ? firstError : new Error('Unable to sync masters from server.');
    }

    const formOpts = formOptionsRes?.data || null;
    if (formOpts) {
      await writeCachedLeadOptions(formOpts);
    }

    const finalPlantTypes = plantTypes ?? formOpts?.['plant-types'] ?? previous?.plantTypes ?? [];
    const finalEquipmentTypes = equipmentTypes ?? formOpts?.['equipment-types'] ?? previous?.equipmentTypes ?? [];
    const finalMappings = plantEquipmentMappings ?? formOpts?.['plant-equipment-mappings'] ?? previous?.plantEquipmentMappings ?? [];
    const finalFuels = fuels ?? formOpts?.fuels ?? previous?.fuels ?? [];
    const finalUnits = units ?? formOpts?.units ?? previous?.units ?? [];
    const finalStages = leadStages ?? formOpts?.['lead-stages'] ?? previous?.leadStages ?? [];
    const finalFuelGroups = fuelGroups ?? previous?.fuelGroups ?? [];
    const finalVendorCats = vendorCategories ?? previous?.vendorCategories ?? [];
    const finalPaymentTerms = paymentTerms ?? previous?.paymentTerms ?? [];
    const finalItemCats = itemCategories ?? previous?.itemCategories ?? [];
    const finalStates = states ?? previous?.states ?? [];
    const finalFollowUpRules = followUpRules ?? previous?.followUpRules ?? [];

    const activeEquips = finalEquipmentTypes.filter(e => e.active !== false);
    const activeFuels = finalFuels.filter(f => f.active !== false);
    const activeMappings = finalMappings.filter(m => m.active !== false);
    const activeVendorCats = finalVendorCats.filter(c => c.active !== false);
    const activeStages = finalStages.filter(s => s.active !== false);
    const activePaymentTerms = finalPaymentTerms.filter(p => p.active !== false);
    const activeItemCats = finalItemCats.filter(c => c.active !== false);
    const plantGroups = classifyPlantTypes(finalPlantTypes);

    const revisionHash = computeMastersRevisionHash({
      plantTypes: finalPlantTypes,
      equipmentTypes: finalEquipmentTypes,
      plantEquipmentMappings: finalMappings,
      fuels: finalFuels,
      leadStages: finalStages,
      vendorCategories: finalVendorCats,
      paymentTerms: finalPaymentTerms,
      units: finalUnits,
      followUpRules: finalFollowUpRules,
      effectivePriceBasis,
    });

    const snapshot: MastersSnapshot = {
      version: 1,
      syncedAt: new Date().toISOString(),
      revisionHash,
      primaryPlantsCount: plantGroups.primaryActive.length,
      morePlantsCount: plantGroups.morePlants.length,
      activeMorePlantsCount: plantGroups.enabledMorePlants.length,
      equipmentCount: activeEquips.length,
      fuelCount: activeFuels.length,
      fuelEstimateCount: activeFuels.filter(
        f => f.netCalorificValue != null || f.lpgConversionFactor != null,
      ).length,
      mappingCount: activeMappings.length,
      vendorCategoriesCount: activeVendorCats.length,
      stagesCount: activeStages.length,
      paymentTermsCount: activePaymentTerms.length,
      unitsCount: finalUnits.filter(u => u.active !== false).length,
      itemCategoriesCount: activeItemCats.length,
      leadsTotal: leadsCount ?? previous?.leadsTotal ?? 0,
      vendorsTotal: vendorsCount ?? previous?.vendorsTotal ?? 0,
      itemsTotal: itemsCount ?? previous?.itemsTotal ?? 0,
      plantTypes: finalPlantTypes,
      equipmentTypes: finalEquipmentTypes,
      plantEquipmentMappings: finalMappings,
      fuels: finalFuels,
      fuelGroups: finalFuelGroups,
      units: finalUnits,
      vendorCategories: finalVendorCats,
      leadStages: finalStages,
      paymentTerms: finalPaymentTerms,
      followUpRules: finalFollowUpRules,
      itemCategories: finalItemCats,
      states: finalStates,
      effectivePriceBasis: effectivePriceBasis ?? previous?.effectivePriceBasis ?? null,
    };

    const baselineHash = ackHash ?? previous?.revisionHash ?? null;
    if (!baselineHash) {
      await acknowledgeRevisionHash(revisionHash);
    }
    const changed = Boolean(baselineHash && baselineHash !== revisionHash);
    const changeSummary = changed
      ? (describeSnapshotDelta(previous, snapshot) || 'Master picklists updated on server — tap to refresh pickers.')
      : null;
    await writeCachedMastersSnapshot(snapshot);
    return { snapshot, changed, changeSummary, fromCache: false };
  } catch (err) {
    if (previous) {
      return { snapshot: previous, changed: false, changeSummary: null, fromCache: true };
    }
    throw err;
  }
}
