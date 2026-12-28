import React, { useEffect, useMemo, useState } from 'react';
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
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../auth/store';
import { canManageTeam, hasModuleAccess } from '../../auth/roles';
import { Colors, FontFamily, Radius } from '../theme';
import { inr } from '../../lib/format';
import { ApiError } from '../../lib/api';
import { exportTables } from '../../lib/exportTables';
import { V101Header } from './V101Header';
import {
  FilterChip,
  KvRow,
  PrimaryButton,
  SearchBar,
  SegmentedTabs,
  TagPill,
  V101Card,
} from './V101UI';
import { PickerSheet } from './V101Sheets';
import { uploadUploadedFile } from '../../services/procurement';
import {
  approveInventoryMovement,
  cancelInventoryMovement,
  createGoodsReceipt,
  createMaterialRequest,
  createMaterialReturn,
  createOpeningBalance,
  createStockAdjustment,
  createStockTransfer,
  deliverInventoryMovement,
  dispatchInventoryMovement,
  getCustomerStock,
  getInventoryLookups,
  getInventoryMovement,
  getInventoryReorderLevels,
  getInventorySerials,
  getInventoryStock,
  getSerialHistory,
  listInventoryLedger,
  parseSerialNumbersInput,
  reconcileWarehouseStock,
  rejectInventoryMovement,
  validateSerialNumbersForLine,
  type ServerInventoryMovement,
} from '../../services/inventory';

const PURPOSES = [
  'Installation at site',
  'Trial / on approval',
  'Supply against order',
  'Replacement',
  'Return to vendor',
];

function errorMessage(err: unknown, fallback = 'Please try again.'): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

function pillTone(st: string): 'grn' | 'ter' | 'gld' | 'blue' {
  if (st === 'requested' || st === 'pending') return 'gld';
  if (st === 'rejected' || st === 'cancelled') return 'ter';
  if (st === 'dispatched' || st === 'approved') return 'blue';
  return 'grn';
}

// ─── 1. Stock Overview Screen ─────────────────────────────────────────────────

export function ServerStockScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const canInv = hasModuleAccess(permissions, roleKey, 'inventory');
  const canWriteInv = hasModuleAccess(permissions, roleKey, 'inventory', 'write');

  const [whId, setWhId] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [serialQuery, setSerialQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Quick Stock Movement Modal (GRN / Transfer / Out-Adjustment / Opening)
  const [actionMode, setActionMode] = useState<'grn' | 'xfer' | 'adj' | 'open' | null>(null);
  const [actWhId, setActWhId] = useState('');
  const [actDestWhId, setActDestWhId] = useState('');
  const [actVendorId, setActVendorId] = useState('');
  const [actItemId, setActItemId] = useState('');
  const [actQty, setActQty] = useState('1');
  const [actCost, setActCost] = useState('');
  const [actAdjDir, setActAdjDir] = useState<'out' | 'in'>('out');
  const [actDate, setActDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [actReason, setActReason] = useState('');
  const [actSerialsRaw, setActSerialsRaw] = useState('');
  const [actPickedSerials, setActPickedSerials] = useState<string[]>([]);
  const [actPicker, setActPicker] = useState<'wh' | 'dest' | 'vendor' | 'item' | null>(null);

  // Reconciliation & Serial History Inspection Modals
  const [inspectItemId, setInspectItemId] = useState<string | null>(null);
  const [inspectSerial, setInspectSerial] = useState<string | null>(null);

  const lookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const stockQ = useQuery({
    queryKey: ['inventory', 'stock', whId],
    queryFn: ({ signal }) =>
      getInventoryStock({ warehouseId: whId === 'ALL' ? undefined : whId }, signal),
    enabled: Boolean(user && canInv),
  });

  const reorderQ = useQuery({
    queryKey: ['inventory', 'reorder', whId],
    queryFn: ({ signal }) =>
      getInventoryReorderLevels({ warehouseId: whId === 'ALL' ? undefined : whId }, signal),
    enabled: Boolean(user && canInv),
  });

  const serialsQ = useQuery({
    queryKey: ['inventory', 'serials', whId],
    queryFn: ({ signal }) => getInventorySerials({ warehouseId: whId === 'ALL' ? undefined : whId }, signal),
    enabled: Boolean(user && canInv),
  });

  const ledgerQ = useQuery({
    queryKey: ['inventory', 'ledger'],
    queryFn: ({ signal }) => listInventoryLedger({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user && canInv),
  });

  const modalSerialsQ = useQuery({
    queryKey: ['inventory', 'serials-modal', actWhId],
    queryFn: ({ signal }) => getInventorySerials({ warehouseId: actWhId || undefined }, signal),
    enabled: Boolean(user && canInv && actionMode && actWhId),
  });

  const serialHistoryQ = useQuery({
    queryKey: ['inventory', 'serial-history', inspectSerial],
    queryFn: ({ signal }) => getSerialHistory(inspectSerial || '', signal),
    enabled: Boolean(user && canInv && inspectSerial),
  });

  const lookups = lookupsQ.data;
  const warehouses = lookups?.warehouses || [];
  const items = lookups?.items || [];
  const itemById = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const whById = useMemo(() => new Map(warehouses.map(w => [w.id, w])), [warehouses]);
  const leadById = useMemo(() => new Map((lookups?.leads || []).map(l => [l.id, l])), [lookups?.leads]);

  useEffect(() => {
    if (!actWhId && warehouses[0]) setActWhId(warehouses[0].id);
    if (!actDestWhId && warehouses[1]) setActDestWhId(warehouses[1].id);
    if (!actVendorId && lookups?.vendors[0]) setActVendorId(lookups.vendors[0].id);
    if (!actItemId && items[0]) setActItemId(items[0].id);
  }, [warehouses, lookups?.vendors, items, actWhId, actDestWhId, actVendorId, actItemId]);

  const moves = ledgerQ.data?.data || [];
  const waitCount = moves.filter(m => m.status === 'requested' || m.status === 'pending').length;
  const transitCount = moves.filter(m => m.status === 'dispatched').length;

  const serialMatches = useMemo(() => {
    const q = serialQuery.trim().toUpperCase();
    if (!q) return [];
    return (serialsQ.data?.data || [])
      .filter(s => s.serialNumber.toUpperCase().includes(q))
      .slice(0, 6);
  }, [serialsQ.data?.data, serialQuery]);

  const reorderMinByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reorderQ.data?.data || []) {
      map.set(r.itemId, (map.get(r.itemId) || 0) + Number(r.minimumQuantity || 0));
    }
    return map;
  }, [reorderQ.data?.data]);

  const filteredStock = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (stockQ.data?.data || []).filter(s => {
      const it = itemById.get(s.itemId);
      const name = it?.name || s.itemId;
      if (q && !`${name} ${it?.sku || ''} ${it?.hsnCode || ''}`.toLowerCase().includes(q)) return false;
      const onHand = Number(s.onHand || 0);
      const reserved = Number(s.reserved || 0);
      const transit = Number(s.inTransit || 0);
      if (whId !== 'ALL' && onHand === 0 && reserved === 0 && transit === 0) return false;
      return onHand !== 0 || reserved !== 0 || transit !== 0 || Boolean(q);
    });
  }, [stockQ.data?.data, itemById, query, whId]);

  const whTabs = useMemo(
    () => [
      { key: 'ALL', label: warehouses.length ? 'All warehouses' : 'Stock' },
      ...warehouses.map(w => ({ key: w.id, label: w.name })),
    ],
    [warehouses],
  );

  const openActionModal = (mode: 'grn' | 'xfer' | 'adj' | 'open') => {
    setActionMode(mode);
    setActSerialsRaw('');
    setActPickedSerials([]);
    setActReason('');
    setActAdjDir('out');
    setActDate(new Date().toISOString().slice(0, 10));
    if (whId !== 'ALL') setActWhId(whId);
  };

  const selectedModalItem = itemById.get(actItemId);
  const availSourceSerials = useMemo(
    () => (modalSerialsQ.data?.data || []).filter(s => s.itemId === actItemId).map(s => s.serialNumber),
    [modalSerialsQ.data?.data, actItemId],
  );
  const parsedTypedSerials = useMemo(() => parseSerialNumbersInput(actSerialsRaw), [actSerialsRaw]);
  const isSourceSerialAction = actionMode === 'xfer' || (actionMode === 'adj' && actAdjDir === 'out');

  const inspectedStock = useMemo(
    () => (inspectItemId ? (stockQ.data?.data || []).find(s => s.itemId === inspectItemId) || null : null),
    [inspectItemId, stockQ.data?.data],
  );
  const inspectedRecon = useMemo(
    () =>
      inspectItemId
        ? reconcileWarehouseStock(moves, inspectItemId, whId === 'ALL' ? undefined : whId)
        : null,
    [inspectItemId, moves, whId],
  );

  if (!canInv) {
    return (
      <View style={styles.root}>
        <V101Header title="Stock & deliveries" showBack showBell={false} />
        <View style={styles.emptyWrap}>
          <Feather name="shield" size={28} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No inventory access</Text>
          <Text style={styles.emptySub}>Your current role permissions do not include Inventory.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <V101Header
        title="Stock & deliveries"
        showBack
        showBell
        rightText={isMgr || canWriteInv ? 'Stock In/Out' : undefined}
        onRightText={isMgr || canWriteInv ? () => openActionModal('grn') : undefined}
      />

      <View style={styles.top}>
        <Text style={styles.explainer}>
          Stock on hand, reserved &amp; free across LB Nagar and Dulapally · trace burner, vaporiser &amp; regulator serials.
        </Text>
        {whTabs.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {whTabs.map(t => (
              <FilterChip key={t.key} label={t.label} active={whId === t.key} onPress={() => setWhId(t.key)} />
            ))}
          </ScrollView>
        )}

        <View style={{ flexDirection: 'row', gap: 8, marginTop: whTabs.length > 1 ? 10 : 0 }}>
          <PrimaryButton
            small
            variant="outline"
            icon="package"
            label={`Deliveries${isMgr && waitCount ? ` · ${waitCount}` : transitCount ? ` · ${transitCount}` : ''}`}
            onPress={() => router.push('/(app)/inventory/deliveries')}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            small
            icon="plus"
            label="Request material"
            onPress={() => router.push('/(app)/inventory/request')}
            style={{ flex: 1 }}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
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
        <V101Card>
          <Text style={styles.secHdr}>Find a serial number</Text>
          <SearchBar value={serialQuery} onChangeText={setSerialQuery} placeholder="Type serial number…" />
          {serialMatches.map(s => {
            const it = itemById.get(s.itemId);
            const isCust = s.location.startsWith('customer:');
            const custId = isCust ? s.location.slice('customer:'.length) : '';
            const locText = isCust
              ? `At ${leadById.get(custId)?.companyName || custId}`
              : s.location === 'transit'
                ? 'In transit'
                : whById.get(s.location)?.name || s.location;
            return (
              <Pressable key={`${s.serialNumber}-${s.movementId}`} style={styles.snRow} onPress={() => setInspectSerial(s.serialNumber)}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.mono}>{s.serialNumber}</Text>
                  <Text style={[styles.sub, { color: Colors.primary }]}>History ›</Text>
                </View>
                <Text style={styles.snItem}>{it?.name || s.itemId}</Text>
                <Text style={styles.snWhere}>{locText}</Text>
              </Pressable>
            );
          })}
        </V101Card>

        <View style={{ marginBottom: 10 }}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search stock items…" />
        </View>

        {stockQ.isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : filteredStock.length === 0 ? (
          <V101Card>
            <Text style={styles.itemName}>No matching stock lines</Text>
            <Text style={styles.sub}>Record a Goods Receipt (GRN) or clear filters.</Text>
          </V101Card>
        ) : (
          filteredStock.map(s => {
            const it = itemById.get(s.itemId);
            const avail = Number(s.available || 0);
            const minQty = reorderMinByItem.get(s.itemId) || 0;
            const low = minQty > 0 && avail <= minQty;
            return (
              <Pressable key={`${s.itemId}-${s.warehouseId || 'all'}`} onPress={() => setInspectItemId(s.itemId)}>
                <V101Card>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={styles.itemName}>
                      {it?.name || s.itemId}
                      {it?.serialTracked ? ' · Serial' : ''}
                    </Text>
                    <TagPill label={low ? 'Low stock' : `${avail} free`} tone={low ? 'ter' : 'grn'} />
                  </View>
                  <KvRow label="On hand" value={`${s.onHand} · Reserved ${s.reserved}`} />
                  <KvRow label="In transit" value={String(s.inTransit)} />
                  <KvRow label="Avg cost / unit" value={`₹${inr(Number(s.averageCost || 0), 2)}`} mono />
                  <Text style={[styles.sub, { color: Colors.primary, marginTop: 6 }]}>
                    Tap to reconcile warehouse movements ›
                  </Text>
                </V101Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Quick Stock Movement Modal: GRN / Transfer / Out-Adj / Opening */}
      <Modal visible={Boolean(actionMode)} transparent animationType="slide" onRequestClose={() => setActionMode(null)}>
        <Pressable style={styles.backdrop} onPress={() => setActionMode(null)} />
        <ScrollView style={[styles.sheet, { maxHeight: '90%' }]} keyboardShouldPersistTaps="handled">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 10 }}>
            <FilterChip label="Receive (GRN)" active={actionMode === 'grn'} onPress={() => openActionModal('grn')} />
            <FilterChip label="Transfer" active={actionMode === 'xfer'} onPress={() => openActionModal('xfer')} />
            <FilterChip label="Stock Out / Adj" active={actionMode === 'adj'} onPress={() => openActionModal('adj')} />
            <FilterChip label="Opening" active={actionMode === 'open'} onPress={() => openActionModal('open')} />
          </ScrollView>

          {!isMgr ? (
            <Text style={[styles.sub, { color: Colors.primary, marginBottom: 6 }]}>
              Member entries submit as Pending until approved by a Manager or Admin.
            </Text>
          ) : null}

          {actionMode === 'adj' ? (
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
              <FilterChip
                label="Stock Out (−)"
                active={actAdjDir === 'out'}
                onPress={() => {
                  setActAdjDir('out');
                  setActPickedSerials([]);
                  setActSerialsRaw('');
                }}
              />
              <FilterChip
                label="Stock In (+)"
                active={actAdjDir === 'in'}
                onPress={() => {
                  setActAdjDir('in');
                  setActPickedSerials([]);
                  setActSerialsRaw('');
                }}
              />
            </View>
          ) : null}

          <Text style={styles.lbl}>
            {actionMode === 'xfer' ? 'Source warehouse *' : actionMode === 'grn' ? 'Receiving warehouse *' : 'Warehouse *'}
          </Text>
          <Pressable
            style={styles.selectBox}
            onPress={() => {
              setActPicker('wh');
            }}
          >
            <Text style={styles.selectTxt}>{whById.get(actWhId)?.name || 'Select warehouse…'}</Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>

          {actionMode === 'xfer' ? (
            <>
              <Text style={styles.lbl}>Destination warehouse *</Text>
              <Pressable style={styles.selectBox} onPress={() => setActPicker('dest')}>
                <Text style={styles.selectTxt}>{whById.get(actDestWhId)?.name || 'Select destination…'}</Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>
            </>
          ) : actionMode === 'grn' ? (
            <>
              <Text style={styles.lbl}>Vendor *</Text>
              <Pressable style={styles.selectBox} onPress={() => setActPicker('vendor')}>
                <Text style={styles.selectTxt}>
                  {lookups?.vendors.find(v => v.id === actVendorId)?.name || 'Select vendor…'}
                </Text>
                <Feather name="chevron-down" size={16} color={Colors.textMuted} />
              </Pressable>
            </>
          ) : null}

          <Text style={styles.lbl}>Item *</Text>
          <Pressable style={styles.selectBox} onPress={() => setActPicker('item')}>
            <Text style={styles.selectTxt}>
              {selectedModalItem?.name || 'Select item…'}
              {selectedModalItem?.serialTracked ? ' (Serial tracked)' : ''}
            </Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Quantity *</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={actQty} onChangeText={setActQty} />
            </View>
            {actionMode === 'grn' || actionMode === 'open' ? (
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Unit cost ₹ *</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={actCost} onChangeText={setActCost} placeholder="1200" />
              </View>
            ) : null}
          </View>

          {actionMode === 'grn' || actionMode === 'open' ? (
            <>
              <Text style={styles.lbl}>{actionMode === 'open' ? 'Effective date (YYYY-MM-DD) *' : 'Received date (YYYY-MM-DD) *'}</Text>
              <TextInput style={styles.input} value={actDate} onChangeText={setActDate} placeholder="2026-12-31" />
            </>
          ) : null}

          {actionMode === 'adj' || actionMode === 'open' ? (
            <>
              <Text style={styles.lbl}>{actionMode === 'adj' ? 'Reason *' : 'Notes'}</Text>
              <TextInput
                style={styles.input}
                value={actReason}
                onChangeText={setActReason}
                placeholder={actionMode === 'adj' ? 'Site usage / damage / physical count variance' : 'Opening count notes'}
              />
            </>
          ) : null}

          {selectedModalItem?.serialTracked ? (
            <View style={{ marginTop: 10 }}>
              {isSourceSerialAction ? (
                <>
                  <Text style={styles.lbl}>
                    Select {Number(actQty) || 0} serial(s) from {whById.get(actWhId)?.name || 'source warehouse'} ({actPickedSerials.length}/{Number(actQty) || 0})
                  </Text>
                  {availSourceSerials.length === 0 ? (
                    <Text style={styles.rejLine}>No serials stored at selected source warehouse yet.</Text>
                  ) : (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      {availSourceSerials.map(sn => {
                        const on = actPickedSerials.includes(sn);
                        return (
                          <FilterChip
                            key={sn}
                            label={sn}
                            active={on}
                            onPress={() =>
                              setActPickedSerials(cur => (on ? cur.filter(x => x !== sn) : [...cur, sn]))
                            }
                          />
                        );
                      })}
                    </View>
                  )}
                </>
              ) : (
                <>
                  <Text style={styles.lbl}>
                    Serial numbers * ({parsedTypedSerials.length}/{Number(actQty) || 0} — comma or newline separated)
                  </Text>
                  <TextInput
                    style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                    multiline
                    autoCapitalize="characters"
                    value={actSerialsRaw}
                    onChangeText={setActSerialsRaw}
                    placeholder="BRN-001, BRN-002…"
                  />
                </>
              )}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 18 }}>
            <PrimaryButton variant="outline" label="Cancel" onPress={() => setActionMode(null)} style={{ flex: 1 }} />
            <PrimaryButton
              label={
                actionMode === 'grn'
                  ? 'Post receipt'
                  : actionMode === 'xfer'
                    ? 'Submit transfer'
                    : actionMode === 'open'
                      ? 'Save opening'
                      : 'Submit adjustment'
              }
              style={{ flex: 1 }}
              onPress={async () => {
                const qtyNum = Number(actQty);
                if (!actWhId || !actItemId || !(qtyNum > 0)) {
                  Alert.alert('Required', 'Select warehouse, item, and positive quantity.');
                  return;
                }
                const serialList = isSourceSerialAction ? actPickedSerials : parsedTypedSerials;
                const signedQty = actionMode === 'adj' && actAdjDir === 'out' ? -qtyNum : qtyNum;
                const serialErr = validateSerialNumbersForLine({
                  serialTracked: selectedModalItem?.serialTracked,
                  quantity: signedQty,
                  serials: serialList,
                  availableSourceSerials: availSourceSerials,
                  requireFromSource: isSourceSerialAction,
                });
                if (serialErr) {
                  Alert.alert('Serial check', serialErr);
                  return;
                }

                try {
                  let statusMsg = 'Inventory movement recorded.';
                  if (actionMode === 'grn') {
                    if (!actVendorId || !(Number(actCost) > 0)) {
                      Alert.alert('Required', 'Select vendor and positive unit cost.');
                      return;
                    }
                    const res = await createGoodsReceipt({
                      warehouseId: actWhId,
                      vendorId: actVendorId,
                      receivedDate: actDate.trim() || new Date().toISOString().slice(0, 10),
                      lines: [
                        {
                          itemId: actItemId,
                          quantity: qtyNum,
                          unitCost: Number(actCost),
                          serialNumbers: serialList.length > 0 ? serialList : undefined,
                        },
                      ],
                    });
                    statusMsg = `GRN ${res.data.code || ''} (${res.data.status}).`;
                  } else if (actionMode === 'xfer') {
                    if (!actDestWhId || actDestWhId === actWhId) {
                      Alert.alert('Invalid destination', 'Choose a different destination warehouse.');
                      return;
                    }
                    const res = await createStockTransfer({
                      sourceWarehouseId: actWhId,
                      destinationWarehouseId: actDestWhId,
                      lines: [
                        {
                          itemId: actItemId,
                          quantity: qtyNum,
                          serialNumbers: serialList.length > 0 ? serialList : undefined,
                        },
                      ],
                    });
                    statusMsg = `Transfer ${res.data.code || ''} (${res.data.status}).`;
                  } else if (actionMode === 'adj') {
                    if (!actReason.trim()) {
                      Alert.alert('Reason required', 'Enter a reason for this stock adjustment.');
                      return;
                    }
                    const res = await createStockAdjustment({
                      warehouseId: actWhId,
                      reason: actReason.trim(),
                      lines: [
                        {
                          itemId: actItemId,
                          quantity: signedQty,
                          serialNumbers: serialList.length > 0 ? serialList : undefined,
                        },
                      ],
                    });
                    statusMsg = `Adjustment ${res.data.code || ''} (${res.data.status}).`;
                  } else if (actionMode === 'open') {
                    if (!(Number(actCost) > 0)) {
                      Alert.alert('Required', 'Enter a positive unit cost for opening balance.');
                      return;
                    }
                    const res = await createOpeningBalance({
                      warehouseId: actWhId,
                      effectiveDate: actDate.trim() || new Date().toISOString().slice(0, 10),
                      reason: actReason.trim() || 'Opening balance',
                      lines: [
                        {
                          itemId: actItemId,
                          quantity: qtyNum,
                          unitCost: Number(actCost),
                          serialNumbers: serialList.length > 0 ? serialList : undefined,
                        },
                      ],
                    });
                    statusMsg = `Opening ${res.data.code || ''} (${res.data.status}).`;
                  }
                  setActionMode(null);
                  await queryClient.invalidateQueries({ queryKey: ['inventory'] });
                  Alert.alert('Saved', statusMsg);
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                }
              }}
            />
          </View>
        </ScrollView>
      </Modal>

      {/* Warehouse Movement Reconciliation Modal */}
      <Modal visible={Boolean(inspectItemId)} transparent animationType="slide" onRequestClose={() => setInspectItemId(null)}>
        <Pressable style={styles.backdrop} onPress={() => setInspectItemId(null)} />
        <ScrollView style={[styles.sheet, { maxHeight: '88%' }]}>
          <Text style={styles.sheetTitle}>
            {itemById.get(inspectItemId || '')?.name || inspectItemId} · Reconciliation
          </Text>
          <Text style={styles.sub}>
            Scope: {whId === 'ALL' ? 'All warehouses combined' : whById.get(whId)?.name || whId}
          </Text>
          {inspectedRecon ? (
            <V101Card style={{ marginTop: 10 }}>
              <KvRow label="Opening (+)" value={String(inspectedRecon.opening)} mono />
              <KvRow label="GRN receipts (+)" value={String(inspectedRecon.receipts)} mono />
              <KvRow label="Customer returns (+)" value={String(inspectedRecon.returns)} mono />
              <KvRow label="Transfers in (+)" value={String(inspectedRecon.transfersIn)} mono />
              <KvRow label="Transfers out (−)" value={String(inspectedRecon.transfersOut)} mono />
              <KvRow label="Adjustments (+/−)" value={String(inspectedRecon.adjustments)} mono />
              <KvRow label="Dispatched (−)" value={String(inspectedRecon.dispatched)} mono />
              <KvRow label="Delivered (−)" value={String(inspectedRecon.delivered)} mono />
              <KvRow
                label="Computed On Hand"
                value={`${inspectedRecon.onHand}${inspectedStock ? ` (Server ${inspectedStock.onHand})` : ''}`}
                mono
                valueColor={Colors.primary}
              />
              <KvRow label="Reserved (−)" value={String(inspectedRecon.reserved)} mono />
              <KvRow label="Computed Available" value={String(inspectedRecon.available)} mono />
              <KvRow
                label="Pending unposted entries"
                value={`+${inspectedRecon.pendingIn} / −${inspectedRecon.pendingOut}`}
                mono
                last
              />
            </V101Card>
          ) : null}

          <Text style={styles.secHdr}>Movements in calculation ({inspectedRecon?.entries.length || 0})</Text>
          {(inspectedRecon?.entries || []).slice(0, 25).map((e, idx) => (
            <View key={`${e.movementId}-${idx}`} style={styles.snRow}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={styles.mono}>
                  {e.code || e.movementId.slice(0, 10)} · {e.type.toUpperCase()}
                </Text>
                <TagPill label={`${e.deltaOnHand >= 0 ? '+' : ''}${e.deltaOnHand} (${e.status})`} tone={pillTone(e.status)} />
              </View>
              {e.serialNumbers.length > 0 ? (
                <Text style={styles.sub}>Serials: {e.serialNumbers.join(', ')}</Text>
              ) : null}
            </View>
          ))}
          <PrimaryButton label="Close" onPress={() => setInspectItemId(null)} style={{ marginTop: 14, marginBottom: 14 }} />
        </ScrollView>
      </Modal>

      {/* Serial Number Lifecycle History Modal */}
      <Modal visible={Boolean(inspectSerial)} transparent animationType="slide" onRequestClose={() => setInspectSerial(null)}>
        <Pressable style={styles.backdrop} onPress={() => setInspectSerial(null)} />
        <ScrollView style={[styles.sheet, { maxHeight: '85%' }]}>
          <Text style={styles.sheetTitle}>Serial {inspectSerial}</Text>
          {serialHistoryQ.isLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={Colors.primary} />
            </View>
          ) : serialHistoryQ.data?.data && serialHistoryQ.data.data.length > 0 ? (
            (() => {
              const histMoves = serialHistoryQ.data.data;
              const currentSn = (serialsQ.data?.data || []).find(x => x.serialNumber === inspectSerial);
              const firstLineItemId = histMoves[0]?.lines?.find(l =>
                (l.serialNumbers || []).some(s => s.toUpperCase() === String(inspectSerial).toUpperCase()),
              )?.itemId;
              const itemIdRef = currentSn?.itemId || firstLineItemId || '';
              const loc = currentSn?.location || '';
              const locDisplay = loc
                ? loc.startsWith('customer:')
                  ? leadById.get(loc.slice('customer:'.length))?.companyName || loc
                  : loc === 'transit'
                    ? 'In transit'
                    : whById.get(loc)?.name || loc
                : 'See latest movement below';
              return (
                <>
                  <Text style={styles.sub}>Item: {itemById.get(itemIdRef)?.name || itemIdRef || 'Serial item'}</Text>
                  <Text style={styles.snWhere}>Current location: {locDisplay}</Text>
                  {histMoves.map(m => (
                    <View key={m.id} style={styles.snRow}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={styles.mono}>
                          {m.code || m.id.slice(0, 10)} · {m.type.toUpperCase()}
                        </Text>
                        <TagPill label={m.status} tone={pillTone(m.status)} />
                      </View>
                      <Text style={styles.sub}>
                        {m.warehouseId ? whById.get(m.warehouseId)?.name || m.warehouseId : ''}
                        {m.destinationWarehouseId
                          ? `${whById.get(m.sourceWarehouseId || '')?.name || m.sourceWarehouseId || ''} → ${whById.get(m.destinationWarehouseId)?.name || m.destinationWarehouseId}`
                          : ''}
                        {m.leadId ? `Customer: ${leadById.get(m.leadId)?.companyName || m.leadId}` : ''}
                      </Text>
                    </View>
                  ))}
                </>
              );
            })()
          ) : (
            <Text style={styles.sub}>No movement history found for this serial number.</Text>
          )}
          <PrimaryButton label="Close" onPress={() => setInspectSerial(null)} style={{ marginTop: 14, marginBottom: 14 }} />
        </ScrollView>
      </Modal>

      <PickerSheet
        visible={actPicker === 'wh' || actPicker === 'dest'}
        title="Select warehouse"
        options={warehouses.map(w => ({ value: w.id, label: w.name, sub: w.code }))}
        selected={actPicker === 'dest' ? actDestWhId : actWhId}
        onSelect={v => {
          if (actPicker === 'dest') {
            setActDestWhId(v);
          } else {
            setActWhId(v);
            setActPickedSerials([]);
          }
        }}
        onClose={() => setActPicker(null)}
      />
      <PickerSheet
        visible={actPicker === 'vendor'}
        title="Select vendor"
        options={(lookups?.vendors || []).map(v => ({ value: v.id, label: v.name }))}
        selected={actVendorId}
        onSelect={setActVendorId}
        onClose={() => setActPicker(null)}
      />
      <PickerSheet
        visible={actPicker === 'item'}
        title="Select item"
        options={items.map(i => ({ value: i.id, label: i.name, sub: i.serialTracked ? 'Serial tracked' : i.hsnCode ? `HSN ${i.hsnCode}` : undefined }))}
        selected={actItemId}
        onSelect={v => {
          setActItemId(v);
          setActPickedSerials([]);
          setActSerialsRaw('');
        }}
        onClose={() => setActPicker(null)}
      />
    </View>
  );
}

// ─── 2. Deliveries & Movements Screen ─────────────────────────────────────────

export function ServerDeliveriesScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const canApprove = canManageTeam(roleKey) || hasModuleAccess(permissions, roleKey, 'inventory', 'approve');

  const [filter, setFilter] = useState<'action' | 'transit' | 'done'>('action');
  const [whFilter, setWhFilter] = useState<string>('ALL');
  const [moveSearch, setMoveSearch] = useState('');
  const [rejectMove, setRejectMove] = useState<ServerInventoryMovement | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [returnMove, setReturnMove] = useState<ServerInventoryMovement | null>(null);
  const [returnWhId, setReturnWhId] = useState('');
  const [returnWhPicker, setReturnWhPicker] = useState(false);
  const [returnQtys, setReturnQtys] = useState<Record<string, string>>({});
  const [returnSerials, setReturnSerials] = useState<Record<string, string[]>>({});
  const [returnReason, setReturnReason] = useState('');
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [custLeadId, setCustLeadId] = useState('');
  const [custLeadPicker, setCustLeadPicker] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const lookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const ledgerQ = useQuery({
    queryKey: ['inventory', 'ledger'],
    queryFn: ({ signal }) => listInventoryLedger({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user),
  });
  const custStockQ = useQuery({
    queryKey: ['inventory', 'customer-stock', custLeadId],
    queryFn: ({ signal }) => getCustomerStock(custLeadId, undefined, signal),
    enabled: Boolean(user && custModalOpen && custLeadId),
  });

  const lookups = lookupsQ.data;
  const moves = ledgerQ.data?.data || [];
  const warehouses = lookups?.warehouses || [];
  const itemById = useMemo(() => new Map((lookups?.items || []).map(i => [i.id, i])), [lookups?.items]);
  const whById = useMemo(() => new Map(warehouses.map(w => [w.id, w])), [warehouses]);
  const leadById = useMemo(() => new Map((lookups?.leads || []).map(l => [l.id, l])), [lookups?.leads]);
  const vendorById = useMemo(() => new Map((lookups?.vendors || []).map(v => [v.id, v])), [lookups?.vendors]);

  const list = moves.filter(m => {
    if (whFilter !== 'ALL') {
      const matchesWh =
        m.warehouseId === whFilter ||
        m.sourceWarehouseId === whFilter ||
        m.destinationWarehouseId === whFilter;
      if (!matchesWh) return false;
    }
    const q = moveSearch.trim().toLowerCase();
    if (q) {
      const itemNames = (m.lines || [])
        .map(l => `${itemById.get(l.itemId)?.name || l.itemId} ${(l.serialNumbers || []).join(' ')}`)
        .join(' ');
      const hay = `${m.code || m.id} ${m.challanNumber || ''} ${m.type} ${m.purpose || ''} ${m.reason || ''} ${m.notes || ''} ${itemNames}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filter === 'action') return m.status === 'requested' || m.status === 'pending' || m.status === 'approved';
    if (filter === 'transit') return m.status === 'dispatched';
    return m.status === 'delivered' || m.status === 'posted' || m.status === 'rejected' || m.status === 'cancelled';
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['inventory'] });
    await queryClient.invalidateQueries({ queryKey: ['today'] });
  };

  function partyOf(m: ServerInventoryMovement) {
    if (m.leadId) return leadById.get(m.leadId)?.companyName || m.leadId;
    if (m.vendorId) return vendorById.get(m.vendorId)?.name || m.vendorId;
    if (m.destinationWarehouseId) {
      return `${whById.get(m.sourceWarehouseId || '')?.name || 'Source'} -> ${whById.get(m.destinationWarehouseId)?.name || 'Dest'}`;
    }
    return whById.get(m.warehouseId || '')?.name || m.type.toUpperCase();
  }

  return (
    <View style={styles.root}>
      <V101Header
        title="Deliveries & movements"
        showBack
        showBell={false}
        rightText="Customer stock"
        onRightText={() => {
          if (!custLeadId && lookups?.leads?.[0]) setCustLeadId(lookups.leads[0].id);
          setCustModalOpen(true);
        }}
      />
      <View style={styles.top}>
        <Text style={styles.explainer}>
          Warehouse issues, customer dispatches, POD signatures &amp; Manager/Admin approvals.
        </Text>
        <SegmentedTabs
          small
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'action', label: 'To approve / ship' },
            { key: 'transit', label: 'In transit' },
            { key: 'done', label: 'History' },
          ]}
        />
        <View style={{ marginTop: 8 }}>
          <SearchBar value={moveSearch} onChangeText={setMoveSearch} placeholder="Search challan, customer, item or serial…" />
        </View>
        {warehouses.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 8 }}>
            <FilterChip label="All warehouses" active={whFilter === 'ALL'} onPress={() => setWhFilter('ALL')} />
            {warehouses.map(w => (
              <FilterChip key={w.id} label={w.name} active={whFilter === w.id} onPress={() => setWhFilter(w.id)} />
            ))}
            {whFilter !== 'ALL' || moveSearch.trim() ? (
              <FilterChip
                label="Clear"
                onPress={() => {
                  setWhFilter('ALL');
                  setMoveSearch('');
                }}
              />
            ) : null}
          </ScrollView>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 40 }]}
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
        {ledgerQ.isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : list.length === 0 ? (
          <V101Card>
            <Text style={styles.itemName}>No movements in this view</Text>
          </V101Card>
        ) : (
          list.map(m => (
            <V101Card key={m.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.mono}>
                  {[m.code || m.id.slice(0, 10), m.type.toUpperCase(), m.challanNumber].filter(Boolean).join(' · ')}
                </Text>
                <TagPill label={m.status} tone={pillTone(m.status)} />
              </View>
              <Text style={styles.party}>{partyOf(m)}</Text>
              <Text style={styles.sub}>{m.purpose || m.reason || m.notes || 'Stock movement'}</Text>

              <View style={styles.linesBox}>
                {m.lines.map((l, idx) => (
                  <Text key={idx} style={styles.lineItem}>
                    • {l.quantity} × {itemById.get(l.itemId)?.name || l.itemId}
                    {l.serialNumbers?.length ? ` [${l.serialNumbers.join(', ')}]` : ''}
                  </Text>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                {canApprove && (m.status === 'requested' || m.status === 'pending') ? (
                  <>
                    <PrimaryButton
                      small
                      label="Approve"
                      onPress={async () => {
                        try {
                          await approveInventoryMovement(m.id, m.version);
                          await invalidate();
                          Alert.alert('Approved', 'Movement approved.');
                        } catch (err) {
                          Alert.alert('Failed', errorMessage(err));
                        }
                      }}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton small variant="danger" label="Reject" onPress={() => setRejectMove(m)} />
                  </>
                ) : null}

                {canApprove && m.type === 'issue' && m.status === 'approved' ? (
                  <PrimaryButton
                    small
                    label="Dispatch & make DC"
                    onPress={() => router.push({ pathname: '/(app)/inventory/dispatch', params: { id: m.id } } as never)}
                    style={{ flex: 1 }}
                  />
                ) : null}

                {m.status === 'dispatched' ? (
                  <>
                    <PrimaryButton
                      small
                      variant="outline"
                      label="DC PDF"
                      onPress={() =>
                        exportTables(
                          [
                            {
                              title: `Delivery Challan ${m.challanNumber || m.id}`,
                              columns: ['Customer', 'Vehicle', 'Driver', 'Item', 'Qty'],
                              rows: m.lines.map(l => [
                                partyOf(m),
                                m.dispatch?.vehicleNumber || '',
                                m.dispatch?.driverName || '',
                                itemById.get(l.itemId)?.name || l.itemId,
                                l.quantity,
                              ]),
                            },
                          ],
                          'pdf',
                        )
                      }
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      label="Proof of delivery"
                      onPress={() => router.push({ pathname: '/(app)/inventory/pod', params: { id: m.id } } as never)}
                      style={{ flex: 1 }}
                    />
                  </>
                ) : null}

                {m.type === 'issue' && m.status === 'delivered' ? (
                  <PrimaryButton
                    small
                    variant="outline"
                    label="Log return"
                    onPress={() => {
                      setReturnReason('');
                      setReturnWhId(m.warehouseId || warehouses[0]?.id || '');
                      const initQtys: Record<string, string> = {};
                      const initSns: Record<string, string[]> = {};
                      m.lines.forEach((l, li) => {
                        initQtys[String(li)] = String(l.quantity);
                        initSns[String(li)] = [...(l.serialNumbers || [])];
                      });
                      setReturnQtys(initQtys);
                      setReturnSerials(initSns);
                      setReturnMove(m);
                    }}
                  />
                ) : null}

                {['requested', 'pending', 'approved'].includes(m.status) &&
                (m.createdBy === user?.id || canApprove) ? (
                  <PrimaryButton
                    small
                    variant="ghost"
                    label="Cancel"
                    onPress={async () => {
                      try {
                        await cancelInventoryMovement(m.id, m.version, 'Cancelled from mobile');
                        await invalidate();
                      } catch (err) {
                        Alert.alert('Failed', errorMessage(err));
                      }
                    }}
                  />
                ) : null}
              </View>

              {m.proofOfDelivery ? (
                <Text style={styles.podLine}>
                  ✓ Delivered to {m.proofOfDelivery.receiverName || 'Receiver'}
                </Text>
              ) : null}
              {m.rejectionReason ? <Text style={styles.rejLine}>Rejected: {m.rejectionReason}</Text> : null}
            </V101Card>
          ))
        )}
      </ScrollView>

      <Modal visible={Boolean(rejectMove)} transparent animationType="slide" onRequestClose={() => setRejectMove(null)}>
        <Pressable style={styles.backdrop} onPress={() => setRejectMove(null)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Reject movement</Text>
          <TextInput style={styles.input} value={rejectReason} onChangeText={setRejectReason} placeholder="Reason shown to requester *" />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton variant="outline" label="Cancel" onPress={() => setRejectMove(null)} style={{ flex: 1 }} />
            <PrimaryButton
              variant="danger"
              label="Reject"
              onPress={async () => {
                if (!rejectMove || !rejectReason.trim()) {
                  Alert.alert('Required', 'Enter a rejection reason.');
                  return;
                }
                try {
                  await rejectInventoryMovement(rejectMove.id, rejectReason, rejectMove.version);
                  setRejectMove(null);
                  setRejectReason('');
                  await invalidate();
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                }
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(returnMove)} transparent animationType="slide" onRequestClose={() => setReturnMove(null)}>
        <Pressable style={styles.backdrop} onPress={() => setReturnMove(null)} />
        <ScrollView style={[styles.sheet, { maxHeight: '88%' }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.sheetTitle}>Return delivered material</Text>
          <Text style={styles.lbl}>Return into warehouse *</Text>
          <Pressable style={styles.selectBox} onPress={() => setReturnWhPicker(true)}>
            <Text style={styles.selectTxt}>{whById.get(returnWhId)?.name || 'Select destination warehouse…'}</Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>

          {(returnMove?.lines || []).map((l, idx) => {
            const it = itemById.get(l.itemId);
            const chosenSns = returnSerials[String(idx)] || [];
            const qtyVal = returnQtys[String(idx)] ?? String(l.quantity);
            return (
              <V101Card key={idx} style={{ marginTop: 10 }}>
                <Text style={styles.itemName}>{it?.name || l.itemId}</Text>
                <Text style={styles.sub}>Delivered qty: {l.quantity}</Text>
                <Text style={styles.lbl}>Return qty</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={qtyVal}
                  onChangeText={val => setReturnQtys(cur => ({ ...cur, [String(idx)]: val }))}
                />
                {l.serialNumbers && l.serialNumbers.length > 0 ? (
                  <>
                    <Text style={styles.lbl}>
                      Returned serials ({chosenSns.length}/{Number(qtyVal) || 0})
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {l.serialNumbers.map(sn => {
                        const on = chosenSns.includes(sn);
                        return (
                          <FilterChip
                            key={sn}
                            label={sn}
                            active={on}
                            onPress={() =>
                              setReturnSerials(cur => ({
                                ...cur,
                                [String(idx)]: on ? chosenSns.filter(x => x !== sn) : [...chosenSns, sn],
                              }))
                            }
                          />
                        );
                      })}
                    </View>
                  </>
                ) : null}
              </V101Card>
            );
          })}

          <Text style={styles.lbl}>Reason for return *</Text>
          <TextInput style={styles.input} value={returnReason} onChangeText={setReturnReason} placeholder="Reason for return…" />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 16 }}>
            <PrimaryButton variant="outline" label="Cancel" onPress={() => setReturnMove(null)} style={{ flex: 1 }} />
            <PrimaryButton
              label="Submit return"
              onPress={async () => {
                if (!returnMove) return;
                const wh = returnWhId || returnMove.warehouseId || lookups?.warehouses[0]?.id;
                if (!wh) {
                  Alert.alert('Missing warehouse', 'Select a warehouse for return.');
                  return;
                }
                const outLines: Array<{ itemId: string; quantity: number; serialNumbers?: string[] }> = [];
                for (let idx = 0; idx < returnMove.lines.length; idx++) {
                  const l = returnMove.lines[idx];
                  const rq = Number(returnQtys[String(idx)] || '0');
                  if (!(rq > 0)) continue;
                  if (rq > Number(l.quantity)) {
                    Alert.alert('Invalid quantity', `${itemById.get(l.itemId)?.name || l.itemId} return qty exceeds delivered qty.`);
                    return;
                  }
                  const sns = returnSerials[String(idx)] || [];
                  const it = itemById.get(l.itemId);
                  if (it?.serialTracked || (l.serialNumbers && l.serialNumbers.length > 0)) {
                    const err = validateSerialNumbersForLine({
                      serialTracked: true,
                      quantity: rq,
                      serials: sns,
                      availableSourceSerials: l.serialNumbers,
                      requireFromSource: Boolean(l.serialNumbers?.length),
                    });
                    if (err) {
                      Alert.alert('Serial check', `${it?.name || l.itemId}: ${err}`);
                      return;
                    }
                  }
                  outLines.push({
                    itemId: l.itemId,
                    quantity: rq,
                    serialNumbers: sns.length > 0 ? sns : undefined,
                  });
                }
                if (outLines.length === 0) {
                  Alert.alert('Required', 'Enter return quantity > 0 on at least one item.');
                  return;
                }
                try {
                  await createMaterialReturn({
                    issueId: returnMove.id,
                    warehouseId: wh,
                    lines: outLines,
                    reason: returnReason.trim() || 'Returned from customer site',
                  });
                  setReturnMove(null);
                  await invalidate();
                  Alert.alert('Return recorded', 'Material return submitted.');
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                }
              }}
              style={{ flex: 1 }}
            />
          </View>
        </ScrollView>
      </Modal>

      <Modal visible={custModalOpen} transparent animationType="slide" onRequestClose={() => setCustModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setCustModalOpen(false)} />
        <ScrollView style={[styles.sheet, { maxHeight: '85%' }]}>
          <Text style={styles.sheetTitle}>Customer delivered stock</Text>
          <Pressable style={styles.selectBox} onPress={() => setCustLeadPicker(true)}>
            <Text style={styles.selectTxt}>{leadById.get(custLeadId)?.companyName || 'Select customer…'}</Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>
          <View style={{ marginTop: 10 }}>
            {custStockQ.isLoading ? (
              <ActivityIndicator color={Colors.primary} />
            ) : (custStockQ.data?.data || []).length === 0 ? (
              <Text style={styles.sub}>No delivered stock at this customer yet.</Text>
            ) : (
              (custStockQ.data?.data || []).map((row, idx) => (
                <V101Card key={`${row.itemId}-${idx}`}>
                  <Text style={styles.itemName}>{itemById.get(row.itemId)?.name || row.itemId}</Text>
                  <KvRow label="Net delivered qty" value={String(row.quantity)} mono />
                  <KvRow
                    label="Active serials"
                    value={row.serialNumbers?.length ? row.serialNumbers.join(', ') : 'None'}
                    last
                  />
                </V101Card>
              ))
            )}
          </View>
          <PrimaryButton label="Close" onPress={() => setCustModalOpen(false)} style={{ marginTop: 12, marginBottom: 14 }} />
        </ScrollView>
      </Modal>

      <PickerSheet
        visible={returnWhPicker}
        title="Return to warehouse"
        options={warehouses.map(w => ({ value: w.id, label: w.name, sub: w.code }))}
        selected={returnWhId}
        onSelect={setReturnWhId}
        onClose={() => setReturnWhPicker(false)}
      />
      <PickerSheet
        visible={custLeadPicker}
        title="Select customer"
        options={(lookups?.leads || []).map(l => ({ value: l.id, label: l.companyName, sub: l.code || undefined }))}
        selected={custLeadId}
        onSelect={setCustLeadId}
        onClose={() => setCustLeadPicker(false)}
      />
    </View>
  );
}

// ─── 3. Material Request Screen ───────────────────────────────────────────────

export function ServerMaterialRequestScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const canApprove = canManageTeam(roleKey);

  const lookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const lookups = lookupsQ.data;
  const leads = lookups?.leads || [];
  const warehouses = lookups?.warehouses || [];
  const items = lookups?.items || [];

  const [leadId, setLeadId] = useState('');
  const [whId, setWhId] = useState('');
  const [purpose, setPurpose] = useState(PURPOSES[0]);
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Array<{ itemId: string; qty: string }>>([{ itemId: '', qty: '1' }]);
  const [sheet, setSheet] = useState<{ kind: 'lead' | 'item'; idx?: number } | null>(null);
  const [saving, setSaving] = useState(false);

  const stockQ = useQuery({
    queryKey: ['inventory', 'stock', whId],
    queryFn: ({ signal }) => getInventoryStock({ warehouseId: whId || undefined }, signal),
    enabled: Boolean(user && whId),
  });
  const availByItem = useMemo(
    () => new Map((stockQ.data?.data || []).map(s => [s.itemId, s.available])),
    [stockQ.data?.data],
  );

  useEffect(() => {
    if (!leadId && leads[0]) setLeadId(leads[0].id);
    if (!whId && warehouses[0]) setWhId(warehouses[0].id);
    if (!lines[0]?.itemId && items[0]) setLines([{ itemId: items[0].id, qty: '1' }]);
  }, [leads, warehouses, items, leadId, whId, lines]);

  const handleSend = async () => {
    const valid = lines
      .filter(l => l.itemId && Number(l.qty) > 0)
      .map(l => ({ itemId: l.itemId, quantity: Number(l.qty) }));
    if (!leadId || !whId || valid.length === 0) {
      Alert.alert('Missing fields', 'Select customer, warehouse, and at least one item.');
      return;
    }
    setSaving(true);
    try {
      const res = await createMaterialRequest({
        warehouseId: whId,
        leadId,
        purpose,
        lines: valid,
        notes: note.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      await queryClient.invalidateQueries({ queryKey: ['today'] });
      Alert.alert(
        res.data.status === 'approved' ? 'Approved & reserved' : 'Request sent',
        `Request saved (${res.data.status}).`,
      );
      router.back();
    } catch (err) {
      Alert.alert('Unable to create request', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <V101Header title="Request material" showBack showBell={false} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
        <Text style={styles.sub}>
          {canApprove
            ? 'Manager / Admin request — approved and reserved immediately.'
            : 'Sent to Manager / Admin for approval before store dispatch.'}
        </Text>

        <Text style={styles.lbl}>Customer *</Text>
        <Pressable style={styles.selectBox} onPress={() => setSheet({ kind: 'lead' })}>
          <Text style={styles.selectTxt} numberOfLines={1}>
            {leads.find(l => l.id === leadId)?.companyName || 'Pick customer…'}
          </Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <Text style={styles.lbl}>From warehouse *</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {warehouses.map(w => (
            <FilterChip key={w.id} label={w.name} active={whId === w.id} onPress={() => setWhId(w.id)} />
          ))}
        </View>

        <Text style={styles.lbl}>Purpose</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {PURPOSES.map(p => (
            <FilterChip key={p} label={p} active={purpose === p} onPress={() => setPurpose(p)} />
          ))}
        </View>

        <Text style={styles.lbl}>Items</Text>
        {lines.map((l, idx) => (
          <V101Card key={idx}>
            <Pressable style={styles.selectBox} onPress={() => setSheet({ kind: 'item', idx })}>
              <Text style={styles.selectTxt} numberOfLines={2}>
                {items.find(i => i.id === l.itemId)?.name || 'Select item…'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>
            <Text style={styles.avail}>Free in warehouse: {availByItem.get(l.itemId) || '0'}</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={l.qty}
              onChangeText={v => setLines(cur => cur.map((x, k) => (k === idx ? { ...x, qty: v } : x)))}
              placeholder="Quantity"
            />
          </V101Card>
        ))}

        <PrimaryButton
          small
          variant="outline"
          icon="plus"
          label="Add another item"
          onPress={() => setLines(cur => [...cur, { itemId: items[1]?.id || items[0]?.id || '', qty: '1' }])}
        />

        <Text style={styles.lbl}>Note</Text>
        <TextInput
          style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
          multiline
          value={note}
          onChangeText={setNote}
          placeholder="Site readiness, delivery window…"
        />

        <PrimaryButton
          label={saving ? 'Sending…' : 'Send request'}
          icon="send"
          disabled={saving}
          onPress={handleSend}
          style={{ marginTop: 18 }}
        />
      </ScrollView>

      <PickerSheet
        visible={sheet?.kind === 'lead'}
        title="Pick customer"
        options={leads.map(l => ({ value: l.id, label: l.companyName, sub: l.city || l.code || undefined }))}
        selected={leadId}
        onSelect={setLeadId}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet?.kind === 'item'}
        title="Pick item"
        options={items.map(i => ({ value: i.id, label: i.name, sub: `Free ${availByItem.get(i.id) || '0'}` }))}
        selected={sheet?.idx != null ? lines[sheet.idx]?.itemId || '' : ''}
        onSelect={v => {
          if (sheet?.idx == null) return;
          setLines(cur => cur.map((x, k) => (k === sheet.idx ? { ...x, itemId: v } : x)));
        }}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

// ─── 4. Dispatch & DC Screen ──────────────────────────────────────────────────

export function ServerDispatchScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';

  const lookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const moveQ = useQuery({
    queryKey: ['inventory', 'movement', id || 'approved'],
    queryFn: async ({ signal }) => {
      if (id) {
        const res = await getInventoryMovement(id, signal);
        return res.data;
      }
      const list = await listInventoryLedger({ status: 'approved' }, signal);
      return (list.data || []).find(m => m.type === 'issue') || null;
    },
    enabled: Boolean(user),
  });

  const move = moveQ.data;
  const serialsQ = useQuery({
    queryKey: ['inventory', 'serials-dispatch', move?.warehouseId],
    queryFn: ({ signal }) => getInventorySerials({ warehouseId: move?.warehouseId || undefined }, signal),
    enabled: Boolean(move?.warehouseId),
  });

  const [veh, setVeh] = useState('');
  const [drv, setDrv] = useState('');
  const [ph, setPh] = useState('');
  const [ewb, setEwb] = useState('');
  const [pickedSn, setPickedSn] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);

  if (moveQ.isLoading) {
    return (
      <View style={styles.root}>
        <V101Header title="Dispatch" showBack showBell={false} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </View>
    );
  }

  if (!move) {
    return (
      <View style={styles.root}>
        <V101Header title="Dispatch" showBack showBell={false} />
        <Text style={{ padding: 20, fontFamily: FontFamily.regular, color: Colors.textMuted }}>
          No approved shipment ready to dispatch.
        </Text>
      </View>
    );
  }

  const lookups = lookupsQ.data;
  const party = lookups?.leads.find(l => l.id === move.leadId)?.companyName || move.leadId || 'Customer';
  const whName = lookups?.warehouses.find(w => w.id === move.warehouseId)?.name || move.warehouseId || '';
  const availSerials = serialsQ.data?.data || [];

  const handleDispatch = async () => {
    if (!veh.trim() || !drv.trim()) {
      Alert.alert('Required', 'Vehicle number and driver name are required.');
      return;
    }
    if (ewb.trim() && !/^\d{12}$/.test(ewb.trim())) {
      Alert.alert('Invalid e-way bill', 'E-way bill number must be exactly 12 digits.');
      return;
    }
    for (let idx = 0; idx < move.lines.length; idx++) {
      const l = move.lines[idx];
      const itemObj = lookups?.items.find(i => i.id === l.itemId);
      const serialsForItem = availSerials.filter(s => s.itemId === l.itemId).map(s => s.serialNumber);
      const chosen = pickedSn[String(idx)] || [];
      if (itemObj?.serialTracked || serialsForItem.length > 0) {
        const errMsg = validateSerialNumbersForLine({
          serialTracked: Boolean(itemObj?.serialTracked || serialsForItem.length > 0),
          quantity: Number(l.quantity),
          serials: chosen,
          availableSourceSerials: serialsForItem,
          requireFromSource: true,
        });
        if (errMsg) {
          Alert.alert('Serial selection required', `${itemObj?.name || l.itemId}: ${errMsg}`);
          return;
        }
      }
    }
    setSaving(true);
    try {
      const res = await dispatchInventoryMovement(move.id, {
        vehicleNumber: veh.trim().toUpperCase(),
        driverName: drv.trim(),
        driverPhone: ph.trim() || undefined,
        ewayBillNumber: ewb.trim() || undefined,
        serialSelections: Object.keys(pickedSn).length > 0 ? pickedSn : undefined,
        version: move.version,
      });
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      Alert.alert('DC issued', `${res.data.challanNumber || 'Challan'} issued · in transit.`);
      router.back();
    } catch (err) {
      Alert.alert('Dispatch failed', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <V101Header title="Dispatch" showBack showBell={false} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
        <Text style={styles.sub}>{move.code || move.id} · {party} · from {whName}</Text>

        <Text style={styles.lbl}>Vehicle number *</Text>
        <TextInput style={styles.input} value={veh} onChangeText={setVeh} autoCapitalize="characters" placeholder="TS08 UB 4417" />

        <Text style={styles.lbl}>Driver *</Text>
        <TextInput style={styles.input} value={drv} onChangeText={setDrv} placeholder="Driver full name" />

        <Text style={styles.lbl}>Driver phone</Text>
        <TextInput style={styles.input} keyboardType="phone-pad" value={ph} onChangeText={setPh} placeholder="+91…" />

        <Text style={styles.lbl}>E-way bill number (12 digits if value ≥ ₹50,000)</Text>
        <TextInput style={styles.input} keyboardType="numeric" value={ewb} onChangeText={setEwb} placeholder="12-digit e-way bill" />

        {move.lines.map((l, idx) => {
          const itemObj = lookups?.items.find(i => i.id === l.itemId);
          const serialsForItem = availSerials.filter(s => s.itemId === l.itemId);
          if (!itemObj?.serialTracked && serialsForItem.length === 0) return null;
          const chosen = pickedSn[String(idx)] || [];
          return (
            <V101Card key={idx} style={{ marginTop: 12 }}>
              <Text style={styles.lbl}>
                Pick {l.quantity} serial(s) · {itemObj?.name || l.itemId} ({chosen.length}/{l.quantity})
              </Text>
              {serialsForItem.length === 0 ? (
                <Text style={styles.rejLine}>No available serials at {whName || 'source warehouse'} — record GRN or Transfer first.</Text>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {serialsForItem.map(s => {
                    const on = chosen.includes(s.serialNumber);
                    return (
                      <FilterChip
                        key={s.serialNumber}
                        label={s.serialNumber}
                        active={on}
                        onPress={() =>
                          setPickedSn(cur => ({
                            ...cur,
                            [String(idx)]: on
                              ? chosen.filter(x => x !== s.serialNumber)
                              : [...chosen, s.serialNumber],
                          }))
                        }
                      />
                    );
                  })}
                </View>
              )}
            </V101Card>
          );
        })}

        <PrimaryButton
          label={saving ? 'Dispatching…' : 'Dispatch & make DC'}
          icon="send"
          disabled={saving}
          onPress={handleDispatch}
          style={{ marginTop: 18 }}
        />
      </ScrollView>
    </View>
  );
}

// ─── 5. Proof of Delivery (POD) Screen ────────────────────────────────────────

export function ServerPodScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';

  const lookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const moveQ = useQuery({
    queryKey: ['inventory', 'movement-pod', id || 'dispatched'],
    queryFn: async ({ signal }) => {
      if (id) {
        const res = await getInventoryMovement(id, signal);
        return res.data;
      }
      const list = await listInventoryLedger({ status: 'dispatched' }, signal);
      return list.data?.[0] || null;
    },
    enabled: Boolean(user),
  });

  const move = moveQ.data;
  const lookups = lookupsQ.data;
  const lead = move?.leadId ? lookups?.leads.find(l => l.id === move.leadId) : undefined;

  const [name, setName] = useState('');
  const [ph, setPh] = useState('');
  const [photoFileId, setPhotoFileId] = useState('');
  const [photoName, setPhotoName] = useState('');
  const [signatureFileId, setSignatureFileId] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (lead && !name) {
      setName(lead.contactName || '');
      setPh(lead.phone || '');
    }
  }, [lead, name]);

  if (moveQ.isLoading) {
    return (
      <View style={styles.root}>
        <V101Header title="Proof of delivery" showBack showBell={false} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </View>
    );
  }

  if (!move) {
    return (
      <View style={styles.root}>
        <V101Header title="Proof of delivery" showBack showBell={false} />
        <Text style={{ padding: 20, fontFamily: FontFamily.regular, color: Colors.textMuted }}>
          No dispatched challan found.
        </Text>
      </View>
    );
  }

  const handlePhoto = async () => {
    try {
      const Picker = await import('expo-image-picker');
      const res = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const up = await uploadUploadedFile({
        uri: asset.uri,
        name: asset.fileName || `pod_${move.id}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        purpose: 'pod-photo',
        entityType: 'inventory-movements',
        entityId: move.id,
      });
      setPhotoFileId(up.data.id);
      setPhotoName(up.data.originalName);
    } catch (err) {
      Alert.alert('Photo upload failed', errorMessage(err));
    }
  };

  const handleSignature = async () => {
    if (signatureFileId) {
      setSignatureFileId('');
      return;
    }
    try {
      const fs = await import('expo-file-system');
      const file = new fs.File(fs.Paths.cache, `pod_sig_${Date.now()}.svg`);
      file.create();
      file.write(
        `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="80"><text x="16" y="46" font-family="sans-serif" font-size="18">Signed by ${name.trim() || 'Receiver'}</text></svg>`,
      );
      const up = await uploadUploadedFile({
        uri: file.uri,
        name: `signature_${move.id}.svg`,
        mimeType: 'image/svg+xml',
        purpose: 'pod-signature',
        entityType: 'inventory-movements',
        entityId: move.id,
      });
      setSignatureFileId(up.data.id);
    } catch (err) {
      Alert.alert('Signature upload failed', errorMessage(err));
    }
  };

  const handleGps = async () => {
    try {
      const Location = await import('expo-location');
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('GPS denied', 'Allow location access to record delivery GPS.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      });
    } catch (err) {
      Alert.alert('GPS unavailable', errorMessage(err));
    }
  };

  const handleDeliver = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Receiver name is required.');
      return;
    }
    if (!photoFileId && !signatureFileId) {
      Alert.alert('Evidence required', 'Attach a delivery photo or capture receiver signature.');
      return;
    }
    setSaving(true);
    try {
      await deliverInventoryMovement(move.id, {
        receiverName: name.trim(),
        receiverPhone: ph.trim() || undefined,
        photoFileId: photoFileId || undefined,
        signatureFileId: signatureFileId || undefined,
        latitude: coords?.lat,
        longitude: coords?.lng,
        version: move.version,
      });
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      Alert.alert('Delivered', `${move.challanNumber || move.code || move.id} marked delivered.`);
      router.back();
    } catch (err) {
      Alert.alert('Unable to save delivery', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <V101Header title="Proof of delivery" showBack showBell={false} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
        <V101Card highlight>
          <Text style={styles.title}>{move.challanNumber || move.code || move.id} · {lead?.companyName || 'Delivery'}</Text>
          <Text style={styles.sub}>
            {move.lines
              .map(l => `${l.quantity} × ${lookups?.items.find(i => i.id === l.itemId)?.name || l.itemId}`)
              .join(', ')}
          </Text>
        </V101Card>

        <Text style={styles.lbl}>Received by *</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Site engineer / storekeeper name" />

        <Text style={styles.lbl}>Receiver phone</Text>
        <TextInput style={styles.input} keyboardType="phone-pad" value={ph} onChangeText={setPh} placeholder="+91…" />

        <Text style={styles.lbl}>Photo of goods at site</Text>
        <PrimaryButton
          small
          variant="outline"
          icon="camera"
          label={photoName ? `✓ ${photoName}` : 'Attach site photo'}
          onPress={handlePhoto}
        />

        <Text style={styles.lbl}>Receiver signature</Text>
        <Pressable style={[styles.sigBox, Boolean(signatureFileId) && styles.sigBoxOn]} onPress={handleSignature}>
          <Feather
            name={signatureFileId ? 'check-circle' : 'edit-3'}
            size={20}
            color={signatureFileId ? Colors.primary : Colors.textMuted}
          />
          <Text style={styles.sigTxt}>
            {signatureFileId ? 'Signature captured ✓ (tap to clear)' : 'Tap to capture receiver signature'}
          </Text>
        </Pressable>

        <Text style={styles.lbl}>GPS location</Text>
        <PrimaryButton
          small
          variant="outline"
          icon="map-pin"
          label={coords ? `${coords.lat}, ${coords.lng}` : 'Capture GPS fix at site'}
          onPress={handleGps}
        />

        <PrimaryButton
          label={saving ? 'Saving POD…' : 'Mark delivered'}
          icon="check"
          disabled={saving}
          onPress={handleDeliver}
          style={{ marginTop: 18 }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  top: { padding: 14, paddingBottom: 10, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  explainer: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, lineHeight: 16, marginBottom: 8 },
  content: { padding: 14, paddingBottom: 40 },
  loadingWrap: { padding: 40, alignItems: 'center', gap: 10 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text },
  emptySub: { fontFamily: FontFamily.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  secHdr: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, marginBottom: 8 },
  snRow: { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  mono: { fontFamily: FontFamily.monoMedium, fontSize: 12, color: Colors.primary },
  snItem: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text, marginTop: 1 },
  snWhere: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.blue, marginTop: 2 },
  itemName: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text, marginBottom: 4 },
  sub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  party: { fontFamily: FontFamily.bold, fontSize: 15, color: Colors.text, marginTop: 3 },
  linesBox: { marginTop: 8, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, padding: 8, gap: 2 },
  lineItem: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.textInk },
  podLine: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.primary, marginTop: 8 },
  rejLine: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.red, marginTop: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 10 },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 5 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 10, paddingVertical: 8, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  avail: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.primary, marginVertical: 6 },
  title: { fontFamily: FontFamily.bold, fontSize: 15, color: Colors.primary },
  sigBox: {
    height: 92,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sigBoxOn: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  sigTxt: { fontFamily: FontFamily.medium, fontSize: 12.5, color: Colors.textMuted },
});
