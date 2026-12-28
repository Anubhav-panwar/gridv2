import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../auth/store';
import { canEditMasters, hasModuleAccess } from '../../auth/roles';
import { Colors, FontFamily, Radius } from '../theme';
import { inr } from '../../lib/format';
import { ApiError } from '../../lib/api';
import { exportTables } from '../../lib/exportTables';
import { validateItemRequestInput } from '../../utils/validation';
import { V101Header } from './V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  KvRow,
  PrimaryButton,
  SearchBar,
  SegmentedTabs,
  TagPill,
  V101Card,
} from './V101UI';
import { PickerSheet } from './V101Sheets';
import { listVendors, listItemQuotes } from '../../services/procurement';
import {
  approveItemRequest,
  createItemRequest,
  getInventoryLookups,
  getItem,
  getItemRequestsForItem,
  getItemStock,
  listItemRequests,
  listItems,
  rejectItemRequest,
  type ServerItem,
  type ServerItemRequest,
  type ServerItemStock,
} from '../../services/inventory';

function errorMessage(err: unknown, fallback = 'Please try again.'): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

// ─── 1. Items Master Index Screen ─────────────────────────────────────────────

export function ServerItemsMasterScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const canItems = hasModuleAccess(permissions, roleKey, 'items');
  const canItemReqs = hasModuleAccess(permissions, roleKey, 'item-requests');

  const [query, setQuery] = useState('');
  const [catId, setCatId] = useState('ALL');
  const [subId, setSubId] = useState('ALL');
  const [serialOnly, setSerialOnly] = useState(false);
  const [sheet, setSheet] = useState<'cat' | 'sub' | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const lookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const itemsQ = useQuery({
    queryKey: ['inventory', 'items-page', catId],
    queryFn: ({ signal }) =>
      listItems({ page: 1, pageSize: 200, categoryId: catId === 'ALL' ? undefined : catId }, signal),
    enabled: Boolean(user && canItems),
  });

  const reqsQ = useQuery({
    queryKey: ['inventory', 'item-requests', 'pending'],
    queryFn: ({ signal }) => listItemRequests({ status: 'pending', pageSize: 100 }, signal),
    enabled: Boolean(user && canItemReqs),
  });

  const lookups = lookupsQ.data;
  const items = itemsQ.data?.data || lookups?.items || [];
  const pendingCount = reqsQ.data?.data?.length ?? 0;

  const catById = useMemo(
    () => new Map((lookups?.categories || []).map(c => [c.id, c.name])),
    [lookups?.categories],
  );
  const subById = useMemo(
    () => new Map((lookups?.subcategories || []).map(s => [s.id, s.name])),
    [lookups?.subcategories],
  );
  const unitById = useMemo(
    () => new Map((lookups?.units || []).map(u => [u.id, u.code || u.name])),
    [lookups?.units],
  );

  const subOptions = useMemo(() => {
    const subs = lookups?.subcategories || [];
    const matching =
      catId === 'ALL' ? subs : subs.filter(s => String(s.categoryId || '') === catId);
    return [
      { value: 'ALL', label: 'All sub-categories' },
      ...matching.map(s => ({ value: s.id, label: s.name || s.code || s.id })),
    ];
  }, [lookups?.subcategories, catId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(it => {
      if (catId !== 'ALL' && it.categoryId !== catId) return false;
      if (subId !== 'ALL' && it.subcategoryId !== subId) return false;
      if (serialOnly && !it.serialTracked) return false;
      if (q) {
        const hay = `${it.name} ${it.sku || ''} ${it.hsnCode || ''} ${it.code || ''} ${catById.get(it.categoryId) || ''} ${subById.get(it.subcategoryId) || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, catId, subId, serialOnly, query, catById, subById]);

  if (!canItems) {
    return (
      <View style={styles.root}>
        <V101Header title="Items" showBack />
        <View style={styles.emptyWrap}>
          <Feather name="shield" size={28} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No items access</Text>
          <Text style={styles.emptySub}>Your current role permissions do not include the Items catalogue.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <V101Header title="Items" showBack showSearch showAvatar={false} />

      <View style={styles.top}>
        <BreadcrumbBar parts={['Vendors', 'Items']} />
        <Text style={styles.eyebrow}>SYNCED FROM ZOHO BOOKS</Text>

        {(() => {
          const total = itemsQ.data?.meta?.total ?? items.length;
          const catCount = lookups?.categories.length ?? 0;
          const serialCnt = items.filter(it => it.serialTracked).length;
          return (
            <View style={styles.kpiGrid2}>
              <View style={styles.kpiCell2}>
                <Text style={styles.kpiVal2}>{total}</Text>
                <Text style={styles.kpiLbl2}>ITEMS</Text>
                <Text style={styles.kpiSub2} numberOfLines={1}>{items.length} loaded in view</Text>
              </View>
              <View style={styles.kpiCell2}>
                <Text style={styles.kpiVal2}>{catCount}</Text>
                <Text style={styles.kpiLbl2}>CATEGORIES</Text>
                <Text style={styles.kpiSub2} numberOfLines={1}>Admin can re-assign</Text>
              </View>
              <View style={styles.kpiCell2}>
                <Text style={[styles.kpiVal2, { color: Colors.primary }]}>{serialCnt}</Text>
                <Text style={styles.kpiLbl2}>SERIAL TRACKED</Text>
                <Text style={styles.kpiSub2} numberOfLines={1}>unit serials on dispatch</Text>
              </View>
              <View style={styles.kpiCell2}>
                <Text style={[styles.kpiVal2, pendingCount > 0 && { color: Colors.red }]}>{pendingCount}</Text>
                <Text style={styles.kpiLbl2}>NEW ITEM REQUESTS</Text>
                <Text style={styles.kpiSub2} numberOfLines={1}>awaiting Admin approval</Text>
              </View>
            </View>
          );
        })()}

        <SearchBar value={query} onChangeText={setQuery} placeholder="Search items by name, SKU, HSN…" />

        <View style={styles.ddRow}>
          <Pressable style={styles.ddCol} onPress={() => setSheet('cat')}>
            <Text style={styles.ddLbl}>CATEGORY</Text>
            <View style={[styles.ddBox, catId !== 'ALL' && styles.ddBoxOn]}>
              <Text style={styles.ddVal} numberOfLines={1}>{catId === 'ALL' ? 'All categories' : catById.get(catId) || catId}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </View>
          </Pressable>
          <Pressable style={styles.ddCol} onPress={() => setSheet('sub')}>
            <Text style={styles.ddLbl}>SUB-CATEGORY</Text>
            <View style={[styles.ddBox, subId !== 'ALL' && styles.ddBoxOn]}>
              <Text style={styles.ddVal} numberOfLines={1}>{subId === 'ALL' ? 'All sub-categories' : subById.get(subId) || subId}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </View>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <FilterChip
            label="Serial tracked"
            active={serialOnly}
            onPress={() => setSerialOnly(v => !v)}
          />
          <FilterChip
            label={`New item requests${pendingCount ? ` (${pendingCount})` : ''}`}
            active={pendingCount > 0}
            onPress={() => router.push('/(app)/items/new-request')}
          />
          {catId !== 'ALL' || subId !== 'ALL' || serialOnly || query.trim() ? (
            <FilterChip
              label="Clear filters"
              onPress={() => {
                setCatId('ALL');
                setSubId('ALL');
                setSerialOnly(false);
                setQuery('');
              }}
            />
          ) : null}
          <FilterChip
            label="Download Excel"
            icon="download"
            onPress={() =>
              exportTables(
                [
                  {
                    title: 'Items Catalogue',
                    columns: ['Name', 'SKU', 'HSN', 'Category', 'Sub-category', 'Unit', 'Purchase cost', 'Selling price'],
                    rows: filtered.map(it => [
                      it.name,
                      it.sku || it.code || '',
                      it.hsnCode || '',
                      catById.get(it.categoryId) || '',
                      subById.get(it.subcategoryId) || '',
                      unitById.get(it.unitId) || '',
                      Number(it.purchaseCost || 0),
                      it.sellingPrice != null ? Number(it.sellingPrice) : '',
                    ]),
                  },
                ],
                'xlsx',
              )
            }
          />
        </ScrollView>
        <Text style={styles.count}>
          Showing {filtered.length} of {itemsQ.data?.meta?.total ?? items.length} items · Zoho rates stay as reference; PO prices come from vendor quotes.
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await queryClient.invalidateQueries({ queryKey: ['inventory'] });
              setRefreshing(false);
            }}
            tintColor={Colors.primary}
          />
        }
      >
        {itemsQ.isLoading && items.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : (
          filtered.slice(0, 120).map(it => (
            <Pressable
              key={it.id}
              style={({ pressed }) => [styles.card, pressed && { borderColor: Colors.primary }]}
              onPress={() => router.push({ pathname: '/(app)/items/[id]', params: { id: it.id } } as never)}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={styles.title} numberOfLines={2}>{it.name}</Text>
                <Text style={styles.rate}>₹{inr(Number(it.purchaseCost || 0), 2)}</Text>
              </View>
              <Text style={styles.sub}>
                {catById.get(it.categoryId) || it.categoryId} › {subById.get(it.subcategoryId) || it.subcategoryId}
              </Text>
              <View style={styles.foot}>
                <Text style={styles.mono}>
                  {[it.sku || it.code, it.hsnCode ? `HSN ${it.hsnCode}` : ''].filter(Boolean).join(' · ') || it.id}
                </Text>
                <TagPill label={`Per ${unitById.get(it.unitId) || 'unit'}`} tone="gry" />
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>

      <FloatingFab onPress={() => router.push('/(app)/items/new-request')} />

      <PickerSheet
        visible={sheet === 'cat'}
        title="Category"
        options={[
          { value: 'ALL', label: 'All categories' },
          ...(lookups?.categories || []).map(c => ({ value: c.id, label: c.name || c.code || c.id })),
        ]}
        selected={catId}
        onSelect={v => {
          setCatId(v);
          setSubId('ALL');
        }}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'sub'}
        title="Sub-category"
        options={subOptions}
        selected={subId}
        onSelect={setSubId}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

// ─── 2. Item Detail Screen ────────────────────────────────────────────────────

export function ServerItemDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const canVendors = hasModuleAccess(permissions, roleKey, 'vendors');

  const lookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const itemQ = useQuery({
    queryKey: ['inventory', 'item', id],
    queryFn: ({ signal }) => getItem(id!, signal),
    enabled: Boolean(id),
  });
  const stockQ = useQuery({
    queryKey: ['inventory', 'item-stock', id],
    queryFn: ({ signal }) => getItemStock(id!, undefined, signal),
    enabled: Boolean(id),
  });
  const quotesQ = useQuery({
    queryKey: ['inventory', 'item-quotes', id],
    queryFn: ({ signal }) => listItemQuotes(id!, {}, signal),
    enabled: Boolean(id && canVendors),
  });
  const vendorsQ = useQuery({
    queryKey: ['procurement', 'vendors'],
    queryFn: ({ signal }) => listVendors({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(id && canVendors),
  });
  const reqsQ = useQuery({
    queryKey: ['inventory', 'item-reqs-link', id],
    queryFn: ({ signal }) => getItemRequestsForItem(id!, undefined, signal),
    enabled: Boolean(id),
  });

  const rawItemData = itemQ.data as { data?: ServerItem } | ServerItem | undefined;
  const item =
    rawItemData && typeof rawItemData === 'object' && 'data' in rawItemData && rawItemData.data
      ? rawItemData.data
      : rawItemData && typeof rawItemData === 'object' && 'id' in rawItemData
        ? (rawItemData as ServerItem)
        : undefined;
  const lookups = lookupsQ.data;
  const rawStockData = stockQ.data as { data?: ServerItemStock } | ServerItemStock | undefined;
  const stock =
    rawStockData && typeof rawStockData === 'object' && 'data' in rawStockData && rawStockData.data
      ? rawStockData.data
      : rawStockData && typeof rawStockData === 'object' && 'onHand' in rawStockData
        ? (rawStockData as ServerItemStock)
        : undefined;
  const quotes = [...(quotesQ.data?.data || [])].sort((a, b) => Number(a.unitPrice) - Number(b.unitPrice));
  const vendorById = useMemo(
    () => new Map((vendorsQ.data?.data || []).map(v => [v.id, v])),
    [vendorsQ.data?.data],
  );
  const linkedReqs = reqsQ.data?.data || [];

  if (!id) {
    return (
      <View style={styles.root}>
        <V101Header title="Item details" showBack showBell={false} />
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Missing item ID</Text>
          <Text style={styles.emptySub}>Select an item from Items master to view its details.</Text>
        </View>
      </View>
    );
  }

  if (itemQ.isError) {
    return (
      <View style={styles.root}>
        <V101Header title="Item details" showBack showBell={false} />
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Unable to open item</Text>
          <Text style={styles.emptySub}>{errorMessage(itemQ.error)}</Text>
          <PrimaryButton
            small
            label="Retry"
            style={{ marginTop: 12 }}
            onPress={() => void itemQ.refetch()}
          />
        </View>
      </View>
    );
  }

  if (itemQ.isLoading || !item) {
    return (
      <View style={styles.root}>
        <V101Header title="Item details" showBack showBell={false} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </View>
    );
  }

  const catName = lookups?.categories.find(c => c.id === item.categoryId)?.name || item.categoryId || 'Category';
  const subName = lookups?.subcategories.find(s => s.id === item.subcategoryId)?.name || item.subcategoryId || 'Sub-category';
  const unitName = lookups?.units.find(u => u.id === item.unitId)?.name || item.unitId || 'Unit';
  const itemTitle = item.name || item.code || item.id;

  return (
    <View style={styles.root}>
      <V101Header title="Item details" showBack showBell={false} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 40 }]}>
        <BreadcrumbBar parts={['Items', catName, String(itemTitle).slice(0, 22)]} />

        <V101Card highlight>
          <Text style={styles.title}>{itemTitle}</Text>
          <Text style={styles.sub}>{catName} › {subName}</Text>
        </V101Card>

        <V101Card>
          <KvRow label="SKU & Code" value={[item.sku, item.code].filter(Boolean).join(' · ') || '—'} mono />
          <KvRow label="HSN code" value={item.hsnCode || '—'} mono />
          <KvRow label="Unit" value={unitName} />
          <KvRow label="Purchase cost" value={`₹${inr(Number(item.purchaseCost || 0), 2)}`} mono />
          <KvRow
            label="Selling price"
            value={item.sellingPrice != null ? `₹${inr(Number(item.sellingPrice), 2)}` : '—'}
            mono
          />
          <KvRow label="Serial tracked" value={item.serialTracked ? 'Yes (unit serials required)' : 'No'} last />
        </V101Card>

        <V101Card>
          <Text style={styles.sec}>Stock summary (all warehouses)</Text>
          <KvRow label="On hand" value={stock ? String(stock.onHand) : '0'} mono />
          <KvRow label="Reserved" value={stock ? String(stock.reserved) : '0'} mono />
          <KvRow label="Available free" value={stock ? String(stock.available) : '0'} mono />
          <KvRow label="In transit" value={stock ? String(stock.inTransit) : '0'} mono />
          <KvRow label="Average cost" value={`₹${inr(Number(stock?.averageCost || 0), 2)}`} mono last />
        </V101Card>

        <V101Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
            <Text style={styles.sec}>Vendor quotes ({quotes.length})</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {quotes.length >= 1 ? (
                <PrimaryButton
                  small
                  variant="outline"
                  label="Compare"
                  onPress={() => router.push({ pathname: '/(app)/vendors/compare', params: { itemId: item.id } } as never)}
                />
              ) : null}
              <PrimaryButton
                small
                variant="outline"
                label="+ Add quote"
                onPress={() => router.push({ pathname: '/(app)/vendors/quote', params: { itemId: item.id } } as never)}
              />
            </View>
          </View>
          {quotes.length === 0 ? (
            <Text style={styles.sub}>No vendor quotes logged yet for this item.</Text>
          ) : (
            quotes.map((q, qi) => (
              <Pressable
                key={q.id}
                onPress={() => router.push({ pathname: '/(app)/vendors/[id]', params: { id: q.vendorId } } as never)}
                style={{ paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={styles.vName}>{vendorById.get(q.vendorId)?.name || q.vendorId}</Text>
                  <TagPill label={`₹${inr(Number(q.unitPrice), 2)}`} tone={qi === 0 ? 'grn' : 'gld'} />
                </View>
                <Text style={styles.sub}>
                  {q.leadTimeDays ? `${q.leadTimeDays} days` : 'Standard'} · {q.validUntil ? `valid ${q.validUntil}` : 'Open'}
                </Text>
              </Pressable>
            ))
          )}
        </V101Card>

        {linkedReqs.length > 0 && (
          <V101Card>
            <Text style={styles.sec}>Origin request trail</Text>
            {linkedReqs.map(r => (
              <Text key={r.id} style={styles.sub}>{r.code || r.id} · {r.status}</Text>
            ))}
          </V101Card>
        )}
      </ScrollView>
    </View>
  );
}

// ─── 3. New Item Requests & Approvals Screen ──────────────────────────────────

export function ServerNewItemRequestsScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const canItemReqs = hasModuleAccess(permissions, roleKey, 'item-requests');

  const [tab, setTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [reviewItem, setReviewItem] = useState<ServerItemRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Compose state
  const [name, setName] = useState('');
  const [catId, setCatId] = useState('');
  const [subId, setSubId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [gstRateId, setGstRateId] = useState('');
  const [cost, setCost] = useState('');
  const [sell, setSell] = useState('');
  const [hsn, setHsn] = useState('');
  const [sku, setSku] = useState('');
  const [serialTracked, setSerialTracked] = useState(false);
  const [specDesc, setSpecDesc] = useState('');
  const [picker, setPicker] = useState<'cat' | 'sub' | 'unit' | 'gst' | null>(null);
  const [saving, setSaving] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCost, setEditCost] = useState('');
  const [editSell, setEditSell] = useState('');
  const [editHsn, setEditHsn] = useState('');
  const [editSerialTracked, setEditSerialTracked] = useState(false);

  const lookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const reqsQ = useQuery({
    queryKey: ['inventory', 'item-requests', 'all'],
    queryFn: ({ signal }) => listItemRequests({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user && canItemReqs),
  });

  const lookups = lookupsQ.data;
  const requests = reqsQ.data?.data || [];

  const subsForCat = useMemo(
    () => (lookups?.subcategories || []).filter(s => String(s.categoryId || '') === catId),
    [lookups?.subcategories, catId],
  );

  useEffect(() => {
    if (!catId && lookups?.categories[0]) setCatId(lookups.categories[0].id);
    if (!unitId && lookups?.units[0]) setUnitId(lookups.units[0].id);
    if (!gstRateId && lookups?.taxRates[0]) setGstRateId(lookups.taxRates[0].id);
  }, [lookups, catId, unitId, gstRateId]);

  useEffect(() => {
    if (catId && (!subId || !subsForCat.some(s => s.id === subId))) {
      setSubId(subsForCat[0]?.id || '');
    }
  }, [catId, subId, subsForCat]);

  const catById = useMemo(
    () => new Map((lookups?.categories || []).map(c => [c.id, c.name])),
    [lookups?.categories],
  );
  const subById = useMemo(
    () => new Map((lookups?.subcategories || []).map(s => [s.id, s.name])),
    [lookups?.subcategories],
  );
  const unitById = useMemo(
    () => new Map((lookups?.units || []).map(u => [u.id, u.code || u.name])),
    [lookups?.units],
  );

  const filtered = requests.filter(r => tab === 'all' || r.status === tab);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['inventory'] });
    await queryClient.invalidateQueries({ queryKey: ['procurement'] });
    await queryClient.invalidateQueries({ queryKey: ['today'] });
  };

  const openReviewModal = (req: ServerItemRequest) => {
    setReviewItem(req);
    setEditName(req.name || '');
    setEditCost(req.purchaseCost != null ? String(req.purchaseCost) : '');
    setEditSell(req.sellingPrice != null ? String(req.sellingPrice) : '');
    setEditHsn(req.hsnCode || '');
    setEditSerialTracked(Boolean(req.serialTracked));
    setRejectReason('');
  };

  const handleSubmit = async () => {
    const err = validateItemRequestInput({
      name,
      hasCategory: Boolean(catId),
      hasSubcategory: Boolean(subId),
      hasUnit: Boolean(unitId),
      cost,
      hsn,
    });
    if (err) {
      Alert.alert('Required', err);
      return;
    }
    setSaving(true);
    try {
      const res = await createItemRequest({
        name: name.trim(),
        categoryId: catId,
        subcategoryId: subId,
        unitId,
        gstRateId: gstRateId || undefined,
        purchaseCost: Number(cost),
        sellingPrice: Number(sell) > 0 ? Number(sell) : undefined,
        hsnCode: hsn.trim() || undefined,
        sku: sku.trim() || undefined,
        serialTracked,
        description: specDesc.trim() || undefined,
        origin: 'items',
      });
      setComposeOpen(false);
      setName('');
      setCost('');
      setSell('');
      setHsn('');
      setSku('');
      setSpecDesc('');
      await invalidate();
      Alert.alert(
        res.data.status === 'approved' ? 'Item live in catalogue' : 'Sent to Admin',
        `${res.data.code || res.data.id} saved (${res.data.status}).`,
      );
    } catch (err) {
      Alert.alert('Unable to submit item request', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <V101Header title="New item requests" showBack showBell={false} />

      <View style={styles.top}>
        <Text style={styles.explainer}>
          {isAdmin
            ? 'Items submitted from Vendors or Quotations · approve to add directly to the Items master.'
            : 'Submit a new item request when a quoted item is not yet in the Zoho master.'}
        </Text>
        <SegmentedTabs
          small
          value={tab}
          onChange={setTab}
          options={[
            { key: 'all', label: 'All', badge: requests.length },
            { key: 'pending', label: 'Pending', badge: requests.filter(x => x.status === 'pending').length },
            { key: 'approved', label: 'Approved' },
            { key: 'rejected', label: 'Rejected' },
          ]}
        />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 92 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await invalidate();
              setRefreshing(false);
            }}
            tintColor={Colors.primary}
          />
        }
      >
        {filtered.length === 0 ? (
          <V101Card>
            <Text style={styles.title}>No {tab === 'all' ? '' : `${tab} `}item requests</Text>
            <Text style={styles.sub}>Tap + to propose a new master item.</Text>
          </V101Card>
        ) : (
          filtered.map(req => (
            <Pressable key={req.id} onPress={() => openReviewModal(req)}>
              <V101Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.mono}>{req.code || req.id}</Text>
                  <TagPill
                    label={req.status}
                    tone={req.status === 'approved' ? 'grn' : req.status === 'rejected' ? 'ter' : 'gld'}
                  />
                </View>
                <Text style={styles.title}>{req.name}</Text>
                <Text style={styles.sub}>
                  {catById.get(req.categoryId) || req.categoryId} › {subById.get(req.subcategoryId) || req.subcategoryId}
                  {req.serialTracked ? ' · Serial tracked' : ''}
                </Text>
                <Text style={styles.priceLine}>
                  Purchase ₹{inr(Number(req.purchaseCost || 0), 2)}
                  {req.sellingPrice ? ` · Selling ₹${inr(Number(req.sellingPrice), 2)}` : ''} · Per{' '}
                  {unitById.get(req.unitId) || 'unit'}
                </Text>
                {req.reason ? <Text style={styles.whyTxt}>Reason: {req.reason}</Text> : null}
              </V101Card>
            </Pressable>
          ))
        )}
      </ScrollView>

      <FloatingFab onPress={() => setComposeOpen(true)} />

      {/* Review / Admin Approve & Reject Modal */}
      <Modal visible={Boolean(reviewItem)} transparent animationType="slide" onRequestClose={() => setReviewItem(null)}>
        <Pressable style={styles.backdrop} onPress={() => setReviewItem(null)} />
        <ScrollView style={[styles.sheet, { maxHeight: '88%' }]} keyboardShouldPersistTaps="handled">
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>{reviewItem?.code || reviewItem?.id} · Review item</Text>
          <Text style={styles.title}>{reviewItem?.name}</Text>
          <Text style={styles.sub}>
            {[
              reviewItem ? `${catById.get(reviewItem.categoryId) || reviewItem.categoryId} › ${subById.get(reviewItem.subcategoryId) || reviewItem.subcategoryId}` : '',
              reviewItem?.sku ? `SKU ${reviewItem.sku}` : '',
              reviewItem?.hsnCode ? `HSN ${reviewItem.hsnCode}` : '',
              reviewItem?.serialTracked ? 'Serial tracked' : 'Standard qty',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text style={styles.sub}>{reviewItem?.description || 'No description provided'}</Text>
          {isAdmin && reviewItem?.status === 'pending' ? (
            <>
              <Text style={styles.lbl}>Approved item name</Text>
              <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder="Item name" />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Purchase ₹</Text>
                  <TextInput style={styles.input} keyboardType="decimal-pad" value={editCost} onChangeText={setEditCost} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Selling ₹</Text>
                  <TextInput style={styles.input} keyboardType="decimal-pad" value={editSell} onChangeText={setEditSell} placeholder="Optional" />
                </View>
              </View>
              <Text style={styles.lbl}>HSN code</Text>
              <TextInput style={styles.input} value={editHsn} onChangeText={setEditHsn} placeholder="8481 / 7311" />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                <Text style={[styles.lbl, { marginTop: 0, marginBottom: 0 }]}>Serial tracked (burners / vaporisers / regulators)</Text>
                <Switch value={editSerialTracked} onValueChange={setEditSerialTracked} />
              </View>
              <Text style={styles.lbl}>Rejection reason (required if rejecting)</Text>
              <TextInput
                style={styles.input}
                value={rejectReason}
                onChangeText={setRejectReason}
                placeholder="Reason e.g. Duplicate of existing item"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 16 }}>
                <PrimaryButton
                  variant="danger"
                  label="Reject"
                  onPress={async () => {
                    if (!rejectReason.trim()) {
                      Alert.alert('Reason required', 'Enter a rejection reason.');
                      return;
                    }
                    try {
                      await rejectItemRequest(reviewItem.id, rejectReason, reviewItem.version);
                      setRejectReason('');
                      setReviewItem(null);
                      await invalidate();
                    } catch (err) {
                      Alert.alert('Failed', errorMessage(err));
                    }
                  }}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label="Approve & add"
                  onPress={async () => {
                    const numCost = parseFloat(editCost);
                    if (!(numCost > 0) || editName.trim().length < 2) {
                      Alert.alert('Check edits', 'Item name (min 2 chars) and positive purchase cost are required.');
                      return;
                    }
                    try {
                      const edits: Record<string, unknown> = {
                        name: editName.trim(),
                        purchaseCost: numCost,
                        hsnCode: editHsn.trim() || undefined,
                        serialTracked: editSerialTracked,
                      };
                      const numSell = parseFloat(editSell);
                      if (editSell.trim() && Number.isFinite(numSell) && numSell > 0) {
                        edits.sellingPrice = numSell;
                      }
                      await approveItemRequest(reviewItem.id, reviewItem.version, { edits });
                      setReviewItem(null);
                      await invalidate();
                      Alert.alert('Approved', 'Item added to master catalogue.');
                    } catch (err) {
                      Alert.alert('Failed', errorMessage(err));
                    }
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </>
          ) : (
            <PrimaryButton label="Close" onPress={() => setReviewItem(null)} style={{ marginTop: 14 }} />
          )}
        </ScrollView>
      </Modal>

      {/* Compose New Item Request Modal */}
      <Modal visible={composeOpen} transparent animationType="slide" onRequestClose={() => setComposeOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setComposeOpen(false)} />
        <ScrollView style={[styles.sheet, { maxHeight: '88%' }]} keyboardShouldPersistTaps="handled">
          <View style={styles.grabber} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={styles.sheetTitle}>Request new item</Text>
            <Pressable onPress={() => setComposeOpen(false)}><Feather name="x" size={20} color={Colors.textMuted} /></Pressable>
          </View>
          <Text style={styles.lbl}>Item name *</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full make, model, size…" />
          <Text style={styles.lbl}>Category *</Text>
          <Pressable style={styles.selectBox} onPress={() => setPicker('cat')}>
            <Text style={styles.selectTxt}>{catById.get(catId) || 'Select category…'}</Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>
          <Text style={styles.lbl}>Sub-category *</Text>
          <Pressable style={styles.selectBox} onPress={() => setPicker('sub')}>
            <Text style={styles.selectTxt}>{subById.get(subId) || 'Select sub-category…'}</Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Purchase ₹ *</Text>
              <TextInput style={styles.input} keyboardType="decimal-pad" value={cost} onChangeText={setCost} placeholder="4150" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Selling ₹</Text>
              <TextInput style={styles.input} keyboardType="decimal-pad" value={sell} onChangeText={setSell} placeholder="4980" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>HSN (4/6/8 digits)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={hsn} onChangeText={setHsn} placeholder="84213990" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Unit *</Text>
              <Pressable style={styles.selectBox} onPress={() => setPicker('unit')}>
                <Text style={styles.selectTxt}>{unitById.get(unitId) || 'Select unit'}</Text>
                <Feather name="chevron-down" size={14} color={Colors.textMuted} />
              </Pressable>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>SKU</Text>
              <TextInput style={styles.input} value={sku} onChangeText={setSku} placeholder="Optional SKU" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>GST rate</Text>
              <Pressable style={styles.selectBox} onPress={() => setPicker('gst')}>
                <Text style={styles.selectTxt}>{lookups?.taxRates.find(t => t.id === gstRateId)?.name || 'Tax'}</Text>
                <Feather name="chevron-down" size={14} color={Colors.textMuted} />
              </Pressable>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
            <Text style={styles.lbl}>Serial number tracked</Text>
            <Switch value={serialTracked} onValueChange={setSerialTracked} trackColor={{ true: Colors.primary }} />
          </View>
          <Text style={styles.lbl}>Description / specifications</Text>
          <TextInput
            style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
            multiline
            value={specDesc}
            onChangeText={setSpecDesc}
            placeholder="Pressure rating, connection size, material…"
          />
          <View style={{ marginTop: 14, marginBottom: 22 }}>
            <PrimaryButton
              label={saving ? 'Submitting…' : isAdmin ? 'Add to master' : 'Submit for approval'}
              disabled={saving}
              onPress={handleSubmit}
            />
          </View>
        </ScrollView>
      </Modal>

      <PickerSheet
        visible={picker === 'cat'}
        title="Item category"
        options={(lookups?.categories || []).map(c => ({ value: c.id, label: c.name || c.code || c.id }))}
        selected={catId}
        onSelect={setCatId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'sub'}
        title="Item sub-category"
        options={subsForCat.map(s => ({ value: s.id, label: s.name || s.code || s.id }))}
        selected={subId}
        onSelect={setSubId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'unit'}
        title="Unit of measure"
        options={(lookups?.units || []).map(u => ({ value: u.id, label: u.name || u.code || u.id }))}
        selected={unitId}
        onSelect={setUnitId}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'gst'}
        title="GST rate"
        options={(lookups?.taxRates || []).map(t => ({ value: t.id, label: t.name || t.code || t.id }))}
        selected={gstRateId}
        onSelect={setGstRateId}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  top: { padding: 14, paddingBottom: 10, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10, letterSpacing: 0.7, color: Colors.primary, textTransform: 'uppercase', marginBottom: 6 },
  explainer: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, lineHeight: 16, marginBottom: 8 },
  kpiGrid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  kpiCell2: { width: '48.7%', backgroundColor: Colors.cream, borderRadius: 14, padding: 9 },
  kpiVal2: { fontFamily: FontFamily.extraBold, fontSize: 18, color: Colors.text, lineHeight: 22 },
  kpiLbl2: { fontFamily: FontFamily.bold, fontSize: 8.5, color: Colors.textMuted, letterSpacing: 0.4, marginTop: 2 },
  kpiSub2: { fontFamily: FontFamily.regular, fontSize: 10, color: Colors.textLight, marginTop: 2 },
  ddRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  ddCol: { flex: 1 },
  ddLbl: { fontFamily: FontFamily.bold, fontSize: 9.5, color: Colors.textMuted, marginBottom: 4, letterSpacing: 0.3 },
  ddBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  ddBoxOn: { borderColor: Colors.primary },
  ddVal: { flex: 1, fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text },
  chips: { flexDirection: 'row', gap: 6, marginTop: 10 },
  count: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.textMuted, marginTop: 8 },
  content: { padding: 14, paddingBottom: 92 },
  loadingWrap: { padding: 40, alignItems: 'center', gap: 10 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text },
  emptySub: { fontFamily: FontFamily.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  card: { backgroundColor: Colors.cream, borderRadius: 16, borderWidth: 0, padding: 13, marginBottom: 9 },
  title: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  rate: { fontFamily: FontFamily.monoMedium, fontSize: 13, color: Colors.primary },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 3 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  mono: { fontFamily: FontFamily.mono, fontSize: 10.5, color: Colors.textMuted },
  sec: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text, marginBottom: 4 },
  vName: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.primary, flex: 1 },
  priceLine: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.primary, marginTop: 5 },
  whyTxt: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.red, marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 6 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 10, paddingVertical: 8, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
});
