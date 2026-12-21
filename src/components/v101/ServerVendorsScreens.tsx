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
import { canEditMasters, hasModuleAccess } from '../../auth/roles';
import { Colors, FontFamily, Radius } from '../theme';
import { inr } from '../../lib/format';
import { ApiError } from '../../lib/api';
import { exportTables } from '../../lib/exportTables';
import { V101Header } from './V101Header';
import {
  BreadcrumbBar,
  CommunicationBar,
  FilterChip,
  FloatingFab,
  FoldableCard,
  KpiTile,
  KvRow,
  PrimaryButton,
  SearchBar,
  SegmentedTabs,
  SerifDisplay,
  TagPill,
  V101Card,
  openExternalPhone,
  openExternalWhatsApp,
} from './V101UI';
import { PickerSheet } from './V101Sheets';
import { createNote, listNotes } from '../../services/collaboration';
import { listAllItems, type ServerItem } from '../../services/inventory';
import {
  addVendorContact,
  addVendorDocument,
  addVendorQuote,
  compareQuotes,
  createPurchaseOrder,
  createVendor,
  getProcurementLookups,
  getVendor,
  getVendorBankDetails,
  getVendorPerformance,
  landedUnitPrice,
  listPurchaseOrders,
  listVendorContacts,
  listVendorDocuments,
  listVendorQuotes,
  listVendors,
  ratePurchaseOrder,
  taxPercentFromQuote,
  updateVendorBankDetails,
  updateVendorStatus,
  uploadUploadedFile,
  type ServerQuoteComparisonGroup,
  type ServerVendor,
  type ServerVendorQuote,
} from '../../services/procurement';

function vendorTone(status?: string | null): 'grn' | 'ter' | 'gld' {
  const s = String(status || 'Active').toLowerCase();
  if (s.includes('black')) return 'ter';
  if (s.includes('hold') || s.includes('pend')) return 'gld';
  return 'grn';
}

function vendorStatusLabel(status?: string | null): string {
  return String(status || 'Active');
}

function errorMessage(err: unknown, fallback = 'Please try again.'): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

// ─── 1. Vendors Index Screen ──────────────────────────────────────────────────

export function ServerVendorsIndexScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const canVendors = hasModuleAccess(permissions, roleKey, 'vendors');
  const canItems = hasModuleAccess(permissions, roleKey, 'items');
  const canPo = hasModuleAccess(permissions, roleKey, 'purchase-orders');

  const [tab, setTab] = useState<'items' | 'vendors' | 'compare'>('items');
  const [query, setQuery] = useState('');
  const [onlyMulti, setOnlyMulti] = useState(false);
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [pickerKind, setPickerKind] = useState<'cat' | 'status' | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const lookupsQ = useQuery({
    queryKey: ['procurement', 'lookups', roleKey],
    queryFn: ({ signal }) => getProcurementLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const vendorsQ = useQuery({
    queryKey: ['procurement', 'vendors'],
    queryFn: ({ signal }) => listVendors({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user && canVendors),
  });

  const itemsQ = useQuery({
    queryKey: ['procurement', 'items'],
    queryFn: ({ signal }) => listAllItems(signal),
    enabled: Boolean(user && canItems),
  });

  const posQ = useQuery({
    queryKey: ['procurement', 'purchase-orders'],
    queryFn: ({ signal }) => listPurchaseOrders({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user && canPo),
  });

  const vendors = vendorsQ.data?.data || [];
  const items = itemsQ.data || [];
  const itemIdsKey = useMemo(() => items.slice(0, 120).map(i => i.id).join(','), [items]);

  const quotesCompareQ = useQuery({
    queryKey: ['procurement', 'quotes-index', itemIdsKey, vendors.length],
    queryFn: async ({ signal }) => {
      const targetIds = items.slice(0, 120).map(i => i.id);
      if (targetIds.length > 0) {
        try {
          const res = await compareQuotes({ itemIds: targetIds });
          if (res.data && res.data.some(g => g.quotes.length > 0)) {
            return res.data;
          }
        } catch {
          // Fall back to fetching per vendor quotes
        }
      }
      const perVendor = await Promise.all(
        vendors.slice(0, 25).map(v => listVendorQuotes(v.id, {}, signal).catch(() => ({ data: [] as ServerVendorQuote[] }))),
      );
      const byItem = new Map<string, ServerVendorQuote[]>();
      for (const batch of perVendor) {
        for (const q of batch.data || []) {
          byItem.set(q.itemId, [...(byItem.get(q.itemId) || []), q]);
        }
      }
      return [...byItem.entries()].map(([itemId, qs]) => {
        const sorted = [...qs].sort((a, b) => Number(a.unitPrice) - Number(b.unitPrice));
        return {
          itemId,
          quotes: sorted,
          lowestQuoteId: sorted[0]?.id || null,
          basis: 'Unit price comparison',
        } satisfies ServerQuoteComparisonGroup;
      });
    },
    enabled: Boolean(user && canVendors && (items.length > 0 || vendors.length > 0)),
  });

  const lookups = lookupsQ.data;
  const vendorById = useMemo(() => new Map(vendors.map(v => [v.id, v])), [vendors]);
  const itemById = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const catById = useMemo(
    () => new Map((lookups?.vendorCategories || []).map(c => [c.id, c.name])),
    [lookups?.vendorCategories],
  );
  const payById = useMemo(
    () => new Map((lookups?.paymentTerms || []).map(p => [p.id, p.name])),
    [lookups?.paymentTerms],
  );

  const quotedGroups = useMemo(() => {
    const groups = (quotesCompareQ.data || []).filter(g => g.quotes.length > 0);
    const quoteCountByVendor = new Map<string, number>();
    for (const g of groups) {
      for (const q of g.quotes) {
        quoteCountByVendor.set(q.vendorId, (quoteCountByVendor.get(q.vendorId) || 0) + 1);
      }
    }
    return { groups, quoteCountByVendor };
  }, [quotesCompareQ.data]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return quotedGroups.groups.filter(g => {
      if (onlyMulti && g.quotes.length < 2) return false;
      const item = itemById.get(g.itemId);
      const itemName = item?.name || g.itemId;
      if (q) {
        const vendorNames = g.quotes.map(x => vendorById.get(x.vendorId)?.name || '').join(' ');
        if (!`${itemName} ${item?.hsnCode || ''} ${vendorNames}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [quotedGroups.groups, onlyMulti, query, itemById, vendorById]);

  const filteredVendors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendors.filter(v => {
      const st = vendorStatusLabel(v.statusId || v.status);
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (catFilter !== 'ALL' && !(v.categoryIds || []).includes(catFilter)) return false;
      if (q) {
        const cats = (v.categoryIds || []).map(id => catById.get(id) || id).join(' ');
        if (!`${v.name} ${v.code || ''} ${v.city || ''} ${v.gstin || ''} ${cats}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [vendors, statusFilter, catFilter, query, catById]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ['procurement'] });
    } finally {
      setRefreshing(false);
    }
  };

  if (!canVendors) {
    return (
      <View style={styles.root}>
        <V101Header title="Vendors" />
        <View style={styles.emptyWrap}>
          <Feather name="shield" size={28} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No vendor access</Text>
          <Text style={styles.emptySub}>Your current role permissions do not include Vendors & Quotes.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <V101Header
        title="Vendors"
        showSearch
        showFilter
        filterActive={catFilter !== 'ALL' || statusFilter !== 'ALL'}
        onFilter={() => setFilterSheetOpen(true)}
      />

      <View style={styles.topControls}>
        <SegmentedTabs
          value={tab}
          onChange={k => {
            if (k === 'compare') {
              router.push('/(app)/vendors/compare');
              return;
            }
            setTab(k);
          }}
          options={[
            { key: 'items', label: 'Items & quotes' },
            { key: 'vendors', label: 'Vendors' },
            { key: 'compare', label: 'Compare' },
          ]}
        />
        <View style={{ marginTop: 8 }}>
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder={tab === 'items' ? 'Search quoted items or vendors…' : 'Search vendors, category, city…'}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {vendorsQ.isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.countLine}>Loading live vendors & quotes…</Text>
          </View>
        ) : tab === 'items' ? (
          <>
            <View style={styles.kpiRow}>
              {[
                { v: vendors.length, l: 'Vendors' },
                { v: lookups?.vendorCategories.length ?? 0, l: 'Categories' },
                { v: quotedGroups.groups.filter(g => g.quotes.length >= 2).length, l: '2+ quotes' },
                { v: posQ.data?.data?.length ?? 0, l: 'POs' },
              ].map(k => (
                <View key={k.l} style={styles.kpiCell}>
                  <Text style={styles.kpiVal}>{k.v}</Text>
                  <Text style={styles.kpiLbl}>{k.l}</Text>
                </View>
              ))}
            </View>

            <View style={styles.filterRow}>
              <FilterChip label="Items with 2+ quotes" active={onlyMulti} onPress={() => setOnlyMulti(v => !v)} />
              <FilterChip label={`${items.length} Master items ›`} onPress={() => router.push('/(app)/items')} />
            </View>

            <Text style={styles.countLine}>Showing {filteredGroups.length} quoted items</Text>

            {filteredGroups.length === 0 ? (
              <V101Card>
                <Text style={styles.itemTitle}>No quotes recorded yet</Text>
                <Text style={styles.itemSub}>Add a vendor quotation or switch to the Vendors tab.</Text>
                <PrimaryButton
                  small
                  label="+ Add quotation"
                  style={{ marginTop: 10 }}
                  onPress={() => router.push('/(app)/vendors/quote')}
                />
              </V101Card>
            ) : (
              filteredGroups.map(group => {
                const item = itemById.get(group.itemId);
                const sortedQ = [...group.quotes].sort((a, b) => Number(a.unitPrice) - Number(b.unitPrice));
                const l1 = sortedQ[0];
                const l1Vendor = vendorById.get(l1.vendorId);
                const l1Price = Number(l1.unitPrice) || 0;
                const isMulti = sortedQ.length >= 2;
                const isOpen = Boolean(expanded[group.itemId]);

                return (
                  <V101Card key={group.itemId}>
                    <Pressable onPress={() => router.push({ pathname: '/(app)/items/[id]', params: { id: group.itemId } } as never)}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={styles.itemTitle}>{item?.name || group.itemId}</Text>
                        <Text style={styles.priceBig}>₹{inr(l1Price, 2)}</Text>
                      </View>
                      <Text style={styles.itemSub}>
                        {item?.hsnCode ? `HSN ${item.hsnCode}` : 'Quoted item'} · {sortedQ.length} quote{sortedQ.length === 1 ? '' : 's'}
                      </Text>
                    </Pressable>

                    {isMulti ? (
                      <Pressable
                        style={styles.compareBanner}
                        onPress={() => setExpanded(cur => ({ ...cur, [group.itemId]: !cur[group.itemId] }))}
                      >
                        <Text style={styles.compareBannerTxt}>
                          {isOpen ? '▲ Hide compare' : `${sortedQ.length} vendors — compare`}
                        </Text>
                        <Text style={styles.compareMeta}>L1 ₹{inr(l1Price, 2)}</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        style={styles.singleVendorRow}
                        onPress={() => router.push({ pathname: '/(app)/vendors/[id]', params: { id: l1.vendorId } } as never)}
                      >
                        <Text style={styles.vendorLink}>{l1Vendor?.name || l1.vendorId}</Text>
                        <Text style={styles.lineMeta}>
                          {l1.leadTimeDays ? `${l1.leadTimeDays} days` : 'Standard'} ·{' '}
                          {payById.get(l1.paymentTermId || '') || 'Standard terms'}
                          {l1.validUntil ? ` · valid ${l1.validUntil}` : ''}
                        </Text>
                      </Pressable>
                    )}

                    {isMulti && isOpen ? (
                      <View style={styles.quoteList}>
                        {sortedQ.map((q, qi) => {
                          const v = vendorById.get(q.vendorId);
                          const qp = Number(q.unitPrice) || 0;
                          const diff = qp - l1Price;
                          const pct = l1Price > 0 ? ((diff / l1Price) * 100).toFixed(1) : '0.0';
                          return (
                            <Pressable
                              key={q.id}
                              style={[styles.qRow, qi === 0 && styles.qRowL1]}
                              onPress={() => router.push({ pathname: '/(app)/vendors/[id]', params: { id: q.vendorId } } as never)}
                            >
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text style={styles.vendorLink}>{v?.name || q.vendorId}</Text>
                                <TagPill label={qi === 0 ? 'L1' : `+₹${inr(diff)} (+${pct}%)`} tone={qi === 0 ? 'grn' : 'gld'} />
                              </View>
                              <Text style={styles.qPriceLine}>
                                ₹{inr(qp, 2)} · {q.leadTimeDays ? `${q.leadTimeDays} days` : '—'} ·{' '}
                                {payById.get(q.paymentTermId || '') || 'Standard'}
                                {q.validUntil ? ` · valid ${q.validUntil}` : ''}
                              </Text>
                              <Text style={styles.lineMeta}>
                                {[v?.city, v?.gstin ? `GSTIN ${v.gstin}` : '', q.referenceNumber].filter(Boolean).join(' · ')}
                              </Text>
                            </Pressable>
                          );
                        })}
                        <PrimaryButton
                          small
                          variant="outline"
                          label="Open side-by-side compare"
                          onPress={() =>
                            router.push({ pathname: '/(app)/vendors/compare', params: { itemId: group.itemId } } as never)
                          }
                          style={{ marginTop: 8 }}
                        />
                      </View>
                    ) : null}
                  </V101Card>
                );
              })
            )}
          </>
        ) : (
          <>
            <Text style={styles.countLine}>Showing {filteredVendors.length} of {vendors.length} vendors</Text>
            {filteredVendors.map(v => {
              const catLabels = (v.categoryIds || []).map(id => catById.get(id) || id).filter(Boolean).join(', ');
              const stLabel = vendorStatusLabel(v.statusId || v.status);
              const quoteCount = quotedGroups.quoteCountByVendor.get(v.id) || 0;
              return (
                <Pressable
                  key={v.id}
                  style={({ pressed }) => [styles.vendorCard, pressed && { borderColor: Colors.primary }]}
                  onPress={() => router.push({ pathname: '/(app)/vendors/[id]', params: { id: v.id } } as never)}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={styles.itemTitle}>{v.name}</Text>
                    <TagPill label={stLabel} tone={vendorTone(stLabel)} />
                  </View>
                  <Text style={styles.itemSub}>{[catLabels, v.city].filter(Boolean).join(' · ') || 'Vendor'}</Text>
                  <View style={styles.vFoot}>
                    <Text style={styles.lineMeta}>
                      {v.leadTimeDays ? `Lead time ${v.leadTimeDays}d` : 'Standard lead'} ·{' '}
                      {payById.get(v.paymentTermId || '') || 'Standard terms'}
                    </Text>
                    <Text style={styles.itemsCount}>{quoteCount} quote{quoteCount === 1 ? '' : 's'}</Text>
                  </View>
                  <Text style={styles.gstLine}>
                    {[v.gstin ? `GSTIN ${v.gstin}` : '', v.code || v.id].filter(Boolean).join(' · ')}
                  </Text>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>

      <FloatingFab onPress={() => router.push('/(app)/vendors/new')} />

      <Modal visible={filterSheetOpen} transparent animationType="slide" onRequestClose={() => setFilterSheetOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setFilterSheetOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Vendors · filters & actions</Text>
          <Pressable style={styles.mRow} onPress={() => { setFilterSheetOpen(false); setPickerKind('cat'); }}>
            <Text style={styles.mLbl}>Category (BOQ head)</Text>
            <Text style={styles.mVal}>{catFilter === 'ALL' ? 'All' : catById.get(catFilter) || catFilter} ›</Text>
          </Pressable>
          <Pressable style={styles.mRow} onPress={() => { setFilterSheetOpen(false); setPickerKind('status'); }}>
            <Text style={styles.mLbl}>Status</Text>
            <Text style={styles.mVal}>{statusFilter === 'ALL' ? 'All statuses' : statusFilter} ›</Text>
          </Pressable>
          <Pressable
            style={styles.mRow}
            onPress={() => {
              setFilterSheetOpen(false);
              exportTables(
                [
                  {
                    title: 'Vendors Directory',
                    columns: ['Code', 'Name', 'City', 'GSTIN', 'Status', 'Payment Terms'],
                    rows: filteredVendors.map(v => [
                      v.code || v.id,
                      v.name,
                      v.city || '',
                      v.gstin || '',
                      vendorStatusLabel(v.statusId || v.status),
                      payById.get(v.paymentTermId || '') || '',
                    ]),
                  },
                ],
                'xlsx',
              );
            }}
          >
            <Text style={styles.mLbl}>Download Excel (.xlsx)</Text>
            <Feather name="download" size={16} color={Colors.primary} />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <PrimaryButton
              label="Reset"
              variant="outline"
              onPress={() => {
                setCatFilter('ALL');
                setStatusFilter('ALL');
                setOnlyMulti(false);
              }}
              style={{ flex: 1 }}
            />
            <PrimaryButton label="Apply" onPress={() => setFilterSheetOpen(false)} style={{ flex: 1 }} />
          </View>
        </View>
      </Modal>

      <PickerSheet
        visible={pickerKind === 'cat'}
        title="Category (BOQ head)"
        options={[
          { value: 'ALL', label: 'All categories' },
          ...(lookups?.vendorCategories || []).map(c => ({ value: c.id, label: c.name || c.code || c.id })),
        ]}
        selected={catFilter}
        onSelect={setCatFilter}
        onClose={() => setPickerKind(null)}
      />

      <PickerSheet
        visible={pickerKind === 'status'}
        title="Vendor status"
        options={[
          { value: 'ALL', label: 'All statuses' },
          { value: 'Active', label: 'Active' },
          { value: 'On Hold', label: 'On Hold' },
          { value: 'Blacklisted', label: 'Blacklisted' },
        ]}
        selected={statusFilter}
        onSelect={setStatusFilter}
        onClose={() => setPickerKind(null)}
      />
    </View>
  );
}

// ─── 2. Vendor Detail Screen ──────────────────────────────────────────────────

export function ServerVendorDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = canEditMasters(roleKey);
  const canPo = hasModuleAccess(permissions, roleKey, 'purchase-orders');

  const [refreshing, setRefreshing] = useState(false);
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poItemId, setPoItemId] = useState('');
  const [poQty, setPoQty] = useState('1');
  const [poLeadId, setPoLeadId] = useState('');
  const [poNotes, setPoNotes] = useState('');
  const [poPicker, setPoPicker] = useState<'item' | 'lead' | null>(null);

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusChoice, setStatusChoice] = useState<'Active' | 'On Hold' | 'Blacklisted'>('On Hold');
  const [statusReason, setStatusReason] = useState('');

  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cRole, setCRole] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');

  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [bHolder, setBHolder] = useState('');
  const [bBank, setBBank] = useState('');
  const [bAcct, setBAcct] = useState('');
  const [bIfsc, setBIfsc] = useState('');

  const [ratingPoId, setRatingPoId] = useState<string | null>(null);
  const [ratingVal, setRatingVal] = useState(5);
  const [ratingNote, setRatingNote] = useState('');

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteText, setNoteText] = useState('');

  const lookupsQ = useQuery({
    queryKey: ['procurement', 'lookups', roleKey],
    queryFn: ({ signal }) => getProcurementLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const itemsQ = useQuery({
    queryKey: ['procurement', 'items'],
    queryFn: ({ signal }) => listAllItems(signal),
    enabled: Boolean(user),
  });
  const vendorQ = useQuery({
    queryKey: ['procurement', 'vendor', id],
    queryFn: ({ signal }) => getVendor(id!, signal),
    enabled: Boolean(id),
  });
  const contactsQ = useQuery({
    queryKey: ['procurement', 'vendor-contacts', id],
    queryFn: ({ signal }) => listVendorContacts(id!, signal),
    enabled: Boolean(id),
  });
  const quotesQ = useQuery({
    queryKey: ['procurement', 'vendor-quotes', id],
    queryFn: ({ signal }) => listVendorQuotes(id!, {}, signal),
    enabled: Boolean(id),
  });
  const docsQ = useQuery({
    queryKey: ['procurement', 'vendor-docs', id],
    queryFn: ({ signal }) => listVendorDocuments(id!, signal),
    enabled: Boolean(id),
  });
  const perfQ = useQuery({
    queryKey: ['procurement', 'vendor-perf', id],
    queryFn: ({ signal }) => getVendorPerformance(id!, undefined, undefined, signal),
    enabled: Boolean(id),
  });
  const bankQ = useQuery({
    queryKey: ['procurement', 'vendor-bank', id, roleKey],
    queryFn: ({ signal }) => getVendorBankDetails(id!, roleKey, signal),
    enabled: Boolean(id && isAdmin),
  });
  const posQ = useQuery({
    queryKey: ['procurement', 'vendor-pos', id],
    queryFn: ({ signal }) => listPurchaseOrders({ vendorId: id! }, signal),
    enabled: Boolean(id && canPo),
  });
  const notesQ = useQuery({
    queryKey: ['procurement', 'vendor-notes', id],
    queryFn: ({ signal }) => listNotes('vendors', id!, 1, signal),
    enabled: Boolean(id),
  });

  const v = vendorQ.data?.data;
  const lookups = lookupsQ.data;
  const items = itemsQ.data || [];
  const quotes = quotesQ.data?.data || [];
  const contacts = contactsQ.data?.data || [];
  const docs = docsQ.data?.data || [];
  const perf = perfQ.data?.data;
  const pos = posQ.data?.data || [];
  const notes = notesQ.data?.data || [];

  useEffect(() => {
    if (!poItemId) {
      if (quotes[0]?.itemId) setPoItemId(quotes[0].itemId);
      else if (items[0]?.id) setPoItemId(items[0].id);
    }
  }, [quotes, items, poItemId]);

  const invalidateVendor = async () => {
    await queryClient.invalidateQueries({ queryKey: ['procurement'] });
  };

  if (vendorQ.isLoading || !v) {
    return (
      <View style={styles.root}>
        <V101Header title="Vendor" showBack showBell={false} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.countLine}>{vendorQ.isError ? 'Unable to load vendor.' : 'Loading vendor details…'}</Text>
        </View>
      </View>
    );
  }

  const vType = lookups?.vendorTypes.find(t => t.id === v.vendorTypeId)?.name || 'Vendor';
  const vCats = (v.categoryIds || []).map(cid => lookups?.vendorCategories.find(c => c.id === cid)?.name || cid).join(', ');
  const payTerm = lookups?.paymentTerms.find(p => p.id === v.paymentTermId)?.name || '—';
  const stateLabel = lookups?.states.find(s => s.id === v.stateId)?.name || '';
  const stLabel = vendorStatusLabel(v.statusId || v.status);
  const avgRating =
    perf?.ratings && perf.ratings.length > 0
      ? (perf.ratings.reduce((s, r) => s + Number(r.rating), 0) / perf.ratings.length).toFixed(1)
      : null;
  const primaryContact = contacts.find(c => c.primary) || contacts[0];
  const phone = primaryContact?.phone || v.phone || undefined;
  const email = primaryContact?.email || v.email || undefined;

  return (
    <View style={styles.root}>
      <V101Header title={`${v.code || v.id} · ${v.name.slice(0, 18)}`} showBack showBell={false} />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 40 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await invalidateVendor();
              setRefreshing(false);
            }}
            tintColor={Colors.primary}
          />
        }
      >
        <View style={styles.hero}>
          <BreadcrumbBar parts={['Vendors', v.code || v.name]} />
          <Text style={styles.eyebrow}>{vCats || 'Supplier'} · {vType}</Text>
          <SerifDisplay prefix={v.name} size={22} />
          <View style={styles.tagRow}>
            <TagPill label={stLabel} tone={vendorTone(stLabel)} />
            {v.city ? <TagPill label={v.city} tone="blue" /> : null}
            {avgRating ? <TagPill label={`★ ${avgRating} / 5`} tone="gld" /> : null}
          </View>
        </View>

        <CommunicationBar
          phone={phone}
          email={email}
          fourthLabel="Add quote"
          fourthIcon="plus-circle"
          onFourth={() => router.push({ pathname: '/(app)/vendors/quote', params: { vendorId: v.id } } as never)}
        />

        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          <KpiTile label="Items quoted" value={quotes.length} tone="green" style={{ flex: 1 }} />
          <KpiTile label="POs placed" value={pos.length || perf?.purchaseOrders || 0} tone="blue" style={{ flex: 1 }} />
          <KpiTile label="Rating" value={avgRating ? `★ ${avgRating}` : '—'} tone="default" style={{ flex: 1 }} />
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          <PrimaryButton
            small
            label="Raise PO"
            disabled={!canPo}
            onPress={() => {
              if (/black/i.test(stLabel)) {
                Alert.alert('Blocked', 'Blacklisted vendors cannot be picked for a PO.');
                return;
              }
              if (/hold/i.test(stLabel)) {
                Alert.alert('On Hold', 'Vendor is on hold — resume first to raise a PO.');
                return;
              }
              setPoModalOpen(true);
            }}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            small
            variant="outline"
            label={stLabel === 'Active' ? 'Update status' : 'Resume / status'}
            onPress={() => {
              setStatusChoice(stLabel === 'Active' ? 'On Hold' : 'Active');
              setStatusReason('');
              setStatusModalOpen(true);
            }}
            style={{ flex: 1 }}
          />
        </View>

        <FoldableCard title="Identity & registration">
          <KvRow label="Vendor ID" value={v.code || v.id} mono />
          <KvRow label="Legal name" value={v.name} />
          <KvRow label="Category (BOQ)" value={vCats || '—'} />
          <KvRow label="Type" value={vType} />
          <KvRow label="GSTIN" value={v.gstin || '—'} mono />
          <KvRow label="PAN" value={v.pan || '—'} mono />
          <KvRow label="MSME / Udyam" value={v.udyam || '—'} />
          <KvRow label="Location" value={[v.city, stateLabel].filter(Boolean).join(', ') || '—'} last />
        </FoldableCard>

        <FoldableCard title="Contacts" rightMeta={`${contacts.length + (v.contactName ? 1 : 0)}`}>
          {v.contactName ? (
            <View style={styles.contactRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cName}>
                  {v.contactName} · <Text style={{ fontFamily: FontFamily.regular, color: Colors.textMuted }}>{v.designation || 'Primary'}</Text>
                </Text>
                <Text style={styles.cMeta}>{v.phone || '—'} · {v.email || '—'}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable style={styles.miniBtn} onPress={() => openExternalPhone(v.phone || undefined)}>
                  <Text style={styles.miniBtnTxt}>Call</Text>
                </Pressable>
                <Pressable style={[styles.miniBtn, { backgroundColor: Colors.primarySoft }]} onPress={() => openExternalWhatsApp(v.phone || undefined)}>
                  <Text style={[styles.miniBtnTxt, { color: Colors.primary }]}>WA</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
          {contacts.map((c, idx) => (
            <View key={c.id} style={[styles.contactRow, (idx > 0 || v.contactName) && styles.contactSep]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cName}>
                  {c.name} · <Text style={{ fontFamily: FontFamily.regular, color: Colors.textMuted }}>{c.designation || 'Contact'}</Text>
                </Text>
                <Text style={styles.cMeta}>{c.phone || '—'} · {c.email || '—'}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable style={styles.miniBtn} onPress={() => openExternalPhone(c.phone || undefined)}>
                  <Text style={styles.miniBtnTxt}>Call</Text>
                </Pressable>
                <Pressable style={[styles.miniBtn, { backgroundColor: Colors.primarySoft }]} onPress={() => openExternalWhatsApp(c.phone || undefined)}>
                  <Text style={[styles.miniBtnTxt, { color: Colors.primary }]}>WA</Text>
                </Pressable>
              </View>
            </View>
          ))}
          <Pressable style={{ marginTop: 8 }} onPress={() => setContactModalOpen(true)}>
            <Text style={styles.vendorLink}>+ Add contact</Text>
          </Pressable>
        </FoldableCard>

        <FoldableCard title="Commercial terms">
          <KvRow label="Payment terms" value={payTerm} />
          <KvRow label="Credit limit" value={v.creditLimit ? `₹${inr(Number(v.creditLimit))}` : '—'} />
          <KvRow label="Typical lead time" value={v.leadTimeDays ? `${v.leadTimeDays} days` : '—'} />
          <KvRow label="MOQ" value={v.minimumOrderQuantity ? String(v.minimumOrderQuantity) : '—'} />
          <KvRow label="Warranty" value={v.warrantyTerms || '—'} last />
        </FoldableCard>

        <FoldableCard title="Items & current quotes" rightMeta={`${quotes.length} quotes`}>
          {quotes.length === 0 ? (
            <Text style={styles.cMeta}>No quotations logged for this vendor yet.</Text>
          ) : (
            quotes.map((q, idx) => {
              const item = items.find(i => i.id === q.itemId);
              return (
                <View key={q.id} style={[styles.quoteRow, idx > 0 && styles.contactSep]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={styles.qItem}>{item?.name || q.itemId}</Text>
                    <Text style={styles.qPrice}>₹{inr(Number(q.unitPrice), 2)}</Text>
                  </View>
                  <View style={styles.qMetaRow}>
                    <Text style={styles.cMeta}>
                      {q.validUntil ? `Valid till ${q.validUntil}` : 'Active quote'}
                      {q.leadTimeDays ? ` · ${q.leadTimeDays}d` : ''}
                    </Text>
                    <TagPill label={q.referenceNumber || 'Quote'} tone="grn" />
                  </View>
                </View>
              );
            })
          )}
          <PrimaryButton
            small
            variant="outline"
            label="+ Add quotation"
            style={{ marginTop: 8 }}
            onPress={() => router.push({ pathname: '/(app)/vendors/quote', params: { vendorId: v.id } } as never)}
          />
        </FoldableCard>

        <FoldableCard title="Documents & compliance" rightMeta={`${docs.length}`}>
          {docs.length === 0 ? (
            <Text style={styles.cMeta}>No compliance documents uploaded yet.</Text>
          ) : (
            docs.map(d => {
              const dtype = lookups?.documentTypes.find(t => t.id === d.documentTypeId)?.name || d.documentTypeId;
              return (
                <View key={d.id} style={styles.chkRow}>
                  <Text style={[styles.chkMark, { color: Colors.primary }]}>✓</Text>
                  <Text style={styles.chkLbl}>{dtype}</Text>
                  <Text style={styles.cMeta}>{d.expiresOn ? `Exp ${d.expiresOn}` : 'Uploaded'}</Text>
                </View>
              );
            })
          )}
          <Pressable
            style={{ marginTop: 8 }}
            onPress={async () => {
              try {
                const Picker = await import('expo-image-picker');
                const res = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
                if (res.canceled || !res.assets?.[0]) return;
                const asset = res.assets[0];
                const up = await uploadUploadedFile({
                  uri: asset.uri,
                  name: asset.fileName || `vendor-doc-${Date.now()}.jpg`,
                  mimeType: asset.mimeType || 'image/jpeg',
                  purpose: 'vendor-document',
                  entityType: 'vendors',
                  entityId: v.id,
                });
                const docTypeId = lookups?.documentTypes[0]?.id;
                if (!docTypeId) {
                  Alert.alert('Document uploaded', 'No document-types master exists yet to link metadata.');
                  return;
                }
                await addVendorDocument(v.id, { fileId: up.data.id, documentTypeId: docTypeId });
                await invalidateVendor();
                Alert.alert('Uploaded', 'Document attached to vendor profile.');
              } catch (err) {
                Alert.alert('Upload failed', errorMessage(err));
              }
            }}
          >
            <Text style={styles.vendorLink}>+ Upload compliance document</Text>
          </Pressable>
        </FoldableCard>

        <FoldableCard title="Performance">
          <KvRow label="PO count" value={String(perf?.purchaseOrders ?? pos.length)} />
          <KvRow label="Rating (PO close-outs)" value={avgRating ? `★ ${avgRating} / 5 (${perf?.ratings.length})` : 'No ratings yet'} last />
        </FoldableCard>

        {isAdmin ? (
          <FoldableCard title="Bank details" rightMeta="Admin only">
            {bankQ.data?.data ? (
              <>
                <KvRow label="Holder" value={bankQ.data.data.accountHolderName} />
                <KvRow label="Bank" value={bankQ.data.data.bankName} />
                <KvRow label="Account" value={bankQ.data.data.accountNumber} mono />
                <KvRow label="IFSC" value={bankQ.data.data.ifsc} mono last />
              </>
            ) : (
              <Text style={styles.cMeta}>No bank account stored for this vendor yet.</Text>
            )}
            <Pressable
              style={{ marginTop: 8 }}
              onPress={() => {
                const existing = bankQ.data?.data;
                setBHolder(existing?.accountHolderName || v.name);
                setBBank(existing?.bankName || '');
                setBAcct('');
                setBIfsc(existing?.ifsc || '');
                setBankModalOpen(true);
              }}
            >
              <Text style={styles.vendorLink}>Edit bank details</Text>
            </Pressable>
          </FoldableCard>
        ) : null}

        <FoldableCard title="PO history" rightMeta={`${pos.length} POs`}>
          {pos.length === 0 ? (
            <Text style={styles.cMeta}>No purchase orders recorded for this vendor.</Text>
          ) : (
            pos.map((po, i) => (
              <View key={po.id} style={[styles.quoteRow, i > 0 && styles.contactSep]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.cName}>{po.code || po.id}</Text>
                  <TagPill label={po.status || 'draft'} tone="gld" />
                </View>
                <Text style={styles.cMeta}>
                  {po.lines.length} line{po.lines.length === 1 ? '' : 's'}
                  {po.expectedDeliveryDate ? ` · Expected ${po.expectedDeliveryDate}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                  <PrimaryButton
                    small
                    variant="outline"
                    label="PO PDF"
                    onPress={() =>
                      exportTables(
                        [
                          {
                            title: `Purchase Order ${po.code || po.id}`,
                            columns: ['Item', 'Qty', 'Unit price', 'Description'],
                            rows: po.lines.map(l => [
                              items.find(x => x.id === l.itemId)?.name || l.itemId,
                              l.quantity,
                              l.unitPrice ?? '',
                              l.description ?? '',
                            ]),
                          },
                        ],
                        'pdf',
                      )
                    }
                  />
                  <PrimaryButton
                    small
                    variant="ghost"
                    label="Rate PO"
                    onPress={() => {
                      setRatingPoId(po.id);
                      setRatingVal(5);
                      setRatingNote('');
                    }}
                  />
                </View>
              </View>
            ))
          )}
        </FoldableCard>

        <FoldableCard title="Notes & risk" rightMeta={`${notes.length}`}>
          {v.approvalNotes ? <Text style={styles.noteTxt}>{v.approvalNotes}</Text> : null}
          {notes.map(n => (
            <Text key={n.id} style={[styles.noteTxt, { marginTop: 6 }]}>• {n.text}</Text>
          ))}
          <Pressable onPress={() => setNoteModalOpen(true)} style={{ marginTop: 8 }}>
            <Text style={styles.vendorLink}>+ Add verification note</Text>
          </Pressable>
        </FoldableCard>
      </ScrollView>

      {/* Raise PO Modal */}
      <Modal visible={poModalOpen} transparent animationType="slide" onRequestClose={() => setPoModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPoModalOpen(false)} />
        <ScrollView style={[styles.sheet, { maxHeight: '85%' }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.sheetTitle}>Raise Purchase Order · {v.name}</Text>
          <Text style={styles.lbl}>Item *</Text>
          <Pressable style={styles.selectBox} onPress={() => setPoPicker('item')}>
            <Text style={styles.selectTxt} numberOfLines={1}>
              {items.find(i => i.id === poItemId)?.name || 'Select item…'}
            </Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>
          <Text style={styles.lbl}>Quantity *</Text>
          <TextInput style={styles.input} keyboardType="numeric" value={poQty} onChangeText={setPoQty} />
          <Text style={styles.lbl}>Linked Customer / Lead (optional)</Text>
          <Pressable style={styles.selectBox} onPress={() => setPoPicker('lead')}>
            <Text style={styles.selectTxt} numberOfLines={1}>
              {lookups?.leads.find(l => l.id === poLeadId)?.companyName || 'None'}
            </Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>
          <Text style={styles.lbl}>Notes</Text>
          <TextInput style={styles.input} value={poNotes} onChangeText={setPoNotes} placeholder="Delivery instructions…" />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 18 }}>
            <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setPoModalOpen(false)} />
            <PrimaryButton
              label="Create Draft PO"
              style={{ flex: 1 }}
              onPress={async () => {
                if (!poItemId || !(Number(poQty) > 0)) {
                  Alert.alert('Invalid line', 'Select an item and quantity > 0.');
                  return;
                }
                const matchedQuote = quotes.find(q => q.itemId === poItemId);
                try {
                  await createPurchaseOrder({
                    vendorId: v.id,
                    leadId: poLeadId || undefined,
                    paymentTermId: v.paymentTermId || undefined,
                    notes: poNotes.trim() || undefined,
                    lines: [
                      {
                        itemId: poItemId,
                        vendorQuoteId: matchedQuote?.id || undefined,
                        quantity: Number(poQty),
                        unitPrice: matchedQuote ? Number(matchedQuote.unitPrice) : undefined,
                      },
                    ],
                  });
                  setPoModalOpen(false);
                  setPoNotes('');
                  await invalidateVendor();
                  Alert.alert('Draft PO created', `Draft purchase order saved for ${v.name}.`);
                } catch (err) {
                  Alert.alert('Unable to create PO', errorMessage(err));
                }
              }}
            />
          </View>
        </ScrollView>
      </Modal>

      <PickerSheet
        visible={poPicker === 'item'}
        title="Pick item"
        options={items.map(i => ({ value: i.id, label: i.name, sub: i.hsnCode ? `HSN ${i.hsnCode}` : undefined }))}
        selected={poItemId}
        onSelect={setPoItemId}
        onClose={() => setPoPicker(null)}
      />
      <PickerSheet
        visible={poPicker === 'lead'}
        title="Pick customer lead"
        options={[{ value: '', label: 'None' }, ...(lookups?.leads || []).map(l => ({ value: l.id, label: l.companyName, sub: l.city || undefined }))]}
        selected={poLeadId}
        onSelect={setPoLeadId}
        onClose={() => setPoPicker(null)}
      />

      {/* Vendor Status Modal */}
      <Modal visible={statusModalOpen} transparent animationType="slide" onRequestClose={() => setStatusModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setStatusModalOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Update vendor status</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            {(['Active', 'On Hold', 'Blacklisted'] as const).map(s => (
              <FilterChip key={s} label={s} active={statusChoice === s} onPress={() => setStatusChoice(s)} />
            ))}
          </View>
          <Text style={styles.lbl}>Reason {statusChoice === 'Blacklisted' ? '*' : '(optional)'}</Text>
          <TextInput style={styles.input} value={statusReason} onChangeText={setStatusReason} placeholder="Status change note…" />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setStatusModalOpen(false)} />
            <PrimaryButton
              label="Save"
              style={{ flex: 1 }}
              onPress={async () => {
                if (statusChoice === 'Blacklisted' && !statusReason.trim()) {
                  Alert.alert('Reason required', 'Enter a reason before blacklisting.');
                  return;
                }
                try {
                  await updateVendorStatus(v.id, statusChoice, v.version, statusReason);
                  setStatusModalOpen(false);
                  await invalidateVendor();
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                }
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Add Contact Modal */}
      <Modal visible={contactModalOpen} transparent animationType="slide" onRequestClose={() => setContactModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setContactModalOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Add contact</Text>
          <TextInput style={styles.input} value={cName} onChangeText={setCName} placeholder="Full name *" />
          <TextInput style={[styles.input, { marginTop: 8 }]} value={cRole} onChangeText={setCRole} placeholder="Designation" />
          <TextInput style={[styles.input, { marginTop: 8 }]} value={cPhone} onChangeText={setCPhone} placeholder="Phone" keyboardType="phone-pad" />
          <TextInput style={[styles.input, { marginTop: 8 }]} value={cEmail} onChangeText={setCEmail} placeholder="Email" keyboardType="email-address" />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setContactModalOpen(false)} />
            <PrimaryButton
              label="Save"
              style={{ flex: 1 }}
              onPress={async () => {
                if (!cName.trim()) { Alert.alert('Required', 'Contact name is required.'); return; }
                try {
                  await addVendorContact(v.id, { name: cName, designation: cRole, phone: cPhone, email: cEmail });
                  setContactModalOpen(false);
                  setCName(''); setCRole(''); setCPhone(''); setCEmail('');
                  await invalidateVendor();
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                }
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Admin Bank Modal */}
      <Modal visible={bankModalOpen} transparent animationType="slide" onRequestClose={() => setBankModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setBankModalOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Vendor bank details</Text>
          <TextInput style={styles.input} value={bHolder} onChangeText={setBHolder} placeholder="Account holder name *" />
          <TextInput style={[styles.input, { marginTop: 8 }]} value={bBank} onChangeText={setBBank} placeholder="Bank name *" />
          <TextInput style={[styles.input, { marginTop: 8 }]} value={bAcct} onChangeText={setBAcct} placeholder="Account number *" keyboardType="numeric" />
          <TextInput style={[styles.input, { marginTop: 8 }]} value={bIfsc} onChangeText={setBIfsc} placeholder="IFSC code *" autoCapitalize="characters" />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setBankModalOpen(false)} />
            <PrimaryButton
              label="Save"
              style={{ flex: 1 }}
              onPress={async () => {
                if (!bHolder.trim() || !bBank.trim() || !bAcct.trim() || !bIfsc.trim()) {
                  Alert.alert('All fields required', 'Fill holder, bank name, account number, and IFSC.');
                  return;
                }
                try {
                  await updateVendorBankDetails(v.id, {
                    accountHolderName: bHolder,
                    bankName: bBank,
                    accountNumber: bAcct,
                    ifsc: bIfsc,
                    version: v.version,
                  });
                  setBankModalOpen(false);
                  await invalidateVendor();
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                }
              }}
            />
          </View>
        </View>
      </Modal>

      {/* PO Rating Modal */}
      <Modal visible={Boolean(ratingPoId)} transparent animationType="slide" onRequestClose={() => setRatingPoId(null)}>
        <Pressable style={styles.backdrop} onPress={() => setRatingPoId(null)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Rate PO delivery (1–5)</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            {[1, 2, 3, 4, 5].map(n => (
              <FilterChip key={n} label={`★ ${n}`} active={ratingVal === n} onPress={() => setRatingVal(n)} />
            ))}
          </View>
          <TextInput style={styles.input} value={ratingNote} onChangeText={setRatingNote} placeholder="Delivery / quality feedback…" />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setRatingPoId(null)} />
            <PrimaryButton
              label="Submit rating"
              style={{ flex: 1 }}
              onPress={async () => {
                if (!ratingPoId) return;
                try {
                  await ratePurchaseOrder(ratingPoId, ratingVal, ratingNote);
                  setRatingPoId(null);
                  await invalidateVendor();
                  Alert.alert('Rated', 'PO rating saved.');
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                }
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Verification Note Modal */}
      <Modal visible={noteModalOpen} transparent animationType="slide" onRequestClose={() => setNoteModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setNoteModalOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Add verification note</Text>
          <TextInput style={[styles.input, { minHeight: 70 }]} value={noteText} onChangeText={setNoteText} placeholder="Compliance check or note…" multiline />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setNoteModalOpen(false)} />
            <PrimaryButton
              label="Save note"
              style={{ flex: 1 }}
              onPress={async () => {
                if (!noteText.trim()) return;
                try {
                  await createNote({ entityType: 'vendors', entityId: v.id, text: noteText.trim() });
                  setNoteText('');
                  setNoteModalOpen(false);
                  await invalidateVendor();
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                }
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── 3. New Vendor 4-Step Wizard Screen ───────────────────────────────────────

export function ServerNewVendorScreen() {
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';

  const lookupsQ = useQuery({
    queryKey: ['procurement', 'lookups', roleKey],
    queryFn: ({ signal }) => getProcurementLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const lookups = lookupsQ.data;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [name, setName] = useState('');
  const [vendorTypeId, setVendorTypeId] = useState('');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [udyam, setUdyam] = useState('');

  const [contactName, setContactName] = useState('');
  const [designation, setDesignation] = useState('Sales engineer');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [stateId, setStateId] = useState('');
  const [address, setAddress] = useState('');

  const [brandIds, setBrandIds] = useState<string[]>([]);
  const [paymentTermId, setPaymentTermId] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('5');
  const [warrantyTerms, setWarrantyTerms] = useState('');
  const [saving, setSaving] = useState(false);

  const [sheet, setSheet] = useState<'type' | 'cats' | 'state' | 'pay' | 'brands' | null>(null);

  useEffect(() => {
    if (!vendorTypeId && lookups?.vendorTypes[0]) setVendorTypeId(lookups.vendorTypes[0].id);
    if (categoryIds.length === 0 && lookups?.vendorCategories[0]) setCategoryIds([lookups.vendorCategories[0].id]);
    if (!stateId && lookups?.states[0]) setStateId(lookups.states[0].id);
    if (!paymentTermId && lookups?.paymentTerms[0]) setPaymentTermId(lookups.paymentTerms[0].id);
  }, [lookups, vendorTypeId, categoryIds.length, stateId, paymentTermId]);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Vendor legal name is required.');
      setStep(1);
      return;
    }
    if (!vendorTypeId || categoryIds.length === 0) {
      Alert.alert('Required', 'Select a vendor type and at least one category.');
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      const res = await createVendor({
        name: name.trim(),
        vendorTypeId,
        categoryIds,
        gstin,
        pan,
        udyam,
        address,
        city,
        stateId: stateId || undefined,
        contactName,
        designation,
        phone,
        email,
        authorisedBrandIds: brandIds.length > 0 ? brandIds : undefined,
        paymentTermId: paymentTermId || undefined,
        leadTimeDays,
        warrantyTerms,
      });
      await queryClient.invalidateQueries({ queryKey: ['procurement'] });
      Alert.alert('Vendor saved', `${res.data.name} added.`);
      router.replace({ pathname: '/(app)/vendors/[id]', params: { id: res.data.id } } as never);
    } catch (err) {
      Alert.alert('Unable to save vendor', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <V101Header
        title={`New vendor · ${step} of 4`}
        showBack
        onBack={() => (step > 1 ? setStep((step - 1) as 1 | 2 | 3) : router.back())}
        showBell={false}
      />

      <View style={styles.stepBar}>
        {[1, 2, 3, 4].map(n => (
          <View key={n} style={[styles.stepSeg, n <= step && styles.stepSegOn]} />
        ))}
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
        {step === 1 ? (
          <>
            <Text style={styles.eyebrow}>STEP 1 OF 4 · IDENTITY</Text>
            <Text style={styles.lbl}>Vendor legal name *</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Bharat Gas Controls Pvt Ltd" />
            <Text style={styles.lbl}>Vendor type *</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('type')}>
              <Text style={styles.selectTxt}>
                {lookups?.vendorTypes.find(t => t.id === vendorTypeId)?.name || 'Select vendor type…'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>
            <Text style={styles.lbl}>Categories (BOQ heads) *</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('cats')}>
              <Text style={styles.selectTxt} numberOfLines={2}>
                {categoryIds.map(cid => lookups?.vendorCategories.find(c => c.id === cid)?.name || cid).join(', ') || 'Select categories…'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>GSTIN</Text>
                <TextInput style={styles.input} value={gstin} onChangeText={setGstin} placeholder="36XXXXX..." autoCapitalize="characters" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>PAN</Text>
                <TextInput style={styles.input} value={pan} onChangeText={setPan} placeholder="ABCDE1234F" autoCapitalize="characters" />
              </View>
            </View>
            <Text style={styles.lbl}>MSME / Udyam</Text>
            <TextInput style={styles.input} value={udyam} onChangeText={setUdyam} placeholder="Optional" />
            <PrimaryButton label="Next: contacts & address ›" onPress={() => setStep(2)} style={{ marginTop: 18 }} />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.eyebrow}>STEP 2 OF 4 · CONTACTS & ADDRESS</Text>
            <Text style={styles.lbl}>Primary contact name</Text>
            <TextInput style={styles.input} value={contactName} onChangeText={setContactName} placeholder="Name" />
            <Text style={styles.lbl}>Role / Designation</Text>
            <TextInput style={styles.input} value={designation} onChangeText={setDesignation} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Mobile</Text>
                <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="+91" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>Email</Text>
                <TextInput style={styles.input} keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="sales@..." />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>City</Text>
                <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="City" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.lbl}>State</Text>
                <Pressable style={styles.selectBox} onPress={() => setSheet('state')}>
                  <Text style={styles.selectTxt} numberOfLines={1}>
                    {lookups?.states.find(s => s.id === stateId)?.name || 'Select state'}
                  </Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </Pressable>
              </View>
            </View>
            <Text style={styles.lbl}>Address</Text>
            <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Street, industrial estate…" />
            <PrimaryButton label="Next: brands & items ›" onPress={() => setStep(3)} style={{ marginTop: 18 }} />
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.eyebrow}>STEP 3 OF 4 · BRANDS SUPPLIED</Text>
            <Text style={styles.lbl}>Authorised brands ({brandIds.length})</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('brands')}>
              <Text style={styles.selectTxt} numberOfLines={2}>
                {brandIds.map(bid => lookups?.brands.find(b => b.id === bid)?.name || bid).join(', ') || 'Optional — select brands…'}
              </Text>
              <Feather name="chevron-down" size={16} color={Colors.textMuted} />
            </Pressable>
            <Pressable onPress={() => router.push('/(app)/items/new-request')} style={{ marginTop: 12 }}>
              <Text style={styles.vendorLink}>+ Item not in master? Request a new item</Text>
            </Pressable>
            <PrimaryButton label="Next: commercial terms ›" onPress={() => setStep(4)} style={{ marginTop: 20 }} />
          </>
        ) : null}

        {step === 4 ? (
          <>
            <Text style={styles.eyebrow}>STEP 4 OF 4 · COMMERCIAL TERMS</Text>
            <Text style={styles.lbl}>Payment terms</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('pay')}>
              <Text style={styles.selectTxt}>
                {lookups?.paymentTerms.find(p => p.id === paymentTermId)?.name || 'Select payment terms'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>
            <Text style={styles.lbl}>Typical lead time (days)</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={leadTimeDays} onChangeText={setLeadTimeDays} placeholder="5" />
            <Text style={styles.lbl}>Warranty terms</Text>
            <TextInput style={styles.input} value={warrantyTerms} onChangeText={setWarrantyTerms} placeholder="e.g. 12 months from commissioning" />
            <PrimaryButton
              label={saving ? 'Saving vendor…' : 'Save vendor'}
              disabled={saving}
              onPress={handleSave}
              style={{ marginTop: 22 }}
            />
          </>
        ) : null}
      </ScrollView>

      <PickerSheet
        visible={sheet === 'type'}
        title="Vendor type"
        options={(lookups?.vendorTypes || []).map(v => ({ value: v.id, label: v.name || v.code || v.id }))}
        selected={vendorTypeId}
        onSelect={setVendorTypeId}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'cats'}
        title="Vendor categories"
        multi
        options={(lookups?.vendorCategories || []).map(c => ({ value: c.id, label: c.name || c.code || c.id }))}
        selected={categoryIds}
        onConfirmMulti={setCategoryIds}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'state'}
        title="State"
        options={(lookups?.states || []).map(s => ({ value: s.id, label: s.name || s.code || s.id }))}
        selected={stateId}
        onSelect={setStateId}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'pay'}
        title="Payment terms"
        options={(lookups?.paymentTerms || []).map(p => ({ value: p.id, label: p.name || p.code || p.id }))}
        selected={paymentTermId}
        onSelect={setPaymentTermId}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'brands'}
        title="Authorised brands"
        multi
        options={(lookups?.brands || []).map(b => ({ value: b.id, label: b.name || b.code || b.id }))}
        selected={brandIds}
        onConfirmMulti={setBrandIds}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

// ─── 4. Add Quotation Screen ──────────────────────────────────────────────────

export function ServerAddQuotationScreen() {
  const { vendorId: paramVendorId, itemId: paramItemId } = useLocalSearchParams<{
    vendorId?: string;
    itemId?: string;
  }>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';

  const lookupsQ = useQuery({
    queryKey: ['procurement', 'lookups', roleKey],
    queryFn: ({ signal }) => getProcurementLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const vendorsQ = useQuery({
    queryKey: ['procurement', 'vendors'],
    queryFn: ({ signal }) => listVendors({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user),
  });
  const itemsQ = useQuery({
    queryKey: ['procurement', 'items'],
    queryFn: ({ signal }) => listAllItems(signal),
    enabled: Boolean(user),
  });

  const lookups = lookupsQ.data;
  const vendors = vendorsQ.data?.data || [];
  const items = itemsQ.data || [];

  const [vendorId, setVendorId] = useState(paramVendorId || '');
  const [itemId, setItemId] = useState(paramItemId || '');
  const [price, setPrice] = useState('');
  const [gstRateId, setGstRateId] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('5');
  const [paymentTermId, setPaymentTermId] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [sheet, setSheet] = useState<'vendor' | 'item' | 'gst' | 'terms' | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!vendorId && vendors[0]) setVendorId(vendors[0].id);
    if (!itemId && items[0]) setItemId(items[0].id);
    if (!gstRateId && lookups?.taxRates[0]) setGstRateId(lookups.taxRates[0].id);
    if (!paymentTermId && lookups?.paymentTerms[0]) setPaymentTermId(lookups.paymentTerms[0].id);
  }, [vendors, items, lookups, vendorId, itemId, gstRateId, paymentTermId]);

  const handleAttachScan = async () => {
    try {
      const Picker = await import('expo-image-picker');
      const res = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const up = await uploadUploadedFile({
        uri: asset.uri,
        name: asset.fileName || `quote-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        purpose: 'quote',
      });
      setAttachmentIds(cur => [...cur, up.data.id]);
      Alert.alert('Quote attached', up.data.originalName);
    } catch (err) {
      Alert.alert('Attachment failed', errorMessage(err));
    }
  };

  const handleSave = async () => {
    if (!vendorId || !itemId) {
      Alert.alert('Required', 'Choose a vendor and an item.');
      return;
    }
    const numPrice = parseFloat(price);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      Alert.alert('Price required', 'Enter quoted ₹ / unit price.');
      return;
    }
    setSaving(true);
    try {
      await addVendorQuote(vendorId, {
        itemId,
        unitPrice: numPrice,
        gstRateId: gstRateId || undefined,
        leadTimeDays: leadTimeDays.trim() || undefined,
        paymentTermId: paymentTermId || undefined,
        referenceNumber: referenceNumber.trim() || undefined,
        validUntil: validUntil.trim() || undefined,
        notes: notes.trim() || undefined,
        attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ['procurement'] });
      const itemName = items.find(i => i.id === itemId)?.name || 'Item';
      Alert.alert('Quotation saved', `${itemName} · ₹${numPrice.toFixed(2)} saved.`);
      router.back();
    } catch (err) {
      Alert.alert('Unable to save quote', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <V101Header title="Add quotation" showBack showBell={false} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
        <Pressable style={styles.scanBanner} onPress={handleAttachScan}>
          <Feather name="camera" size={20} color={Colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.scanTitle}>
              {attachmentIds.length > 0 ? `${attachmentIds.length} quote image attached` : 'Attach quotation photo'}
            </Text>
            <Text style={styles.scanSub}>Upload supplier quote sheet to this entry</Text>
          </View>
          <Feather name="chevron-right" size={18} color={Colors.primary} />
        </Pressable>

        <Text style={styles.lbl}>Vendor *</Text>
        <Pressable style={styles.selectBox} onPress={() => setSheet('vendor')}>
          <Text style={styles.selectTxt} numberOfLines={1}>
            {vendors.find(v => v.id === vendorId)?.name || 'Select vendor…'}
          </Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <Text style={styles.lbl}>Item / service *</Text>
        <Pressable style={styles.selectBox} onPress={() => setSheet('item')}>
          <Text style={styles.selectTxt} numberOfLines={2}>
            {items.find(i => i.id === itemId)?.name || 'Select item…'}
          </Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Price ₹ / unit *</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={price} onChangeText={setPrice} placeholder="3049.65" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>GST rate</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('gst')}>
              <Text style={styles.selectTxt}>
                {lookups?.taxRates.find(t => t.id === gstRateId)?.name || 'Standard'}
              </Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Lead time (days)</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={leadTimeDays} onChangeText={setLeadTimeDays} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Payment terms</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('terms')}>
              <Text style={styles.selectTxt} numberOfLines={1}>
                {lookups?.paymentTerms.find(p => p.id === paymentTermId)?.name || 'Standard'}
              </Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Quotation ref no.</Text>
            <TextInput style={styles.input} value={referenceNumber} onChangeText={setReferenceNumber} placeholder="Q-2026-149" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Valid till (YYYY-MM-DD)</Text>
            <TextInput style={styles.input} value={validUntil} onChangeText={setValidUntil} placeholder="2026-12-31" />
          </View>
        </View>

        <Text style={styles.lbl}>Notes</Text>
        <TextInput style={styles.input} value={notes} onChangeText={setNotes} placeholder="Freight, warranty or MOQ notes…" />

        <PrimaryButton
          label={saving ? 'Saving quote…' : 'Save quote'}
          icon="check"
          disabled={saving}
          onPress={handleSave}
          style={{ marginTop: 20 }}
        />
      </ScrollView>

      <PickerSheet
        visible={sheet === 'vendor'}
        title="Vendor"
        options={vendors.map(v => ({ value: v.id, label: v.name, sub: v.city || undefined }))}
        selected={vendorId}
        onSelect={setVendorId}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'item'}
        title="Item / service"
        options={items.map(i => ({ value: i.id, label: i.name, sub: i.hsnCode ? `HSN ${i.hsnCode}` : undefined }))}
        selected={itemId}
        onSelect={setItemId}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'gst'}
        title="Tax rate"
        options={(lookups?.taxRates || []).map(t => ({ value: t.id, label: t.name || t.code || t.id }))}
        selected={gstRateId}
        onSelect={setGstRateId}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'terms'}
        title="Payment terms"
        options={(lookups?.paymentTerms || []).map(p => ({ value: p.id, label: p.name || p.code || p.id }))}
        selected={paymentTermId}
        onSelect={setPaymentTermId}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

// ─── 5. Vendor Quote Comparison Screen ────────────────────────────────────────

export function ServerVendorCompareScreen() {
  const { itemId: paramItemId } = useLocalSearchParams<{ itemId?: string }>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';

  const [view, setView] = useState<'item' | 'boq'>('item');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(paramItemId ? [paramItemId] : []);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);

  const lookupsQ = useQuery({
    queryKey: ['procurement', 'lookups', roleKey],
    queryFn: ({ signal }) => getProcurementLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const vendorsQ = useQuery({
    queryKey: ['procurement', 'vendors'],
    queryFn: ({ signal }) => listVendors({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user),
  });
  const itemsQ = useQuery({
    queryKey: ['procurement', 'items'],
    queryFn: ({ signal }) => listAllItems(signal),
    enabled: Boolean(user),
  });

  const lookups = lookupsQ.data;
  const vendors = vendorsQ.data?.data || [];
  const items = itemsQ.data || [];

  useEffect(() => {
    if (selectedItemIds.length === 0 && items.length > 0) {
      setSelectedItemIds([items[0].id]);
    }
  }, [items, selectedItemIds.length]);

  const compareIds = view === 'item' ? selectedItemIds.slice(0, 1) : selectedItemIds;
  const compareQ = useQuery({
    queryKey: ['procurement', 'compare', compareIds.join(',')],
    queryFn: () => compareQuotes({ itemIds: compareIds }),
    enabled: compareIds.length > 0,
  });

  const vendorById = useMemo(() => new Map(vendors.map(v => [v.id, v])), [vendors]);
  const itemById = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const groups = compareQ.data?.data || [];
  const primaryGroup = groups[0];
  const primaryItem = primaryGroup ? itemById.get(primaryGroup.itemId) : undefined;
  const taxRates = lookups?.taxRates || [];
  const payTerms = lookups?.paymentTerms || [];

  const handleRaisePo = async (vendorId: string, lines: Array<{ itemId: string; vendorQuoteId?: string; quantity: number; unitPrice: number }>) => {
    try {
      await createPurchaseOrder({ vendorId, lines });
      await queryClient.invalidateQueries({ queryKey: ['procurement'] });
      const vName = vendorById.get(vendorId)?.name || vendorId;
      Alert.alert('Draft PO created', `Draft PO created for ${vName}.`);
    } catch (err) {
      Alert.alert('Unable to raise PO', errorMessage(err));
    }
  };

  const handleDownloadComparison = () => {
    const rows: Array<Array<string | number | null>> = [];
    for (const g of groups) {
      const itName = itemById.get(g.itemId)?.name || g.itemId;
      const l1 = Number(g.quotes[0]?.unitPrice || 0);
      g.quotes.forEach((q, idx) => {
        const qp = Number(q.unitPrice || 0);
        const pct = l1 > 0 && idx > 0 ? `+${(((qp - l1) / l1) * 100).toFixed(1)}%` : 'L1';
        rows.push([
          itName,
          vendorById.get(q.vendorId)?.name || q.vendorId,
          `L${idx + 1} (${pct})`,
          qp.toFixed(2),
          landedUnitPrice(q, taxRates).toFixed(2),
          q.leadTimeDays ? `${q.leadTimeDays} days` : '—',
          q.validUntil || '—',
        ]);
      });
    }
    exportTables(
      [
        {
          title: 'Vendor Comparative Statement',
          columns: ['Item', 'Vendor', 'Rank', 'Unit price', 'Landed incl. GST', 'Lead time', 'Valid till'],
          rows: rows.length > 0 ? rows : [['No quotes available', '', '', '', '', '', '']],
        },
      ],
      'pdf',
    );
  };

  return (
    <View style={styles.root}>
      <V101Header
        title="Compare"
        showBack
        showBell={false}
        rightText="Download"
        onRightText={handleDownloadComparison}
      />

      <View style={styles.topControls}>
        <SegmentedTabs
          value={view}
          onChange={setView}
          options={[
            { key: 'item', label: 'Side by side' },
            { key: 'boq', label: 'Multi-item BOQ' },
          ]}
        />
        <Pressable style={[styles.selectBox, { marginTop: 8 }]} onPress={() => setItemPickerOpen(true)}>
          <Text style={styles.selectTxt} numberOfLines={1}>
            {view === 'item'
              ? primaryItem?.name || 'Select item to compare…'
              : `${compareIds.length} BOQ items selected`}
          </Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 40 }]}>
        {compareQ.isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : view === 'item' ? (
          <>
            <BreadcrumbBar parts={['Vendors', 'Items', primaryItem?.code || primaryItem?.name || 'Compare', 'Compare']} />
            {primaryGroup && primaryGroup.quotes.length > 0 ? (
              <>
                <V101Card>
                  <Text style={styles.itemTitle}>{primaryItem?.name || primaryGroup.itemId}</Text>
                  <Text style={styles.itemSub}>
                    {primaryGroup.quotes.length} vendor quote{primaryGroup.quotes.length === 1 ? '' : 's'}
                    {primaryItem?.purchaseCost ? ` · Master cost ₹${inr(Number(primaryItem.purchaseCost), 2)}` : ''}
                  </Text>
                  {primaryGroup.quotes.length >= 2 && (
                    <View style={styles.spreadNote}>
                      <Text style={styles.spreadTxt}>
                        L1–L{primaryGroup.quotes.length} spread ₹
                        {inr(
                          Number(primaryGroup.quotes[primaryGroup.quotes.length - 1].unitPrice) -
                            Number(primaryGroup.quotes[0].unitPrice),
                          2,
                        )}
                      </Text>
                    </View>
                  )}
                </V101Card>

                {primaryGroup.quotes.map((q, idx) => {
                  const v = vendorById.get(q.vendorId);
                  const l1p = Number(primaryGroup.quotes[0].unitPrice) || 0;
                  const qp = Number(q.unitPrice) || 0;
                  const pct = l1p > 0 ? (((qp - l1p) / l1p) * 100).toFixed(1) : '0.0';
                  const tag = idx === 0 ? 'L1' : `L${idx + 1} · +${pct}%`;
                  const gstPct = taxPercentFromQuote(q, taxRates);
                  return (
                    <V101Card key={q.id} highlight={idx === 0}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={styles.vTitle}>{v?.name || q.vendorId}</Text>
                        <TagPill label={tag} tone={idx === 0 ? 'grn' : idx === 1 ? 'gld' : 'ter'} />
                      </View>
                      <KvRow label="Price / unit" value={`₹${inr(qp, 2)}`} mono valueColor={idx === 0 ? Colors.primary : Colors.text} />
                      <KvRow label="Landed incl. GST" value={`₹${inr(landedUnitPrice(q, taxRates), 2)} incl. ${gstPct}% GST`} />
                      <KvRow
                        label="Lead time · Terms"
                        value={`${q.leadTimeDays ? `${q.leadTimeDays} days` : '—'} · ${payTerms.find(p => p.id === q.paymentTermId)?.name || 'Standard'}`}
                      />
                      <KvRow label="Valid till" value={q.validUntil || 'Open'} last />
                      <PrimaryButton
                        small
                        variant={idx === 0 ? 'primary' : 'outline'}
                        label="Raise PO"
                        onPress={() => handleRaisePo(q.vendorId, [{ itemId: primaryGroup.itemId, vendorQuoteId: q.id, quantity: 1, unitPrice: qp }])}
                        style={{ marginTop: 8 }}
                      />
                    </V101Card>
                  );
                })}
              </>
            ) : (
              <V101Card>
                <Text style={styles.itemTitle}>No quotes for selected item</Text>
                <Text style={styles.itemSub}>Choose another item above or add vendor quotations first.</Text>
              </V101Card>
            )}
          </>
        ) : (
          <>
            <BreadcrumbBar parts={['Vendors', 'Compare', `${compareIds.length} BOQ items`]} />
            {groups.map(g => {
              const it = itemById.get(g.itemId);
              return (
                <V101Card key={g.itemId}>
                  <Text style={styles.vTitle}>{it?.name || g.itemId}</Text>
                  {g.quotes.length === 0 ? (
                    <Text style={styles.itemSub}>No valid quotes for this line.</Text>
                  ) : (
                    g.quotes.map((q, qi) => (
                      <KvRow
                        key={q.id}
                        label={vendorById.get(q.vendorId)?.name || q.vendorId}
                        value={`₹${inr(Number(q.unitPrice), 2)}${qi === 0 ? ' · L1' : ''}`}
                        valueColor={qi === 0 ? Colors.primary : Colors.text}
                        last={qi === g.quotes.length - 1}
                      />
                    ))
                  )}
                </V101Card>
              );
            })}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <PrimaryButton variant="outline" label="Download PDF" onPress={handleDownloadComparison} style={{ flex: 1 }} />
              <PrimaryButton
                label="Raise POs to L1"
                onPress={async () => {
                  const byVendor = new Map<string, Array<{ itemId: string; vendorQuoteId: string; quantity: number; unitPrice: number }>>();
                  for (const g of groups) {
                    const l1 = g.quotes[0];
                    if (!l1) continue;
                    byVendor.set(l1.vendorId, [
                      ...(byVendor.get(l1.vendorId) || []),
                      { itemId: g.itemId, vendorQuoteId: l1.id, quantity: 1, unitPrice: Number(l1.unitPrice) },
                    ]);
                  }
                  if (byVendor.size === 0) {
                    Alert.alert('No L1 quotes', 'Selected items do not have quotes yet.');
                    return;
                  }
                  try {
                    for (const [vid, lines] of byVendor.entries()) {
                      await createPurchaseOrder({ vendorId: vid, lines });
                    }
                    await queryClient.invalidateQueries({ queryKey: ['procurement'] });
                    Alert.alert('Draft POs created', `Created ${byVendor.size} draft PO(s) for L1 vendors.`);
                  } catch (err) {
                    Alert.alert('Failed', errorMessage(err));
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>
          </>
        )}
      </ScrollView>

      <PickerSheet
        visible={itemPickerOpen}
        title={view === 'item' ? 'Select item to compare' : 'Select BOQ items'}
        multi={view === 'boq'}
        options={items.map(i => ({ value: i.id, label: i.name, sub: i.hsnCode ? `HSN ${i.hsnCode}` : undefined }))}
        selected={view === 'item' ? selectedItemIds[0] || '' : selectedItemIds}
        onSelect={v => setSelectedItemIds([v])}
        onConfirmMulti={vals => setSelectedItemIds(vals)}
        onClose={() => setItemPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  topControls: { padding: 14, paddingBottom: 10, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  content: { padding: 14, paddingBottom: 92 },
  loadingWrap: { padding: 40, alignItems: 'center', gap: 10 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text },
  emptySub: { fontFamily: FontFamily.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  kpiRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  kpiCell: { flex: 1, backgroundColor: Colors.cream, borderRadius: Radius.md, padding: 9, alignItems: 'center' },
  kpiVal: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.primary },
  kpiLbl: { fontFamily: FontFamily.semibold, fontSize: 9.5, color: Colors.textMuted, marginTop: 1 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 10, flexWrap: 'wrap' },
  countLine: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginBottom: 8 },
  itemTitle: { flex: 1, fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  priceBig: { fontFamily: FontFamily.monoMedium, fontSize: 14.5, color: Colors.primary },
  itemSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  compareBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 9, backgroundColor: Colors.primarySoft, borderRadius: Radius.sm, paddingHorizontal: 10, paddingVertical: 7 },
  compareBannerTxt: { fontFamily: FontFamily.bold, fontSize: 12, color: Colors.primary },
  compareMeta: { fontFamily: FontFamily.monoMedium, fontSize: 11.5, color: Colors.primary },
  singleVendorRow: { marginTop: 8, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  vendorLink: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.primary },
  lineMeta: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  quoteList: { marginTop: 8, gap: 6 },
  qRow: { backgroundColor: Colors.cream, borderRadius: Radius.md, padding: 9 },
  qRowL1: { backgroundColor: Colors.primarySoft, borderWidth: 1, borderColor: Colors.borderSoft },
  qPriceLine: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text, marginTop: 3 },
  vendorCard: { backgroundColor: '#FFF', borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, padding: 13, marginBottom: 9 },
  vFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  itemsCount: { fontFamily: FontFamily.bold, fontSize: 11.5, color: Colors.primary },
  gstLine: { fontFamily: FontFamily.mono, fontSize: 10.5, color: Colors.textMuted, marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 8 },
  mRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  mLbl: { fontFamily: FontFamily.semibold, fontSize: 14, color: Colors.text },
  mVal: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.primary },
  hero: { backgroundColor: '#F6EFE1', borderRadius: Radius.lg, padding: 14, marginBottom: 8 },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.6, color: Colors.primary, textTransform: 'uppercase', marginBottom: 2 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  contactSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  cName: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  cMeta: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  miniBtn: { backgroundColor: Colors.cream, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5, borderWidth: 1, borderColor: Colors.border },
  miniBtnTxt: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.text },
  quoteRow: { paddingVertical: 7 },
  qItem: { flex: 1, fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  qPrice: { fontFamily: FontFamily.monoMedium, fontSize: 13, color: Colors.primary },
  qMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  chkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  chkMark: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.textLight, width: 16 },
  chkLbl: { flex: 1, fontFamily: FontFamily.medium, fontSize: 12.5, color: Colors.text },
  noteTxt: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textInk, lineHeight: 18 },
  stepBar: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  stepSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.border },
  stepSegOn: { backgroundColor: Colors.primary },
  lbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 11 },
  selectTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text },
  scanBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.primarySoft, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.borderSoft, padding: 13, marginBottom: 10 },
  scanTitle: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.primary },
  scanSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  vTitle: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  spreadNote: { backgroundColor: Colors.primarySoft, borderRadius: Radius.sm, padding: 8, marginTop: 8 },
  spreadTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.primary },
});
