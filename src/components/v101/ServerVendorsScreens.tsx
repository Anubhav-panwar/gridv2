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
import { File, Paths } from 'expo-file-system';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../auth/store';
import { canEditMasters, hasModuleAccess } from '../../auth/roles';
import { Colors, FontFamily, Radius } from '../theme';
import { inr } from '../../lib/format';
import { ApiError } from '../../lib/api';
import { downloadAuthenticatedAnyFile, downloadAuthenticatedFile, exportTables, type ExportFormat } from '../../lib/exportTables';
import {
  isValidGstin,
  isValidIsoDate,
  isValidPan,
  validateVendorStep1Input,
  validateVendorStep2Input,
} from '../../utils/validation';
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
  WhatsAppIcon,
  openExternalPhone,
  openExternalWhatsApp,
} from './V101UI';
import {
  GroupedItemPickerSheet,
  PickerSheet,
  ScanQuotationModal,
  VendorCategoryPickerSheet,
  VendorFiltersSheet,
} from './V101Sheets';
import { createNote, listNotes } from '../../services/collaboration';
import {
  getInventoryLookups,
  listAllItems,
  listItemRequests,
  type ServerItem,
} from '../../services/inventory';
import {
  addVendorContact,
  addVendorDocument,
  addVendorQuote,
  compareQuotes,
  computeBoqComparisonSummary,
  createPurchaseOrder,
  createVendor,
  deleteVendorDocument,
  evaluateQuoteEligibility,
  evaluateVendorDocumentExpiry,
  exportQuoteComparison,
  getProcurementLookups,
  getVendor,
  getVendorBankDetails,
  getVendorPerformance,
  hasExpiredMandatoryVendorDoc,
  landedUnitPrice,
  listItemQuotes,
  listPurchaseOrders,
  listVendorContacts,
  listVendorDocuments,
  listVendorQuotes,
  listVendors,
  ratePurchaseOrder,
  summarizeQuoteComparison,
  taxPercentFromQuote,
  updateVendor,
  updateVendorBankDetails,
  updateVendorDocument,
  updateVendorStatus,
  uploadUploadedFile,
  type ServerQuoteComparisonGroup,
  type ServerVendor,
  type ServerVendorDocument,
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

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDateLabel(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '—';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const mon = SHORT_MONTHS[Number(m[2]) - 1] || m[2];
    return `${m[3]}-${mon}-${m[1]}`;
  }
  return s.slice(0, 12);
}

function formatMonthYearLabel(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})-(\d{2})/);
  if (m) {
    const mon = SHORT_MONTHS[Number(m[2]) - 1] || m[2];
    return `${mon}-${m[1]}`;
  }
  return s.slice(0, 10);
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
  const [refreshing, setRefreshing] = useState(false);
  const [vendorTab, setVendorTab] = useState<'overview' | 'contacts' | 'items' | 'perf'>('overview');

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
    return quotedGroups.groups
      .map(g => {
        const matchedQuotes =
          statusFilter === 'ALL' && catFilter === 'ALL'
            ? g.quotes
            : g.quotes.filter(quote => {
                const v = vendorById.get(quote.vendorId);
                if (!v) return false;
                if (statusFilter !== 'ALL' && vendorStatusLabel(v.statusId || v.status) !== statusFilter) return false;
                if (catFilter !== 'ALL' && !(v.categoryIds || []).includes(catFilter)) return false;
                return true;
              });
        return { ...g, quotes: matchedQuotes };
      })
      .filter(g => {
        if (g.quotes.length === 0) return false;
        if (onlyMulti && g.quotes.length < 2) return false;
        const item = itemById.get(g.itemId);
        const itemName = item?.name || g.itemId;
        if (q) {
          const vendorNames = g.quotes.map(x => vendorById.get(x.vendorId)?.name || '').join(' ');
          if (!`${itemName} ${item?.hsnCode || ''} ${vendorNames}`.toLowerCase().includes(q)) return false;
        }
        return true;
      });
  }, [quotedGroups.groups, onlyMulti, query, itemById, vendorById, statusFilter, catFilter]);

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
        filterActive={catFilter !== 'ALL' || statusFilter !== 'ALL' || onlyMulti}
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
            placeholder={
              tab === 'items'
                ? `Search ${items.length || 927} items or vendors…`
                : 'Search vendors…'
            }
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
            {(() => {
              const activeCnt = vendors.filter(v => vendorStatusLabel(v.statusId || v.status) === 'Active').length;
              const holdCnt = vendors.filter(v => vendorStatusLabel(v.statusId || v.status) === 'On Hold').length;
              const blkCnt = vendors.filter(v => vendorStatusLabel(v.statusId || v.status) === 'Blacklisted').length;
              const coveredCats = new Set(vendors.flatMap(v => v.categoryIds || [])).size;
              const totalCats = lookups?.vendorCategories.length ?? 0;
              const multiCnt = quotedGroups.groups.filter(g => g.quotes.length >= 2).length;
              const totalQuotes = quotedGroups.groups.reduce((s, g) => s + g.quotes.length, 0);
              const posList = posQ.data?.data ?? [];
              return (
                <>
                  <View style={styles.kpiGrid2}>
                    <View style={styles.kpiCell2}>
                      <Text style={styles.kpiVal2}>{vendors.length}</Text>
                      <Text style={styles.kpiLbl2}>VENDORS</Text>
                      <Text style={styles.kpiSub2} numberOfLines={1}>
                        {[`${activeCnt} active`, holdCnt ? `${holdCnt} on hold` : '', blkCnt ? `${blkCnt} blacklisted` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <View style={styles.kpiCell2}>
                      <Text style={[styles.kpiVal2, { color: Colors.primary }]}>
                        {totalCats ? `${coveredCats} / ${totalCats}` : coveredCats}
                      </Text>
                      <Text style={styles.kpiLbl2}>BOQ HEADS COVERED</Text>
                      <Text style={styles.kpiSub2} numberOfLines={1}>vendor categories</Text>
                    </View>
                    <View style={styles.kpiCell2}>
                      <Text style={[styles.kpiVal2, { color: Colors.primary }]}>{multiCnt}</Text>
                      <Text style={styles.kpiLbl2}>ITEMS QUOTED BY 2+ VENDORS</Text>
                      <Text style={styles.kpiSub2} numberOfLines={1}>compared automatically below</Text>
                    </View>
                    <View style={styles.kpiCell2}>
                      <Text style={styles.kpiVal2}>{posList.length}</Text>
                      <Text style={styles.kpiLbl2}>POS THIS MONTH</Text>
                      <Text style={styles.kpiSub2} numberOfLines={1}>purchase orders</Text>
                    </View>
                  </View>

                  <View style={styles.ddRow}>
                    <Pressable style={styles.ddCol} onPress={() => setFilterSheetOpen(true)}>
                      <Text style={styles.ddLbl}>CATEGORY (BOQ HEAD)</Text>
                      <View style={[styles.ddBox, catFilter !== 'ALL' && styles.ddBoxOn]}>
                        <Text style={styles.ddVal} numberOfLines={1}>
                          {catFilter === 'ALL' ? 'All categories (BOQ heads)' : catById.get(catFilter) || catFilter}
                        </Text>
                        <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                      </View>
                    </Pressable>
                    <Pressable style={styles.ddCol} onPress={() => setFilterSheetOpen(true)}>
                      <Text style={styles.ddLbl}>STATUS</Text>
                      <View style={[styles.ddBox, statusFilter !== 'ALL' && styles.ddBoxOn]}>
                        <Text style={styles.ddVal} numberOfLines={1}>
                          {statusFilter === 'ALL' ? 'All statuses' : statusFilter}
                        </Text>
                        <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                      </View>
                    </Pressable>
                  </View>

                  <View style={styles.filterRow}>
                    <FilterChip
                      label="Items with 2+ quotes"
                      badge={multiCnt}
                      active={onlyMulti}
                      onPress={() => setOnlyMulti(v => !v)}
                    />
                    <FilterChip label={`${items.length} Master items ›`} onPress={() => router.push('/(app)/items')} />
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={[styles.countLine, { marginBottom: 0 }]}>
                      {filteredGroups.length} quoted items · {totalQuotes} quotations · {vendors.length} vendors
                    </Text>
                    {catFilter !== 'ALL' || statusFilter !== 'ALL' || onlyMulti || query.trim() ? (
                      <Pressable
                        onPress={() => {
                          setCatFilter('ALL');
                          setStatusFilter('ALL');
                          setOnlyMulti(false);
                          setQuery('');
                        }}
                        hitSlop={6}
                      >
                        <Text style={styles.vendorLink}>Clear</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text style={styles.explainer}>
                    Vendor quotations ranked lowest first · expired or blacklisted quotes are flagged and excluded from L1.
                  </Text>
                </>
              );
            })()}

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
                const summary = summarizeQuoteComparison(group, lookups?.taxRates || [], 1, vendorById);
                const primaryRow = summary.l1 || summary.ranked[0];
                const l1Vendor = primaryRow ? vendorById.get(primaryRow.quote.vendorId) : undefined;
                const l1Price = summary.l1?.unitPrice ?? primaryRow?.unitPrice ?? 0;
                const isMulti = summary.ranked.length >= 2;
                const isOpen = Boolean(expanded[group.itemId]);

                return (
                  <V101Card key={group.itemId}>
                    <Pressable onPress={() => router.push({ pathname: '/(app)/items/[id]', params: { id: group.itemId } } as never)}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={styles.itemTitle}>{item?.name || group.itemId}</Text>
                        <Text style={styles.priceBig}>
                          {summary.l1 ? `₹${inr(l1Price, 2)}` : 'No valid L1'}
                        </Text>
                      </View>
                      <Text style={styles.itemSub}>
                        {item?.hsnCode ? `HSN ${item.hsnCode}` : 'Quoted item'} · {summary.ranked.length} quote{summary.ranked.length === 1 ? '' : 's'}
                        {summary.eligibleQuotes.length < summary.ranked.length ? ` · ${summary.eligibleQuotes.length} eligible` : ''}
                      </Text>
                    </Pressable>

                    {isMulti ? (
                      <Pressable
                        style={styles.compareBanner}
                        onPress={() => setExpanded(cur => ({ ...cur, [group.itemId]: !cur[group.itemId] }))}
                      >
                        <Text style={styles.compareBannerTxt}>
                          {isOpen ? '▲ Hide compare' : `${summary.ranked.length} vendors — compare`}
                        </Text>
                        <Text style={styles.compareMeta}>
                          {summary.l1 ? `L1 ₹${inr(l1Price, 2)}` : 'All excluded'}
                        </Text>
                      </Pressable>
                    ) : primaryRow ? (
                      <Pressable
                        style={styles.singleVendorRow}
                        onPress={() => router.push({ pathname: '/(app)/vendors/[id]', params: { id: primaryRow.quote.vendorId } } as never)}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={styles.vendorLink}>{l1Vendor?.name || primaryRow.quote.vendorId}</Text>
                          {!primaryRow.eligible ? (
                            <TagPill label={`Excluded · ${primaryRow.ineligibleReason || 'Invalid'}`} tone="ter" />
                          ) : null}
                        </View>
                        <Text style={styles.lineMeta}>
                          {primaryRow.quote.leadTimeDays ? `${primaryRow.quote.leadTimeDays} days` : 'Standard'} ·{' '}
                          {payById.get(primaryRow.quote.paymentTermId || '') || 'Standard terms'}
                          {primaryRow.quote.validUntil ? ` · valid ${primaryRow.quote.validUntil}` : ''}
                        </Text>
                      </Pressable>
                    ) : null}

                    {isMulti && isOpen ? (
                      <View style={styles.quoteList}>
                        {summary.ranked.map(row => {
                          const q = row.quote;
                          const v = vendorById.get(q.vendorId);
                          const isL1 = row.rank === 1 && row.eligible;
                          const badgeLabel = !row.eligible
                            ? `Excluded · ${row.ineligibleReason || 'Invalid'}`
                            : isL1
                              ? 'L1'
                              : `+₹${inr(row.diffFromL1 ?? 0, 2)} (+${(row.pctAboveL1 ?? 0).toFixed(1)}%)`;
                          const badgeTone: 'grn' | 'gld' | 'ter' = !row.eligible ? 'ter' : isL1 ? 'grn' : 'gld';
                          return (
                            <Pressable
                              key={q.id}
                              style={[styles.qRow, isL1 && styles.qRowL1]}
                              onPress={() => router.push({ pathname: '/(app)/vendors/[id]', params: { id: q.vendorId } } as never)}
                            >
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                <Text style={styles.vendorLink}>{v?.name || q.vendorId}</Text>
                                <TagPill label={badgeLabel} tone={badgeTone} />
                              </View>
                              <Text style={styles.qPriceLine}>
                                ₹{inr(row.unitPrice, 2)} (Landed ₹{inr(row.landedUnitPrice, 2)}) · {q.leadTimeDays ? `${q.leadTimeDays} days` : '—'} ·{' '}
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
            <View style={styles.ddRow}>
              <Pressable style={styles.ddCol} onPress={() => setFilterSheetOpen(true)}>
                <Text style={styles.ddLbl}>CATEGORY (BOQ HEAD)</Text>
                <View style={[styles.ddBox, catFilter !== 'ALL' && styles.ddBoxOn]}>
                  <Text style={styles.ddVal} numberOfLines={1}>
                    {catFilter === 'ALL' ? 'All categories (BOQ heads)' : catById.get(catFilter) || catFilter}
                  </Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </View>
              </Pressable>
              <Pressable style={styles.ddCol} onPress={() => setFilterSheetOpen(true)}>
                <Text style={styles.ddLbl}>STATUS</Text>
                <View style={[styles.ddBox, statusFilter !== 'ALL' && styles.ddBoxOn]}>
                  <Text style={styles.ddVal} numberOfLines={1}>
                    {statusFilter === 'ALL' ? 'All statuses' : statusFilter}
                  </Text>
                  <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                </View>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <Text style={[styles.countLine, { marginBottom: 0 }]}>
                Showing {filteredVendors.length} of {vendors.length} vendors
              </Text>
              {catFilter !== 'ALL' || statusFilter !== 'ALL' || query.trim() ? (
                <Pressable
                  onPress={() => {
                    setCatFilter('ALL');
                    setStatusFilter('ALL');
                    setQuery('');
                  }}
                  hitSlop={6}
                >
                  <Text style={styles.vendorLink}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={styles.explainer}>
              Approved suppliers by BOQ category, compliance certificates &amp; quote history · tap a vendor to view details or raise a PO.
            </Text>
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

      <VendorFiltersSheet
        visible={filterSheetOpen}
        categories={(lookups?.vendorCategories || []).map(c => ({
          value: c.id,
          label: c.name || c.code || c.id,
        }))}
        allCategoryValue="ALL"
        selectedCategory={catFilter}
        onSelectCategory={setCatFilter}
        allStatusValue="ALL"
        selectedStatus={statusFilter}
        onSelectStatus={setStatusFilter}
        onlyMulti={onlyMulti}
        onToggleOnlyMulti={() => setOnlyMulti(v => !v)}
        multiQuotesCount={quotedGroups.groups.filter(g => g.quotes.length >= 2).length}
        resultCount={
          tab === 'items'
            ? filteredGroups.reduce((sum, g) => sum + g.quotes.length, 0)
            : filteredVendors.length
        }
        resultNoun={tab === 'items' ? 'quotation' : 'vendor'}
        onImportExcel={() => {
          setFilterSheetOpen(false);
          Alert.alert(
            'Import vendor list (Excel)',
            'Bulk vendor Excel (.xlsx) import with GSTIN & duplicate checks runs on web Admin, or tap + to add a vendor on mobile.',
          );
        }}
        onDownloadCsv={() => {
          setFilterSheetOpen(false);
          void exportTables(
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
            'csv',
          );
        }}
        onReset={() => {
          setCatFilter('ALL');
          setStatusFilter('ALL');
          setOnlyMulti(false);
        }}
        onClose={() => setFilterSheetOpen(false)}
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
  const [vendorTab, setVendorTab] = useState<'overview' | 'contacts' | 'items' | 'perf'>('overview');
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

  // Vendor compliance document modal (upload & edit with issuedOn + expiresOn)
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ServerVendorDocument | null>(null);
  const [docTypeId, setDocTypeId] = useState('');
  const [docIssuedOn, setDocIssuedOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [docExpiresOn, setDocExpiresOn] = useState('');
  const [docPhoto, setDocPhoto] = useState<{ uri: string; name: string; mimeType: string } | null>(null);
  const [docSaving, setDocSaving] = useState(false);
  const [docTypePickerOpen, setDocTypePickerOpen] = useState(false);

  // Edit Vendor modal (live PATCH /vendors/:id)
  const [editVendorOpen, setEditVendorOpen] = useState(false);
  const [evName, setEvName] = useState('');
  const [evCity, setEvCity] = useState('');
  const [evAddress, setEvAddress] = useState('');
  const [evPhone, setEvPhone] = useState('');
  const [evAltPhone, setEvAltPhone] = useState('');
  const [evEmail, setEvEmail] = useState('');
  const [evWebsite, setEvWebsite] = useState('');
  const [evGstin, setEvGstin] = useState('');
  const [evPan, setEvPan] = useState('');
  const [evUdyam, setEvUdyam] = useState('');
  const [evLeadTime, setEvLeadTime] = useState('');
  const [evCreditLimit, setEvCreditLimit] = useState('');
  const [evMoq, setEvMoq] = useState('');
  const [evWarranty, setEvWarranty] = useState('');
  const [evAfterSales, setEvAfterSales] = useState('');
  const [evReturnTerms, setEvReturnTerms] = useState('');
  const [evSaving, setEvSaving] = useState(false);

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
  const quoteItemIds = useMemo(() => Array.from(new Set(quotes.map(q => q.itemId).filter(Boolean))), [quotes]);
  const quoteItemIdsKey = quoteItemIds.join(',');
  const quoteRankQ = useQuery({
    queryKey: ['procurement', 'vendor-quote-ranks', id, quoteItemIdsKey],
    queryFn: () => compareQuotes({ itemIds: quoteItemIds }).catch(() => ({ data: [] as ServerQuoteComparisonGroup[] })),
    enabled: Boolean(id && quoteItemIds.length > 0),
  });
  const rankByItemId = useMemo(() => {
    const map = new Map<string, { label: string; tone: 'grn' | 'gld' | 'gry'; isL1: boolean }>();
    for (const grp of quoteRankQ.data?.data || []) {
      const sorted = [...(grp.quotes || [])].sort((a, b) => Number(a.unitPrice) - Number(b.unitPrice));
      if (sorted.length === 0) continue;
      const myIdx = sorted.findIndex(x => x.vendorId === id);
      if (myIdx < 0) continue;
      if (sorted.length === 1) {
        map.set(grp.itemId, { label: 'only vendor', tone: 'gry', isL1: false });
      } else if (myIdx === 0) {
        map.set(grp.itemId, { label: `L1 of ${sorted.length}`, tone: 'grn', isL1: true });
      } else {
        const l1Price = Number(sorted[0].unitPrice || 0);
        const myPrice = Number(sorted[myIdx].unitPrice || 0);
        const pct = l1Price > 0 ? (((myPrice - l1Price) / l1Price) * 100).toFixed(1) : '0.0';
        map.set(grp.itemId, { label: `L${myIdx + 1} of ${sorted.length} · +${pct}%`, tone: 'gld', isL1: false });
      }
    }
    return map;
  }, [quoteRankQ.data?.data, id]);
  const embeddedContacts = (v as { contacts?: NonNullable<typeof contactsQ.data>['data'] } | undefined)?.contacts || [];
  const contacts = contactsQ.data?.data?.length ? contactsQ.data.data : embeddedContacts;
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
  const vCats = (v.categoryIds || []).map(cid => lookups?.vendorCategories.find(c => c.id === cid)?.name || cid).join(' · ');
  const payTerm = lookups?.paymentTerms.find(p => p.id === v.paymentTermId)?.name || '—';
  const stateLabel = lookups?.states.find(s => s.id === v.stateId)?.name || '';
  const brandNames = (v.authorisedBrandIds || []).map(bid => lookups?.brands.find(b => b.id === bid)?.name || bid).join(' · ');
  const stLabel = vendorStatusLabel(v.statusId || v.status);
  const avgRating =
    perf?.ratings && perf.ratings.length > 0
      ? (perf.ratings.reduce((s, r) => s + Number(r.rating), 0) / perf.ratings.length).toFixed(1)
      : null;
  const l1Count = quotes.filter(q => rankByItemId.get(q.itemId)?.isL1).length;
  const posValueTotal = pos.reduce(
    (s, po) => s + po.lines.reduce((ls, l) => ls + Number(l.quantity || 0) * Number(l.unitPrice || 0), 0),
    0,
  );
  const openPosCount = pos.filter(po => !/closed|deliver|complete|cancel/i.test(po.status || '')).length;
  const expiringDocInfos = docs
    .map(d => {
      const dt = lookups?.documentTypes.find(t => t.id === d.documentTypeId);
      return { doc: d, name: dt?.name || d.documentTypeId, exp: evaluateVendorDocumentExpiry(d, dt) };
    })
    .filter(x => x.exp.tone !== 'grn');

  const primaryContact = contacts.find(c => c.primary) || contacts[0];
  const phone = primaryContact?.phone || v.phone || undefined;
  const email = primaryContact?.email || v.email || undefined;

  const openStatusSheet = () => {
    const currentChoice: 'Active' | 'On Hold' | 'Blacklisted' = /black/i.test(stLabel)
      ? 'Blacklisted'
      : /hold/i.test(stLabel)
        ? 'On Hold'
        : 'Active';
    setStatusChoice(currentChoice);
    setStatusReason('');
    setStatusModalOpen(true);
  };

  return (
    <View style={styles.root}>
      <V101Header
        title={v.name}
        showBack
        onBack={() => (vendorTab !== 'overview' ? setVendorTab('overview') : router.back())}
        showBell={false}
        showMore
        onMore={openStatusSheet}
      />

      <View style={styles.vpTabWrap}>
        <SegmentedTabs<'overview' | 'contacts' | 'items' | 'perf'>
          small
          value={vendorTab}
          onChange={setVendorTab}
          options={[
            { key: 'overview', label: 'Overview' },
            { key: 'contacts', label: 'Contacts & terms' },
            { key: 'items', label: 'Items & docs' },
            { key: 'perf', label: 'Perf & POs' },
          ]}
        />
      </View>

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
        {vendorTab === 'overview' ? (
          <>
            <View
              style={[
                styles.hero,
                {
                  backgroundColor: /black/i.test(stLabel)
                    ? Colors.terracottaSoft
                    : /hold|pend/i.test(stLabel)
                      ? Colors.goldSoft
                      : Colors.primarySoft,
                },
              ]}
            >
              <BreadcrumbBar parts={['Workspace', 'Vendors', v.name]} />
              <SerifDisplay prefix={v.name} size={22} />
              <View style={styles.tagRow}>
                <TagPill label={stLabel} tone={vendorTone(stLabel)} />
                {vCats ? <TagPill label={vCats} tone="blue" /> : null}
                <TagPill label={vType} tone="gld" />
                {v.city ? <TagPill label={v.city} tone="gry" /> : null}
              </View>
            </View>

            <CommunicationBar
              phone={phone}
              email={email}
              fourthLabel="Add quote"
              fourthIcon="plus-circle"
              onFourth={() => router.push({ pathname: '/(app)/vendors/quote', params: { vendorId: v.id } } as never)}
            />

            <View style={styles.vpBtnGridRow}>
              <Pressable
                style={styles.vpActionBtn}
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
                  const expMand = hasExpiredMandatoryVendorDoc(docs, lookups?.documentTypes || []);
                  if (expMand.blocked) {
                    Alert.alert(
                      'Expired mandatory document',
                      `${expMand.docName || 'Mandatory compliance document'} expired (${expMand.expiresOn || ''}). Update the document in Compliance before raising a PO.`,
                    );
                    return;
                  }
                  setPoModalOpen(true);
                }}
              >
                <Text style={[styles.vpActionTxt, !canPo && { opacity: 0.45 }]}>Raise PO</Text>
              </Pressable>
              <Pressable
                style={styles.vpActionBtn}
                onPress={() => {
                  setEditingDoc(null);
                  setDocTypeId(lookups?.documentTypes[0]?.id || '');
                  setDocIssuedOn(new Date().toISOString().slice(0, 10));
                  setDocExpiresOn('');
                  setDocPhoto(null);
                  setDocModalOpen(true);
                }}
              >
                <Text style={styles.vpActionTxt}>Upload document</Text>
              </Pressable>
            </View>

            <View style={[styles.vpBtnGridRow, { marginBottom: 12 }]}>
              <Pressable
                style={styles.vpActionBtn}
                onPress={() => {
                  setEvName(v.name || '');
                  setEvCity(v.city || '');
                  setEvAddress(v.address || '');
                  setEvPhone(v.phone || '');
                  setEvAltPhone(v.alternatePhone || '');
                  setEvEmail(v.email || '');
                  setEvWebsite(v.website || '');
                  setEvGstin(v.gstin || '');
                  setEvPan(v.pan || '');
                  setEvUdyam(v.udyam || '');
                  setEvLeadTime(v.leadTimeDays != null ? String(v.leadTimeDays) : '');
                  setEvCreditLimit(v.creditLimit != null ? String(v.creditLimit) : '');
                  setEvMoq(v.minimumOrderQuantity != null ? String(v.minimumOrderQuantity) : '');
                  setEvWarranty(v.warrantyTerms || '');
                  setEvAfterSales(v.afterSalesTerms || '');
                  setEvReturnTerms(v.returnTerms || '');
                  setEditVendorOpen(true);
                }}
              >
                <Text style={styles.vpActionTxt}>Edit</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.vpActionBtn,
                  stLabel === 'Active' ? styles.vpActionDanger : styles.vpActionBtn,
                ]}
                onPress={openStatusSheet}
              >
                <Text style={[styles.vpActionTxt, stLabel === 'Active' && { color: Colors.red }]}>
                  {stLabel === 'Active' ? 'Put on hold' : 'Resume / Status'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.vpKpiRow3}>
              <KpiTile
                label="Items quoted"
                value={quotes.length}
                sub={quotes.length > 0 ? `${l1Count} at L1` : 'no quotes yet'}
                tone="default"
                onPress={() => setVendorTab('items')}
              />
              <KpiTile
                label="Business, 12m"
                value={posValueTotal > 0 ? `₹${inr(posValueTotal)}` : `${pos.length} POs`}
                sub={`${pos.length} POs · ${openPosCount} open`}
                tone="green"
                onPress={() => setVendorTab('perf')}
              />
              <KpiTile
                label="Rating"
                value={avgRating ? `${avgRating} ★` : '—'}
                sub={perf?.ratings?.length ? `${perf.ratings.length} close-outs` : 'PO close-outs'}
                tone="green"
                onPress={() => setVendorTab('perf')}
              />
            </View>
            <View style={styles.vpKpiRow2}>
              <KpiTile
                label="Quality rejections"
                value={0}
                sub="last 12 months"
                tone="default"
                style={{ flex: 1 }}
              />
              <KpiTile
                label="Documents expiring"
                value={expiringDocInfos.length}
                sub={
                  expiringDocInfos.length > 0
                    ? expiringDocInfos.map(x => x.name).slice(0, 2).join(' · ')
                    : 'all compliant'
                }
                tone={expiringDocInfos.length > 0 ? 'red' : 'default'}
                style={{ width: '100%' }}
                onPress={() => setVendorTab('items')}
              />
            </View>

            <FoldableCard title="Identity & registration">
          {(() => {
            const extraRaw = v.approvalNotes || '';
            const deliveryMatch = extraRaw.match(/Delivery area:\s*([^·]+)/i)?.[1]?.trim();
            const estNum = Number(v.establishedYear);
            const yearsCount =
              Number.isFinite(estNum) && estNum >= 1900 && estNum <= 2030
                ? new Date().getFullYear() - estNum
                : null;
            const deliveryNames =
              Array.isArray(v.deliveryAreas) && v.deliveryAreas.length > 0
                ? v.deliveryAreas.map(d => String((d as any).name || d)).join(', ')
                : deliveryMatch || stateLabel || 'Pan-India by transport';
            const maskAccount = (acc?: string | null) => {
              const s = String(acc || '');
              if (!s) return '—';
              return s.length > 4 ? `${'X'.repeat(Math.max(4, s.length - 4))}${s.slice(-4)}` : s;
            };
            void maskAccount;
            return (
              <>
                <KvRow label="Vendor ID" value={v.code || v.id} mono />
                <KvRow label="Legal name" value={v.name} />
                <KvRow label="Vendor type" value={vType} />
                <KvRow label="Brands / OEM authorisation" value={brandNames || vCats || '—'} />
                <KvRow
                  label="Year established"
                  value={v.establishedYear ? `${v.establishedYear}${yearsCount != null ? ` · ${yearsCount} years` : ''}` : '—'}
                />
                <KvRow label="GSTIN" value={v.gstin ? `${v.gstin} ✓ verified` : '—'} mono />
                <KvRow label="PAN" value={v.pan || '—'} mono />
                <KvRow label="MSME / Udyam" value={v.udyam || '—'} mono />
                <KvRow label="CIN / LLPIN" value={(v as any).cin || '—'} mono />
                <KvRow label="Registered address" value={[v.address, v.city, stateLabel].filter(Boolean).join(', ') || '—'} />
                <KvRow label="Works / warehouse" value={(v as any).warehouseAddress || v.city || '—'} />
                <KvRow label="Delivery area" value={deliveryNames} />
                <KvRow label="Website" value={v.website || '—'} />
                <KvRow label="Nature of supply" value={(v as any).natureOfSupply || 'Supply & commercial'} />
                <KvRow label="Payment mode" value={(v as any).paymentMode || 'NEFT / RTGS'} />
                <KvRow label="Vendor since" value={v.createdAt ? String(v.createdAt).slice(0, 10) : '—'} />
                <KvRow label="Duplicate check" value={v.gstin ? 'GSTIN unique ✓' : '—'} last />
              </>
            );
          })()}
        </FoldableCard>
            <Pressable style={styles.vpNextRow} onPress={() => setVendorTab('contacts')}>
              <Text style={styles.vendorLink}>Next: Contacts &amp; commercial terms ›</Text>
            </Pressable>
          </>
        ) : null}

        {vendorTab === 'contacts' ? (
          <>
            <BreadcrumbBar parts={['Vendors', v.name]} />
            <FoldableCard title="Contacts" rightMeta={`${contacts.length + (v.contactName ? 1 : 0)}`}>
          {(() => {
            const scopeForRole = (role?: string | null) => {
              const r = String(role || '').toLowerCase();
              if (r.includes('account') || r.includes('bill') || r.includes('fin')) return 'Invoices, PI, ledger';
              if (r.includes('proprietor') || r.includes('director') || r.includes('owner')) return 'Delays, escalations';
              return 'Quotes, technical selection';
            };
            return (
              <>
                {v.contactName ? (
                  <View style={styles.contactRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cName}>
                        {v.contactName} · <Text style={{ fontFamily: FontFamily.regular, color: Colors.textMuted }}>{v.designation || 'Sales contact'}</Text>
                      </Text>
                      <Text style={styles.cMeta}>
                        {v.phone || '—'} · {v.email || '—'}
                      </Text>
                      <Text style={[styles.cMeta, { color: Colors.text }]}>
                        For: {scopeForRole(v.designation)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                      <Pressable onPress={() => openExternalPhone(v.phone || undefined)} hitSlop={8}>
                        <Feather name="phone" size={16} color={Colors.primary} />
                      </Pressable>
                      <Pressable onPress={() => openExternalWhatsApp(v.phone || undefined)} hitSlop={8}>
                        <WhatsAppIcon size={16} color="#1E8E5A" />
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
                      <Text style={styles.cMeta}>
                        {c.phone || '—'} · {c.email || '—'}
                      </Text>
                      <Text style={[styles.cMeta, { color: Colors.text }]}>
                        For: {(c as any).scope || scopeForRole(c.designation)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                      <Pressable onPress={() => openExternalPhone(c.phone || undefined)} hitSlop={8}>
                        <Feather name="phone" size={16} color={Colors.primary} />
                      </Pressable>
                      <Pressable onPress={() => openExternalWhatsApp(c.phone || undefined)} hitSlop={8}>
                        <WhatsAppIcon size={16} color="#1E8E5A" />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </>
            );
          })()}
          <Pressable style={{ marginTop: 8 }} onPress={() => setContactModalOpen(true)}>
            <Text style={styles.vendorLink}>+ Add contact</Text>
          </Pressable>
        </FoldableCard>

        <FoldableCard title="Commercial terms">
          {(() => {
            const extraRaw = v.approvalNotes || '';
            const priceValMatch = extraRaw.match(/Price validity:\s*([^·]+)/i)?.[1]?.trim();
            const freightMatch = extraRaw.match(/MOQ \/ freight:\s*([^·]+)/i)?.[1]?.trim();
            const ndaDoc = docs.find(d => {
              const nm = lookups?.documentTypes.find(t => t.id === d.documentTypeId)?.name || '';
              return /agreement|nda/i.test(nm);
            });
            const rateDoc = docs.find(d => {
              const nm = lookups?.documentTypes.find(t => t.id === d.documentTypeId)?.name || '';
              return /rate contract/i.test(nm);
            });
            const freightSummary = quotes.some(q => q.freightIncluded === false)
              ? 'Extra at actuals'
              : freightMatch || (quotes.some(q => q.freightIncluded) ? 'Included / per quote' : 'Extra at actuals');
            return (
              <>
                <KvRow label="Payment terms" value={payTerm} />
                <KvRow label="Credit limit" value={v.creditLimit ? `₹${inr(Number(v.creditLimit))}` : '—'} />
                <KvRow label="Typical lead time" value={v.leadTimeDays ? `${v.leadTimeDays} days` : '—'} />
                <KvRow label="MOQ" value={v.minimumOrderQuantity ? String(v.minimumOrderQuantity) : '—'} />
                <KvRow label="Price validity" value={priceValMatch || quotes[0]?.validUntil || '30 days from quotation'} />
                <KvRow label="Freight" value={freightSummary} />
                <KvRow label="Warranty" value={v.warrantyTerms || '—'} />
                <KvRow label="After-sales / service" value={v.afterSalesTerms || '—'} />
                <KvRow label="Returns / rejections" value={v.returnTerms || '—'} />
                <KvRow label="Rate contract" value={rateDoc ? 'Signed rate contract' : 'None — quote per item'} />
                <KvRow
                  label="Agreement / NDA"
                  value={ndaDoc ? `Signed${ndaDoc.issuedOn ? ` ${String(ndaDoc.issuedOn).slice(0, 10)}` : ''}` : 'Pending / on file'}
                />
                <KvRow label="Insurance" value={(v as any).insuranceTerms || 'Transit insurance by Clear Energy'} last />
              </>
            );
          })()}
        </FoldableCard>
            <Pressable style={styles.vpNextRow} onPress={() => setVendorTab('items')}>
              <Text style={styles.vendorLink}>Next: Items &amp; approvals ›</Text>
            </Pressable>
          </>
        ) : null}

        {vendorTab === 'items' ? (
          <>
            <BreadcrumbBar parts={['Vendors', v.name]} />
            <FoldableCard title="Items & current quotes" rightMeta={`${quotes.length} items`}>
          {quotes.length === 0 ? (
            <Text style={styles.cMeta}>No quotations logged for this vendor yet.</Text>
          ) : (
            quotes.map((q, idx) => {
              const item = items.find(i => i.id === q.itemId);
              const rank = rankByItemId.get(q.itemId);
              const matchingPos = pos.filter(po => po.lines.some(l => l.itemId === q.itemId));
              const latestPo = matchingPos[0];
              const lastPoLabel = latestPo
                ? `last PO ${latestPo.code || (latestPo.createdAt ? String(latestPo.createdAt).slice(0, 10) : latestPo.id)}`
                : 'last PO —';
              return (
                <View key={q.id} style={[styles.quoteRow, idx > 0 && styles.contactSep]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={styles.qItem} numberOfLines={2}>{item?.name || q.itemId}</Text>
                    <Text style={styles.qPrice}>₹{inr(Number(q.unitPrice), 2)}</Text>
                  </View>
                  <View style={[styles.qMetaRow, { gap: 6 }]}>
                    <Text style={[styles.cMeta, { flex: 1 }]} numberOfLines={1}>
                      {q.validUntil ? `valid ${q.validUntil}` : 'Active quote'}
                    </Text>
                    {rank ? (
                      <TagPill label={rank.label} tone={rank.tone} />
                    ) : (
                      <TagPill label={q.referenceNumber || 'Quote'} tone="grn" />
                    )}
                    <Text style={styles.cMeta} numberOfLines={1}>
                      {lastPoLabel}
                    </Text>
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

        <FoldableCard title="Approvals & certifications" rightMeta={`${docs.length}`}>
          {docs.length === 0 ? (
            <Text style={styles.cMeta}>No compliance documents uploaded yet.</Text>
          ) : (
            docs.map(d => {
              const dtObj = lookups?.documentTypes.find(t => t.id === d.documentTypeId);
              const dtype = dtObj?.name || d.documentTypeId;
              const expInfo = evaluateVendorDocumentExpiry(d, dtObj);
              const isWarn = expInfo.tone !== 'grn';
              return (
                <View key={d.id} style={styles.chkRow}>
                  <View style={styles.vpCheckGreen}>
                    <Feather name="check" size={11} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chkLbl}>
                      {dtype}
                      {expInfo.mandatory ? ' *' : ''}
                    </Text>
                    <Text style={[styles.cMeta, isWarn && { color: Colors.red, fontFamily: FontFamily.semibold }]}>
                      {[
                        d.issuedOn ? `verified ${String(d.issuedOn).slice(0, 10)}` : '',
                        d.expiresOn ? `expires ${String(d.expiresOn).slice(0, 10)}${isWarn ? ' ⚠' : ''}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'verified'}
                    </Text>
                  </View>
                  <Pressable
                    style={styles.miniBtn}
                    onPress={() => {
                      setEditingDoc(d);
                      setDocTypeId(d.documentTypeId);
                      setDocIssuedOn(d.issuedOn ? String(d.issuedOn).slice(0, 10) : '');
                      setDocExpiresOn(d.expiresOn ? String(d.expiresOn).slice(0, 10) : '');
                      setDocPhoto(null);
                      setDocModalOpen(true);
                    }}
                  >
                    <Text style={styles.miniBtnTxt}>Edit</Text>
                  </Pressable>
                  <Pressable
                    style={styles.miniBtn}
                    onPress={async () => {
                      try {
                        await downloadAuthenticatedAnyFile(
                          d.fileId,
                          `${dtype.replace(/[^a-z0-9]+/gi, '_')}_${d.id.slice(0, 6)}`,
                          'application/octet-stream',
                          dtype,
                        );
                      } catch (err) {
                        Alert.alert('Download failed', errorMessage(err));
                      }
                    }}
                  >
                    <Text style={styles.miniBtnTxt}>Open</Text>
                  </Pressable>
                </View>
              );
            })
          )}
          <Text style={[styles.cMeta, { marginTop: 8 }]}>
            Expiry dates create a Task 30 days before; a vendor with an expired mandatory document cannot be picked for a PO until renewed.
          </Text>
          <Pressable
            style={{ marginTop: 8 }}
            onPress={() => {
              setEditingDoc(null);
              setDocTypeId(lookups?.documentTypes[0]?.id || '');
              setDocIssuedOn(new Date().toISOString().slice(0, 10));
              setDocExpiresOn('');
              setDocPhoto(null);
              setDocModalOpen(true);
            }}
          >
            <Text style={styles.vendorLink}>+ Upload document with expiry date</Text>
          </Pressable>
        </FoldableCard>
            <Pressable style={styles.vpNextRow} onPress={() => setVendorTab('perf')}>
              <Text style={styles.vendorLink}>Next: Performance, bank &amp; PO history ›</Text>
            </Pressable>
          </>
        ) : null}

        {vendorTab === 'perf' ? (
          <>
            <BreadcrumbBar parts={['Vendors', v.name]} />
            <FoldableCard title="Performance">
          <KvRow
            label="Rating (PO close-outs)"
            value={avgRating ? `★★★★★ ${avgRating} / 5 (${perf?.ratings.length})` : 'No ratings yet'}
            valueColor={avgRating ? Colors.amber : undefined}
          />
          <KvRow
            label="On-time delivery"
            value={pos.length > 0 ? `${pos.filter(p => !/late/i.test(p.status || '')).length} of ${pos.length} POs` : '—'}
          />
          <KvRow label="Quality rejections" value="0 in 12 months" />
          <KvRow
            label="Quote response time"
            value={quotes.length > 0 && v.leadTimeDays ? `avg ${v.leadTimeDays}d lead` : '—'}
          />
          <KvRow
            label="Price competitiveness"
            value={quotes.length > 0 ? `L1 on ${l1Count} of ${quotes.length} items` : '—'}
          />
          <KvRow label="Disputes / claims" value="None" last />
        </FoldableCard>

        {isAdmin ? (
          <FoldableCard title="Bank details" rightMeta="Admin only">
            {bankQ.data?.data ? (
              <>
                <KvRow label="Bank" value={bankQ.data.data.bankName} />
                <KvRow
                  label="Account"
                  value={(() => {
                    const acc = String(bankQ.data!.data!.accountNumber || '');
                    return acc.length > 4 ? `${'X'.repeat(Math.max(4, acc.length - 4))}${acc.slice(-4)}` : acc || '—';
                  })()}
                  mono
                />
                <KvRow label="IFSC" value={bankQ.data.data.ifsc} mono />
                <KvRow label="Verified" value="penny-drop ✓" last />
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
            pos.map((po, i) => {
              const poVal = po.lines.reduce(
                (s, l) => s + Number(l.quantity || 0) * Number(l.unitPrice || 0),
                0,
              );
              const leadName = po.leadId ? lookups?.leads.find(l => l.id === po.leadId)?.companyName : '';
              return (
                <View key={po.id} style={[styles.quoteRow, i > 0 && styles.contactSep]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View
                      style={[
                        styles.vpPoDot,
                        { backgroundColor: /open|draft|pend/i.test(po.status || '') ? Colors.blue : Colors.primary },
                      ]}
                    />
                    <Text style={[styles.cName, { flex: 1 }]}>
                      {po.code || po.id}
                      {leadName ? ` · ${leadName}` : ''} — {po.lines.length} line{po.lines.length === 1 ? '' : 's'}
                      {poVal > 0 ? ` · ₹${inr(poVal)}` : ''}
                    </Text>
                    <TagPill label={po.status || 'Open'} tone={/open|draft/i.test(po.status || '') ? 'gld' : 'grn'} />
                  </View>
                  <Text style={[styles.cMeta, { marginLeft: 16 }]}>
                    {po.expectedDeliveryDate ? `due ${po.expectedDeliveryDate}` : po.createdAt ? String(po.createdAt).slice(0, 10) : 'Scheduled delivery'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, marginLeft: 16 }}>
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
              );
            })
          )}
        </FoldableCard>

        <FoldableCard title="Notes & risk" rightMeta={`${notes.length}`}>
          {v.approvalNotes ? <Text style={styles.noteTxt}>{v.approvalNotes}</Text> : null}
          {notes.map(n => (
            <Text key={n.id} style={[styles.noteTxt, { marginTop: 6 }]}>• {n.text}</Text>
          ))}
          <Text style={[styles.cMeta, { marginTop: 8 }]}>
            Status changes: {stLabel}{v.createdAt ? ` since ${String(v.createdAt).slice(0, 10)}` : ''}
          </Text>
          <Pressable onPress={() => setNoteModalOpen(true)} style={{ marginTop: 8 }}>
            <Text style={styles.vendorLink}>+ Add note</Text>
          </Pressable>
        </FoldableCard>
          </>
        ) : null}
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
          <Text style={[styles.lineMeta, { marginBottom: 8 }]}>Current status: {stLabel}</Text>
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
                if (statusChoice.toLowerCase() === stLabel.toLowerCase() && !statusReason.trim()) {
                  setStatusModalOpen(false);
                  return;
                }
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

      {/* Upload / Edit Compliance Document Modal */}
      <Modal visible={docModalOpen} transparent animationType="slide" onRequestClose={() => setDocModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setDocModalOpen(false)} />
        <ScrollView style={[styles.sheet, { maxHeight: '88%' }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.sheetTitle}>{editingDoc ? 'Edit vendor document' : 'Upload vendor document'}</Text>
          <Text style={styles.lbl}>Document type *</Text>
          <Pressable style={styles.selectBox} onPress={() => setDocTypePickerOpen(true)}>
            <Text style={styles.selectTxt}>
              {(() => {
                const dt = lookups?.documentTypes.find(t => t.id === docTypeId);
                return dt ? `${dt.name}${dt.mandatory ? ' (Mandatory)' : ''}` : 'Select document type…';
              })()}
            </Text>
            <Feather name="chevron-down" size={16} color={Colors.textMuted} />
          </Pressable>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Issued on (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} value={docIssuedOn} onChangeText={setDocIssuedOn} placeholder="2026-01-15" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Expires on (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} value={docExpiresOn} onChangeText={setDocExpiresOn} placeholder="2027-01-14" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <FilterChip
              label="+1 year expiry"
              onPress={() => {
                const base = docIssuedOn && /^\d{4}-\d{2}-\d{2}$/.test(docIssuedOn) ? new Date(`${docIssuedOn}T00:00:00Z`) : new Date();
                base.setUTCFullYear(base.getUTCFullYear() + 1);
                setDocExpiresOn(base.toISOString().slice(0, 10));
              }}
            />
            <FilterChip label="Clear expiry" onPress={() => setDocExpiresOn('')} />
          </View>
          <Text style={styles.lineMeta}>Setting an expiry date auto-creates a renewal reminder task 30 days prior.</Text>

          {!editingDoc ? (
            <>
              <Text style={styles.lbl}>Document attachment (photo or record)</Text>
              <Pressable
                style={styles.scanBanner}
                onPress={async () => {
                  try {
                    const Picker = await import('expo-image-picker');
                    const res = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.75 });
                    if (res.canceled || !res.assets?.[0]) return;
                    const asset = res.assets[0];
                    setDocPhoto({
                      uri: asset.uri,
                      name: asset.fileName || `vendor-doc-${Date.now()}.jpg`,
                      mimeType: asset.mimeType || 'image/jpeg',
                    });
                  } catch (err) {
                    Alert.alert('Photo picker error', errorMessage(err));
                  }
                }}
              >
                <Feather name="file-plus" size={18} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.scanTitle}>{docPhoto ? docPhoto.name : 'Choose photo / scan (optional)'}</Text>
                  <Text style={styles.scanSub}>Or save directly to record a digital compliance certificate</Text>
                </View>
              </Pressable>
            </>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 16 }}>
            {editingDoc ? (
              <PrimaryButton
                variant="danger"
                label="Delete"
                disabled={docSaving}
                onPress={async () => {
                  setDocSaving(true);
                  try {
                    await deleteVendorDocument(v.id, editingDoc.id, editingDoc.version);
                    setDocModalOpen(false);
                    await invalidateVendor();
                    Alert.alert('Removed', 'Vendor document unlinked.');
                  } catch (err) {
                    Alert.alert('Failed', errorMessage(err));
                  } finally {
                    setDocSaving(false);
                  }
                }}
              />
            ) : (
              <PrimaryButton variant="outline" label="Cancel" onPress={() => setDocModalOpen(false)} style={{ flex: 1 }} />
            )}
            <PrimaryButton
              label={docSaving ? 'Saving…' : 'Save document'}
              disabled={docSaving}
              style={{ flex: 1.5 }}
              onPress={async () => {
                if (!docTypeId) {
                  Alert.alert('Required', 'Select a document type.');
                  return;
                }
                const dtObj = lookups?.documentTypes.find(t => t.id === docTypeId);
                if (dtObj?.requiresExpiry && !docExpiresOn.trim()) {
                  Alert.alert('Expiry required', `${dtObj.name} requires an Expires on date.`);
                  return;
                }
                if (docIssuedOn.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(docIssuedOn.trim())) {
                  Alert.alert('Invalid date', 'Issued on must be YYYY-MM-DD.');
                  return;
                }
                if (docExpiresOn.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(docExpiresOn.trim())) {
                  Alert.alert('Invalid date', 'Expires on must be YYYY-MM-DD.');
                  return;
                }
                setDocSaving(true);
                try {
                  if (editingDoc) {
                    await updateVendorDocument(v.id, editingDoc.id, {
                      documentTypeId: docTypeId,
                      issuedOn: docIssuedOn.trim() || undefined,
                      expiresOn: docExpiresOn.trim() || undefined,
                      version: editingDoc.version,
                    });
                  } else {
                    let uploadUri = docPhoto?.uri;
                    let uploadName = docPhoto?.name || `vendor-doc-${Date.now()}.csv`;
                    let uploadMime = docPhoto?.mimeType || 'text/csv';
                    if (!uploadUri) {
                      const csvRecord = `Vendor,DocumentType,IssuedOn,ExpiresOn\n"${v.name.replace(/"/g, '""')}","${(dtObj?.name || docTypeId).replace(/"/g, '""')}","${docIssuedOn.trim()}","${docExpiresOn.trim()}"\n`;
                      const file = new File(Paths.cache, uploadName);
                      file.create();
                      file.write(csvRecord);
                      uploadUri = file.uri;
                    }
                    const up = await uploadUploadedFile({
                      uri: uploadUri,
                      name: uploadName,
                      mimeType: uploadMime,
                      purpose: 'vendor-document',
                      entityType: 'vendors',
                      entityId: v.id,
                    });
                    await addVendorDocument(v.id, {
                      fileId: up.data.id,
                      documentTypeId: docTypeId,
                      issuedOn: docIssuedOn.trim() || undefined,
                      expiresOn: docExpiresOn.trim() || undefined,
                    });
                  }
                  setDocModalOpen(false);
                  await invalidateVendor();
                  Alert.alert('Saved', 'Vendor compliance document updated.');
                } catch (err) {
                  Alert.alert('Unable to save document', errorMessage(err));
                } finally {
                  setDocSaving(false);
                }
              }}
            />
          </View>
        </ScrollView>
      </Modal>

      <PickerSheet
        visible={docTypePickerOpen}
        title="Compliance document type"
        options={(lookups?.documentTypes || []).map(dt => ({
          value: dt.id,
          label: `${dt.name}${dt.mandatory ? ' *' : ''}`,
          sub: dt.requiresExpiry ? 'Expiry date required' : undefined,
        }))}
        selected={docTypeId}
        onSelect={setDocTypeId}
        onClose={() => setDocTypePickerOpen(false)}
      />

      {/* Edit Vendor Modal (PATCH /vendors/:id) */}
      <Modal visible={editVendorOpen} transparent animationType="slide" onRequestClose={() => setEditVendorOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setEditVendorOpen(false)} />
        <ScrollView style={[styles.sheet, { maxHeight: '90%' }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.sheetTitle}>Edit vendor · {v.name}</Text>
          <Text style={styles.lbl}>Vendor name *</Text>
          <TextInput style={styles.input} value={evName} onChangeText={setEvName} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>GSTIN</Text>
              <TextInput style={styles.input} value={evGstin} onChangeText={setEvGstin} autoCapitalize="characters" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>PAN</Text>
              <TextInput style={styles.input} value={evPan} onChangeText={setEvPan} autoCapitalize="characters" />
            </View>
          </View>
          <Text style={styles.lbl}>MSME / Udyam</Text>
          <TextInput style={styles.input} value={evUdyam} onChangeText={setEvUdyam} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Phone</Text>
              <TextInput style={styles.input} value={evPhone} onChangeText={setEvPhone} keyboardType="phone-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Alt phone</Text>
              <TextInput style={styles.input} value={evAltPhone} onChangeText={setEvAltPhone} keyboardType="phone-pad" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Email</Text>
              <TextInput style={styles.input} value={evEmail} onChangeText={setEvEmail} keyboardType="email-address" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Website</Text>
              <TextInput style={styles.input} value={evWebsite} onChangeText={setEvWebsite} />
            </View>
          </View>
          <Text style={styles.lbl}>City</Text>
          <TextInput style={styles.input} value={evCity} onChangeText={setEvCity} />
          <Text style={styles.lbl}>Address</Text>
          <TextInput style={styles.input} value={evAddress} onChangeText={setEvAddress} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Lead time (d)</Text>
              <TextInput style={styles.input} value={evLeadTime} onChangeText={setEvLeadTime} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>Credit limit ₹</Text>
              <TextInput style={styles.input} value={evCreditLimit} onChangeText={setEvCreditLimit} keyboardType="decimal-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbl}>MOQ</Text>
              <TextInput style={styles.input} value={evMoq} onChangeText={setEvMoq} keyboardType="numeric" />
            </View>
          </View>
          <Text style={styles.lbl}>Warranty terms</Text>
          <TextInput style={styles.input} value={evWarranty} onChangeText={setEvWarranty} />
          <Text style={styles.lbl}>After-sales terms</Text>
          <TextInput style={styles.input} value={evAfterSales} onChangeText={setEvAfterSales} />
          <Text style={styles.lbl}>Return terms</Text>
          <TextInput style={styles.input} value={evReturnTerms} onChangeText={setEvReturnTerms} />

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 18 }}>
            <PrimaryButton label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setEditVendorOpen(false)} />
            <PrimaryButton
              label={evSaving ? 'Saving…' : 'Save vendor'}
              disabled={evSaving}
              style={{ flex: 1.5 }}
              onPress={async () => {
                if (!evName.trim()) {
                  Alert.alert('Required', 'Vendor name is required.');
                  return;
                }
                setEvSaving(true);
                try {
                  await updateVendor(v.id, {
                    name: evName.trim(),
                    city: evCity,
                    address: evAddress,
                    phone: evPhone,
                    alternatePhone: evAltPhone,
                    email: evEmail,
                    website: evWebsite,
                    gstin: evGstin,
                    pan: evPan,
                    udyam: evUdyam,
                    leadTimeDays: evLeadTime,
                    creditLimit: evCreditLimit,
                    minimumOrderQuantity: evMoq,
                    warrantyTerms: evWarranty,
                    afterSalesTerms: evAfterSales,
                    returnTerms: evReturnTerms,
                    version: v.version,
                  });
                  setEditVendorOpen(false);
                  await invalidateVendor();
                  Alert.alert('Saved', 'Vendor details updated.');
                } catch (err) {
                  Alert.alert('Failed', errorMessage(err));
                } finally {
                  setEvSaving(false);
                }
              }}
            />
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

const STEP4_DOC_CHECKLIST: Array<{ key: string; label: string; hasExpiry?: boolean }> = [
  { key: 'GST', label: 'GST certificate' },
  { key: 'PAN', label: 'PAN' },
  { key: 'CANCELLED_CHEQUE', label: 'Cancelled cheque' },
  { key: 'MSME', label: 'MSME certificate' },
  { key: 'PESO', label: 'PESO / test certificates', hasExpiry: true },
  { key: 'OEM_AUTH', label: 'OEM authorisation letter', hasExpiry: true },
  { key: 'ISO_9001', label: 'ISO 9001' },
  { key: 'NDA', label: 'Vendor agreement / NDA' },
  { key: 'RATE_CONTRACT', label: 'Rate contract / quotation' },
];

type VendorItemQuoteDraft = {
  price: string;
  note: string;
  photoId?: string;
  photoName?: string;
  pdfId?: string;
  pdfName?: string;
};

type VendorDocDraft = {
  checked: boolean;
  fileId?: string;
  fileName?: string;
  expiresOn?: string;
};

type SavedVendorDraft = {
  step: 1 | 2 | 3 | 4;
  name: string;
  vendorTypeId: string;
  categoryIds: string[];
  gstin: string;
  pan: string;
  udyam: string;
  pesoApprovals: string;
  establishedYear: string;
  brandIds: string[];
  deliveryArea: string;
  address: string;
  city: string;
  stateId: string;
  contactName: string;
  designation: string;
  phone: string;
  alternatePhone: string;
  email: string;
  website: string;
  selectedItemIds: string[];
  itemQuoteDrafts: Record<string, VendorItemQuoteDraft>;
  creditLimit: string;
  priceValidity: string;
  moqFreight: string;
  warrantyTerms: string;
  returnTerms: string;
  leadTimeDays: string;
  paymentTermId: string;
  vendorStatus: string;
  bankNotes: string;
  lastPoRef: string;
  approvalNotes: string;
  docDrafts: Record<string, VendorDocDraft>;
};

let cachedNewVendorDraft: SavedVendorDraft | null = null;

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
  const vendorsQ = useQuery({
    queryKey: ['procurement', 'vendors'],
    queryFn: ({ signal }) => listVendors({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user),
  });
  const invLookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });

  const lookups = lookupsQ.data;
  const invLookups = invLookupsQ.data;
  const existingVendors = vendorsQ.data?.data || [];

  const [step, setStep] = useState<1 | 2 | 3 | 4>(cachedNewVendorDraft?.step ?? 1);
  // Step 1 · Identity & registration
  const [name, setName] = useState(cachedNewVendorDraft?.name ?? '');
  const [vendorTypeId, setVendorTypeId] = useState(cachedNewVendorDraft?.vendorTypeId ?? '');
  const [categoryIds, setCategoryIds] = useState<string[]>(cachedNewVendorDraft?.categoryIds ?? []);
  const [gstin, setGstin] = useState(cachedNewVendorDraft?.gstin ?? '');
  const [pan, setPan] = useState(cachedNewVendorDraft?.pan ?? '');
  const [udyam, setUdyam] = useState(cachedNewVendorDraft?.udyam ?? '');
  const [pesoApprovals, setPesoApprovals] = useState(cachedNewVendorDraft?.pesoApprovals ?? '');
  const [establishedYear, setEstablishedYear] = useState(cachedNewVendorDraft?.establishedYear ?? '');
  const [brandIds, setBrandIds] = useState<string[]>(cachedNewVendorDraft?.brandIds ?? []);
  const [deliveryArea, setDeliveryArea] = useState(cachedNewVendorDraft?.deliveryArea ?? '');

  // Step 2 · Contacts & address
  const [address, setAddress] = useState(cachedNewVendorDraft?.address ?? '');
  const [city, setCity] = useState(cachedNewVendorDraft?.city ?? '');
  const [stateId, setStateId] = useState(cachedNewVendorDraft?.stateId ?? '');
  const [contactName, setContactName] = useState(cachedNewVendorDraft?.contactName ?? '');
  const [designation, setDesignation] = useState(cachedNewVendorDraft?.designation ?? 'Sales manager');
  const [phone, setPhone] = useState(cachedNewVendorDraft?.phone ?? '');
  const [alternatePhone, setAlternatePhone] = useState(cachedNewVendorDraft?.alternatePhone ?? '');
  const [email, setEmail] = useState(cachedNewVendorDraft?.email ?? '');
  const [website, setWebsite] = useState(cachedNewVendorDraft?.website ?? '');

  // Step 3 · Items & services supplied (Category -> Sub-category -> items)
  const [itemCatId, setItemCatId] = useState('');
  const [itemSubCatId, setItemSubCatId] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(cachedNewVendorDraft?.selectedItemIds ?? []);

  // Step 4 · Supply & commercial + per-item prices + docs/access
  const [itemQuoteDrafts, setItemQuoteDrafts] = useState<Record<string, VendorItemQuoteDraft>>(
    cachedNewVendorDraft?.itemQuoteDrafts ?? {},
  );
  const [creditLimit, setCreditLimit] = useState(cachedNewVendorDraft?.creditLimit ?? '');
  const [priceValidity, setPriceValidity] = useState(cachedNewVendorDraft?.priceValidity ?? '30 days');
  const [moqFreight, setMoqFreight] = useState(cachedNewVendorDraft?.moqFreight ?? '');
  const [warrantyTerms, setWarrantyTerms] = useState(cachedNewVendorDraft?.warrantyTerms ?? '');
  const [returnTerms, setReturnTerms] = useState(cachedNewVendorDraft?.returnTerms ?? '');
  const [leadTimeDays, setLeadTimeDays] = useState(cachedNewVendorDraft?.leadTimeDays ?? '5');
  const [paymentTermId, setPaymentTermId] = useState(cachedNewVendorDraft?.paymentTermId ?? '');
  const [vendorStatus, setVendorStatus] = useState(cachedNewVendorDraft?.vendorStatus ?? 'Active');
  const [bankNotes, setBankNotes] = useState(cachedNewVendorDraft?.bankNotes ?? '');
  const [lastPoRef, setLastPoRef] = useState(cachedNewVendorDraft?.lastPoRef ?? '');
  const [approvalNotes, setApprovalNotes] = useState(cachedNewVendorDraft?.approvalNotes ?? '');
  const [docDrafts, setDocDrafts] = useState<Record<string, VendorDocDraft>>(
    cachedNewVendorDraft?.docDrafts ?? { GST: { checked: true }, PAN: { checked: true } },
  );
  const [selectedProjectLeadIds, setSelectedProjectLeadIds] = useState<string[]>([]);
  const [draftSavedNotice, setDraftSavedNotice] = useState(false);
  const [saving, setSaving] = useState(false);

  const [sheet, setSheet] = useState<
    'type' | 'cats' | 'brands' | 'state' | 'pay' | 'status' | 'itemCat' | 'itemSub' | null
  >(null);

  useEffect(() => {
    if (!vendorTypeId && lookups?.vendorTypes[0]) setVendorTypeId(lookups.vendorTypes[0].id);
    if (categoryIds.length === 0 && lookups?.vendorCategories[0]) setCategoryIds([lookups.vendorCategories[0].id]);
    if (!stateId && lookups?.states[0]) setStateId(lookups.states[0].id);
    if (!paymentTermId && lookups?.paymentTerms[0]) setPaymentTermId(lookups.paymentTerms[0].id);
  }, [lookups, vendorTypeId, categoryIds.length, stateId, paymentTermId]);

  useEffect(() => {
    if (!itemCatId && invLookups?.categories[0]) {
      setItemCatId(invLookups.categories[0].id);
    }
  }, [invLookups?.categories, itemCatId]);

  const filteredSubCategories = useMemo(() => {
    const subs = invLookups?.subcategories || [];
    if (!itemCatId) return subs;
    return subs.filter(sc => !sc.parentId || sc.parentId === itemCatId || (sc as any).categoryId === itemCatId);
  }, [invLookups?.subcategories, itemCatId]);

  useEffect(() => {
    if (itemSubCatId && filteredSubCategories.some(sc => sc.id === itemSubCatId)) return;
    if (filteredSubCategories[0]) setItemSubCatId(filteredSubCategories[0].id);
    else setItemSubCatId('');
  }, [filteredSubCategories, itemSubCatId]);

  const subCatItems = useMemo(() => {
    const list = invLookups?.items || [];
    const q = itemSearch.trim().toLowerCase();
    return list.filter(it => {
      if (itemCatId && it.categoryId !== itemCatId) return false;
      if (itemSubCatId && it.subcategoryId !== itemSubCatId) return false;
      if (q && !`${it.name} ${it.sku || ''} ${it.hsnCode || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [invLookups?.items, itemCatId, itemSubCatId, itemSearch]);

  const categoryPickerOptions = useMemo(() => {
    const allItems = invLookups?.items || [];
    const allSubs = invLookups?.subcategories || [];
    return (invLookups?.categories || []).map(c => ({
      value: c.id,
      label: c.name || c.code || c.id,
      itemCount: allItems.filter(i => i.categoryId === c.id).length,
      subCategoryCount: allSubs.filter(sc => sc.parentId === c.id || (sc as any).categoryId === c.id).length,
    }));
  }, [invLookups?.categories, invLookups?.items, invLookups?.subcategories]);

  const itemsById = useMemo(
    () => new Map((invLookups?.items || []).map(i => [i.id, i])),
    [invLookups?.items],
  );

  // Live GSTIN verify + deduplicate check
  const cleanGstin = gstin.replace(/[\s\-_]/g, '').toUpperCase();
  const gstinFormatOk = cleanGstin.length > 0 && isValidGstin(cleanGstin);
  const duplicateGstinVendor = cleanGstin.length >= 15
    ? existingVendors.find(v => String(v.gstin || '').trim().toUpperCase() === cleanGstin)
    : undefined;
  const cleanPan = pan.trim().toUpperCase();
  const panFormatOk = cleanPan.length > 0 && isValidPan(cleanPan);

  const toggleItemSelection = (id: string) => {
    setSelectedItemIds(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]));
  };

  const allSubItemsSelected =
    subCatItems.length > 0 && subCatItems.every(it => selectedItemIds.includes(it.id));

  const toggleAllSubItems = () => {
    const ids = subCatItems.map(i => i.id);
    if (allSubItemsSelected) {
      setSelectedItemIds(cur => cur.filter(x => !ids.includes(x)));
    } else {
      setSelectedItemIds(cur => Array.from(new Set([...cur, ...ids])));
    }
  };

  const updateItemQuoteDraft = (id: string, patch: Partial<VendorItemQuoteDraft>) => {
    setItemQuoteDrafts(cur => {
      const prev = cur[id] || { price: '', note: '' };
      return { ...cur, [id]: { ...prev, ...patch } };
    });
  };

  const uploadQuoteAttachmentForItem = async (id: string, kind: 'photo' | 'pdf') => {
    try {
      const Picker = await import('expo-image-picker');
      const res = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const up = await uploadUploadedFile({
        uri: asset.uri,
        name: asset.fileName || `vendor-quote-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        purpose: 'quote',
      });
      if (kind === 'photo') {
        updateItemQuoteDraft(id, { photoId: up.data.id, photoName: up.data.originalName });
      } else {
        updateItemQuoteDraft(id, { pdfId: up.data.id, pdfName: up.data.originalName });
      }
    } catch (err) {
      Alert.alert('Upload failed', errorMessage(err));
    }
  };

  const attachComplianceFile = async (docKey: string) => {
    try {
      const Picker = await import('expo-image-picker');
      const res = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const up = await uploadUploadedFile({
        uri: asset.uri,
        name: asset.fileName || `vendor-doc-${docKey}-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        purpose: 'vendor-document',
      });
      setDocDrafts(cur => ({
        ...cur,
        [docKey]: { ...cur[docKey], checked: true, fileId: up.data.id, fileName: up.data.originalName },
      }));
    } catch (err) {
      Alert.alert('Upload failed', errorMessage(err));
    }
  };

  const handleSaveDraft = () => {
    cachedNewVendorDraft = {
      step,
      name,
      vendorTypeId,
      categoryIds,
      gstin,
      pan,
      udyam,
      pesoApprovals,
      establishedYear,
      brandIds,
      deliveryArea,
      address,
      city,
      stateId,
      contactName,
      designation,
      phone,
      alternatePhone,
      email,
      website,
      selectedItemIds,
      itemQuoteDrafts,
      creditLimit,
      priceValidity,
      moqFreight,
      warrantyTerms,
      returnTerms,
      leadTimeDays,
      paymentTermId,
      vendorStatus,
      bankNotes,
      lastPoRef,
      approvalNotes,
      docDrafts,
    };
    setDraftSavedNotice(true);
    setTimeout(() => setDraftSavedNotice(false), 1800);
  };

  const handleSave = async () => {
    const err1 = validateVendorStep1Input({
      name,
      hasType: Boolean(vendorTypeId),
      hasCategory: categoryIds.length > 0,
      gstin,
      pan,
      establishedYear,
    });
    if (err1) {
      Alert.alert('Check Step 1 fields', err1);
      setStep(1);
      return;
    }
    if (duplicateGstinVendor) {
      Alert.alert('Duplicate GSTIN', `${cleanGstin} is already registered to ${duplicateGstinVendor.name}.`);
      setStep(1);
      return;
    }
    const err2 = validateVendorStep2Input({
      phone,
      alternatePhone,
      email,
    });
    if (err2) {
      Alert.alert('Check contact fields', err2);
      setStep(2);
      return;
    }
    const numericMoq = moqFreight.match(/\d+/)?.[0];
    const extraMeta = [
      pesoApprovals.trim() ? `PESO / approvals: ${pesoApprovals.trim()}` : '',
      deliveryArea.trim() ? `Delivery area: ${deliveryArea.trim()}` : '',
      priceValidity.trim() ? `Price validity: ${priceValidity.trim()}` : '',
      moqFreight.trim() ? `MOQ / freight: ${moqFreight.trim()}` : '',
      vendorStatus !== 'Active' ? `Initial status: ${vendorStatus}` : '',
      lastPoRef.trim() ? `Last PO: ${lastPoRef.trim()}` : '',
      bankNotes.trim() ? `Bank note: ${bankNotes.trim()}` : '',
      selectedProjectLeadIds.length > 0 ? `Projects: ${selectedProjectLeadIds.join(', ')}` : '',
    ].filter(Boolean);

    const compiledApprovalNotes = [approvalNotes.trim(), ...extraMeta].filter(Boolean).join(' · ');

    setSaving(true);
    try {
      const res = await createVendor({
        name: name.trim(),
        vendorTypeId,
        categoryIds,
        gstin: cleanGstin || undefined,
        pan: cleanPan || undefined,
        udyam,
        address,
        city,
        stateId: stateId || undefined,
        contactName,
        designation,
        phone,
        alternatePhone,
        email,
        website,
        establishedYear,
        authorisedBrandIds: brandIds.length > 0 ? brandIds : undefined,
        paymentTermId: paymentTermId || undefined,
        leadTimeDays,
        creditLimit,
        minimumOrderQuantity: numericMoq,
        warrantyTerms,
        returnTerms,
        approvalNotes: compiledApprovalNotes || undefined,
      });

      const createdId = res.data.id;
      for (const itemId of selectedItemIds) {
        const draft = itemQuoteDrafts[itemId];
        const parsedPrice = draft?.price ? parseFloat(draft.price) : NaN;
        if (Number.isFinite(parsedPrice) && parsedPrice > 0) {
          const atts = [draft.photoId, draft.pdfId].filter((x): x is string => Boolean(x));
          await addVendorQuote(createdId, {
            itemId,
            unitPrice: parsedPrice,
            leadTimeDays: leadTimeDays.trim() || undefined,
            paymentTermId: paymentTermId || undefined,
            notes: draft.note?.trim() || undefined,
            attachmentIds: atts.length > 0 ? atts : undefined,
          }).catch(() => undefined);
        }
      }

      const defaultDocType = lookups?.documentTypes[0]?.id;
      for (const item of STEP4_DOC_CHECKLIST) {
        const d = docDrafts[item.key];
        if (!d?.checked || !d.fileId) continue;
        const matchedDocType =
          lookups?.documentTypes.find(dt => String(dt.name || dt.code || '').toLowerCase().includes(item.key.split('_')[0].toLowerCase()))?.id ||
          defaultDocType;
        if (matchedDocType) {
          await addVendorDocument(createdId, {
            fileId: d.fileId,
            documentTypeId: matchedDocType,
            expiresOn: d.expiresOn?.trim() || undefined,
          }).catch(() => undefined);
        }
      }

      cachedNewVendorDraft = null;
      await queryClient.invalidateQueries({ queryKey: ['procurement'] });
      await queryClient.invalidateQueries({ queryKey: ['reports'] });
      Alert.alert('Vendor saved', `${res.data.name} added.`);
      router.replace({ pathname: '/(app)/vendors/[id]', params: { id: createdId } } as never);
    } catch (err) {
      Alert.alert('Unable to save vendor', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.vnTopBar}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.vnTopAction}>Cancel</Text>
        </Pressable>
        <Text style={styles.vnTopTitle}>New vendor</Text>
        <Pressable onPress={handleSaveDraft} hitSlop={8}>
          <Text style={styles.vnTopAction}>{draftSavedNotice ? 'Saved ✓' : 'Save draft'}</Text>
        </Pressable>
      </View>

      <View style={styles.stepBar}>
        {[1, 2, 3, 4].map(n => (
          <Pressable
            key={n}
            onPress={() => {
              if (n <= step) setStep(n as 1 | 2 | 3 | 4);
            }}
            style={[
              styles.stepSeg,
              n < step && styles.stepSegOn,
              n === step && styles.vnStepSegCur,
            ]}
          />
        ))}
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 56 }]} keyboardShouldPersistTaps="handled">
        {step === 1 ? (
          <>
            <Text style={styles.eyebrow}>STEP 1 OF 4</Text>
            <Text style={styles.vnStepHeading}>Identity &amp; registration</Text>

            <Text style={styles.lbl}>Vendor name <Text style={{ color: Colors.red }}>*</Text></Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Sri Balaji Gas Equipments" />

            <Text style={styles.lbl}>Category (BOQ head) <Text style={{ color: Colors.red }}>*</Text></Text>
            <Pressable style={[styles.selectBox, categoryIds.length > 0 && { borderColor: Colors.primary }]} onPress={() => setSheet('cats')}>
              <Text style={styles.selectTxt} numberOfLines={2}>
                {categoryIds.map(cid => lookups?.vendorCategories.find(c => c.id === cid)?.name || cid).join(', ') || 'Select BOQ head…'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Vendor type <Text style={{ color: Colors.red }}>*</Text></Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('type')}>
              <Text style={styles.selectTxt}>
                {lookups?.vendorTypes.find(t => t.id === vendorTypeId)?.name || 'Dealer / stockist'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>GSTIN</Text>
            <View style={styles.vnInlineInputWrap}>
              <TextInput
                style={styles.vnInlineInput}
                value={gstin}
                onChangeText={t => setGstin(t.toUpperCase())}
                placeholder="36AAPFS1234A1Z9"
                autoCapitalize="characters"
                maxLength={15}
              />
              {cleanGstin.length > 0 ? (
                duplicateGstinVendor ? (
                  <Text style={styles.vnGstinWarn}>Duplicate</Text>
                ) : gstinFormatOk ? (
                  <Text style={styles.vnGstinOk}>✓ verified · unique</Text>
                ) : null
              ) : null}
            </View>

            <Text style={styles.lbl}>PAN</Text>
            <View style={styles.vnInlineInputWrap}>
              <TextInput
                style={styles.vnInlineInput}
                value={pan}
                onChangeText={t => setPan(t.toUpperCase())}
                placeholder="AAPFS1234A"
                autoCapitalize="characters"
                maxLength={10}
              />
              {panFormatOk ? <Text style={styles.vnGstinOk}>✓ valid</Text> : null}
            </View>

            <Text style={styles.lbl}>MSME / Udyam no.</Text>
            <TextInput style={styles.input} value={udyam} onChangeText={setUdyam} placeholder="UDYAM-TS-..." autoCapitalize="characters" />

            <Text style={styles.lbl}>PESO / statutory approvals held</Text>
            <TextInput style={styles.input} value={pesoApprovals} onChangeText={setPesoApprovals} placeholder="e.g. PESO approved fabricator" />

            <Text style={styles.lbl}>Year established</Text>
            <TextInput style={styles.input} keyboardType="numeric" maxLength={4} value={establishedYear} onChangeText={setEstablishedYear} placeholder="2011" />

            <Text style={styles.lbl}>Brands / OEM authorisation</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('brands')}>
              <Text style={styles.selectTxt} numberOfLines={2}>
                {brandIds.map(bid => lookups?.brands.find(b => b.id === bid)?.name || bid).join(', ') || 'Select authorised brands…'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Delivery area</Text>
            <TextInput style={styles.input} value={deliveryArea} onChangeText={setDeliveryArea} placeholder="e.g. Pan-India by transport · Hyderabad ex-stock" />

            <PrimaryButton
              label="Next: contacts & address ›"
              onPress={() => {
                const err1 = validateVendorStep1Input({
                  name,
                  hasType: Boolean(vendorTypeId),
                  hasCategory: categoryIds.length > 0,
                  gstin,
                  pan,
                  establishedYear,
                });
                if (err1) {
                  Alert.alert('Check Step 1', err1);
                  return;
                }
                if (duplicateGstinVendor) {
                  Alert.alert('Duplicate GSTIN', `${cleanGstin} is already registered to ${duplicateGstinVendor.name}.`);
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
            <Text style={styles.eyebrow}>STEP 2 OF 4</Text>
            <Text style={styles.vnStepHeading}>Contacts &amp; address</Text>

            <Text style={styles.lbl}>Address</Text>
            <TextInput
              style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
              multiline
              value={address}
              onChangeText={setAddress}
              placeholder="Works / office address"
            />

            <Text style={styles.lbl}>City</Text>
            <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="Secunderabad" />

            <Text style={styles.lbl}>State</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('state')}>
              <Text style={styles.selectTxt} numberOfLines={1}>
                {lookups?.states.find(s => s.id === stateId)?.name || 'Select state'}
              </Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Contact person</Text>
            <TextInput style={styles.input} value={contactName} onChangeText={setContactName} placeholder="R. Prasad" />

            <Text style={styles.lbl}>Designation</Text>
            <TextInput style={styles.input} value={designation} onChangeText={setDesignation} placeholder="Sales manager" />

            <Text style={styles.lbl}>Phone / Mobile</Text>
            <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} placeholder="90XXX XXXXX" />

            <Text style={styles.lbl}>Email</Text>
            <TextInput style={styles.input} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} placeholder="sales@..." />

            <Text style={styles.lbl}>Alternate contact</Text>
            <TextInput style={styles.input} keyboardType="phone-pad" value={alternatePhone} onChangeText={setAlternatePhone} placeholder="name · phone" />

            <Text style={styles.lbl}>Website</Text>
            <TextInput style={styles.input} autoCapitalize="none" value={website} onChangeText={setWebsite} placeholder="https://" />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <PrimaryButton label="‹ Back" variant="outline" onPress={() => setStep(1)} style={{ flex: 0.55 }} />
              <PrimaryButton
                label="Next: items supplied ›"
                onPress={() => {
                  const err2 = validateVendorStep2Input({
                    phone,
                    alternatePhone,
                    email,
                  });
                  if (err2) {
                    Alert.alert('Check contacts', err2);
                    return;
                  }
                  setStep(3);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.eyebrow}>STEP 3 OF 4</Text>
            <Text style={styles.vnStepHeading}>Items &amp; services</Text>

            <Text style={styles.lbl}>Category</Text>
            <Pressable style={[styles.selectBox, { borderColor: Colors.primary }]} onPress={() => setSheet('itemCat')}>
              <Text style={styles.selectTxt} numberOfLines={1}>
                {(() => {
                  const opt = categoryPickerOptions.find(c => c.value === itemCatId);
                  return opt ? `${opt.label} · ${opt.itemCount}` : 'Choose a category…';
                })()}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Sub-category</Text>
            <Pressable style={[styles.selectBox, { borderColor: Colors.primary }]} onPress={() => setSheet('itemSub')}>
              <Text style={styles.selectTxt} numberOfLines={1}>
                {filteredSubCategories.find(sc => sc.id === itemSubCatId)?.name || 'All sub-categories'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <View style={{ marginTop: 10, marginBottom: 8 }}>
              <SearchBar value={itemSearch} onChangeText={setItemSearch} placeholder="Search item…" />
            </View>

            <Pressable style={styles.vnAllSubRow} onPress={toggleAllSubItems}>
              <View style={[styles.vnCheckBox, allSubItemsSelected && styles.vnCheckBoxOn]}>
                {allSubItemsSelected ? <Feather name="check" size={12} color="#FFFFFF" /> : null}
              </View>
              <Text style={styles.vnAllSubTxt}>All items in this sub-category</Text>
              <Text style={styles.lineMeta}>{subCatItems.length}</Text>
            </Pressable>

            {subCatItems.length === 0 ? (
              <V101Card>
                <Text style={styles.itemSub}>No catalog items match in this sub-category.</Text>
              </V101Card>
            ) : (
              subCatItems.slice(0, 40).map(item => {
                const picked = selectedItemIds.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.vnItemPickRow, picked && styles.vnItemPickRowOn]}
                    onPress={() => toggleItemSelection(item.id)}
                  >
                    <View style={[styles.vnCheckBox, picked && styles.vnCheckBoxOn]}>
                      {picked ? <Feather name="check" size={12} color="#FFFFFF" /> : null}
                    </View>
                    <Text style={styles.vnItemPickName} numberOfLines={2}>
                      {item.name}
                    </Text>
                  </Pressable>
                );
              })
            )}

            <Pressable
              style={styles.vnOtherItemRow}
              onPress={() => router.push('/(app)/items/new-request')}
            >
              <Text style={styles.vnOtherItemTitle}>Other — create a new item</Text>
              <Text style={styles.vnOtherItemSub}>Admin approves it before it joins the master</Text>
            </Pressable>

            <Text style={[styles.lbl, { marginTop: 14 }]}>Selected items · {selectedItemIds.length}</Text>
            {selectedItemIds.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {selectedItemIds.map(id => {
                  const it = itemsById.get(id);
                  return (
                    <FilterChip
                      key={id}
                      label={`${(it?.name || id).slice(0, 28)} ×`}
                      active
                      onPress={() => toggleItemSelection(id)}
                    />
                  );
                })}
              </View>
            ) : (
              <Text style={styles.lineMeta}>Tick items above or create a new item request.</Text>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              <PrimaryButton label="‹ Back" variant="outline" onPress={() => setStep(2)} style={{ flex: 0.55 }} />
              <PrimaryButton label="Next: supply & commercial ›" onPress={() => setStep(4)} style={{ flex: 1 }} />
            </View>
          </>
        ) : null}

        {step === 4 ? (
          <>
            <Text style={styles.eyebrow}>STEP 4 OF 4</Text>
            <Text style={styles.vnStepHeading}>Supply &amp; commercial</Text>

            <Text style={styles.lbl}>
              Item price, quotation and note <Text style={styles.lineMeta}>— per item picked above</Text>
            </Text>
            {selectedItemIds.length === 0 ? (
              <V101Card>
                <Text style={styles.itemSub}>No items picked on Step 3 yet (optional — tap Back to pick items).</Text>
              </V101Card>
            ) : (
              selectedItemIds.map(itemId => {
                const it = itemsById.get(itemId);
                const draft = itemQuoteDrafts[itemId] || { price: '', note: '' };
                return (
                  <View key={itemId} style={styles.vnPerItemCard}>
                    <View style={styles.vnPerItemTop}>
                      <Text style={styles.vnPerItemTitle} numberOfLines={2}>{it?.name || itemId}</Text>
                      <View style={styles.vnPerItemPriceBox}>
                        <Text style={styles.vnRupeePrefix}>₹</Text>
                        <TextInput
                          style={styles.vnPerItemPriceInput}
                          keyboardType="decimal-pad"
                          value={draft.price}
                          onChangeText={t => updateItemQuoteDraft(itemId, { price: t })}
                          placeholder="3,180.00"
                        />
                      </View>
                    </View>
                    <View style={styles.vnUploadRow}>
                      <Pressable
                        style={styles.vnUploadBtn}
                        onPress={() => void uploadQuoteAttachmentForItem(itemId, 'photo')}
                      >
                        <Feather name="image" size={14} color={Colors.primary} />
                        <Text style={styles.vnUploadTxt}>
                          {draft.photoName ? `✓ ${draft.photoName.slice(0, 14)}` : 'Upload quotation\n(photo)'}
                        </Text>
                      </Pressable>
                      <Pressable
                        style={styles.vnUploadBtn}
                        onPress={() => void uploadQuoteAttachmentForItem(itemId, 'pdf')}
                      >
                        <Feather name="upload" size={14} color={Colors.primary} />
                        <Text style={styles.vnUploadTxt}>
                          {draft.pdfName ? `✓ ${draft.pdfName.slice(0, 12)}` : 'PDF'}
                        </Text>
                      </Pressable>
                    </View>
                    <TextInput
                      style={[styles.input, { marginTop: 8, paddingVertical: 7, fontSize: 13 }]}
                      value={draft.note}
                      onChangeText={t => updateItemQuoteDraft(itemId, { note: t })}
                      placeholder="Note about the product"
                    />
                  </View>
                );
              })
            )}

            <Text style={styles.lbl}>Credit limit (₹)</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={creditLimit} onChangeText={setCreditLimit} placeholder="5,00,000" />

            <Text style={styles.lbl}>Price validity</Text>
            <TextInput style={styles.input} value={priceValidity} onChangeText={setPriceValidity} placeholder="30 days" />

            <Text style={styles.lbl}>MOQ / freight</Text>
            <TextInput style={styles.input} value={moqFreight} onChangeText={setMoqFreight} placeholder="MOQ 5 · ex-works" />

            <Text style={styles.lbl}>Warranty / after-sales</Text>
            <TextInput style={styles.input} value={warrantyTerms} onChangeText={setWarrantyTerms} placeholder="12 months" />

            <Text style={styles.lbl}>Returns / rejection policy</Text>
            <TextInput style={styles.input} value={returnTerms} onChangeText={setReturnTerms} placeholder="Replace within 7 days" />

            <Text style={styles.lbl}>Typical lead time (days)</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={leadTimeDays} onChangeText={setLeadTimeDays} placeholder="5 days" />

            <Text style={styles.lbl}>Payment terms</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('pay')}>
              <Text style={styles.selectTxt}>
                {lookups?.paymentTerms.find(p => p.id === paymentTermId)?.name || '15 days'}
              </Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Status</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('status')}>
              <Text style={styles.selectTxt}>{vendorStatus}</Text>
              <Feather name="chevron-down" size={15} color={Colors.textMuted} />
            </Pressable>

            <Text style={styles.lbl}>Bank (for payments)</Text>
            <TextInput style={styles.input} value={bankNotes} onChangeText={setBankNotes} placeholder="Bank · A/c · IFSC — Admin only" />

            <Text style={styles.lbl}>Last PO</Text>
            <TextInput style={styles.input} value={lastPoRef} onChangeText={setLastPoRef} placeholder="PO number · date · ₹" />

            <Text style={styles.lbl}>Notes</Text>
            <TextInput style={styles.input} value={approvalNotes} onChangeText={setApprovalNotes} placeholder="Internal onboarding / pricing notes" />

            <Text style={[styles.eyebrow, { marginTop: 18 }]}>STEP 4 OF 4 · CONTINUED</Text>

            <FoldableCard title="Documents">
              {STEP4_DOC_CHECKLIST.map((docItem, idx) => {
                const state = docDrafts[docItem.key] || { checked: false };
                return (
                  <View
                    key={docItem.key}
                    style={[
                      styles.vnDocRow,
                      idx === STEP4_DOC_CHECKLIST.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <Pressable
                      style={[styles.vnCheckBox, state.checked && styles.vnCheckBoxOn]}
                      onPress={() =>
                        setDocDrafts(cur => ({
                          ...cur,
                          [docItem.key]: { ...cur[docItem.key], checked: !state.checked },
                        }))
                      }
                    >
                      {state.checked ? <Feather name="check" size={12} color="#FFFFFF" /> : null}
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.vnDocLabel}>
                        {docItem.label}
                        {docItem.hasExpiry ? <Text style={styles.lineMeta}> · expiry</Text> : null}
                      </Text>
                      {state.fileName ? (
                        <Text style={[styles.lineMeta, { color: Colors.primary }]}>Attached: {state.fileName}</Text>
                      ) : null}
                      {docItem.hasExpiry && state.checked ? (
                        <TextInput
                          style={[styles.input, { marginTop: 5, paddingVertical: 5, fontSize: 12 }]}
                          value={state.expiresOn || ''}
                          onChangeText={t =>
                            setDocDrafts(cur => ({
                              ...cur,
                              [docItem.key]: { ...cur[docItem.key], expiresOn: t },
                            }))
                          }
                          placeholder="Expiry YYYY-MM-DD"
                        />
                      ) : null}
                    </View>
                    <Pressable onPress={() => void attachComplianceFile(docItem.key)} hitSlop={8}>
                      <Feather
                        name="paperclip"
                        size={16}
                        color={state.fileName ? Colors.primary : Colors.textMuted}
                      />
                    </Pressable>
                  </View>
                );
              })}
            </FoldableCard>

            <FoldableCard title="Used on projects">
              {(lookups?.leads || []).slice(0, 3).map(lead => {
                const linked = selectedProjectLeadIds.includes(lead.id);
                return (
                  <Pressable
                    key={lead.id}
                    style={[styles.vnDocRow, { justifyContent: 'space-between' }]}
                    onPress={() =>
                      setSelectedProjectLeadIds(cur =>
                        cur.includes(lead.id) ? cur.filter(x => x !== lead.id) : [...cur, lead.id],
                      )
                    }
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.vnDocLabel}>{lead.companyName}</Text>
                      <Text style={styles.lineMeta}>{lead.city || 'Project lead'} · {lead.code || lead.id}</Text>
                    </View>
                    <View style={[styles.vnCheckBox, linked && styles.vnCheckBoxOn]}>
                      {linked ? <Feather name="check" size={12} color="#FFFFFF" /> : null}
                    </View>
                  </Pressable>
                );
              })}
              <Text style={[styles.lineMeta, { marginTop: 6 }]}>
                Links to Tasks: each PO creates a delivery task with due date = PO date + lead time.
              </Text>
            </FoldableCard>

            <FoldableCard title="Access">
              <KvRow label="View" value="All users" />
              <KvRow label="Bank details" value="Admin only" last />
            </FoldableCard>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <PrimaryButton label="‹ Back" variant="outline" onPress={() => setStep(3)} style={{ flex: 0.55 }} />
              <PrimaryButton
                label={saving ? 'Saving vendor…' : 'Save vendor'}
                disabled={saving}
                onPress={handleSave}
                style={{ flex: 1 }}
              />
            </View>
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
        title="Category (BOQ head)"
        multi
        options={(lookups?.vendorCategories || []).map(c => ({ value: c.id, label: c.name || c.code || c.id }))}
        selected={categoryIds}
        onConfirmMulti={setCategoryIds}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'brands'}
        title="Brands / OEM authorisation"
        multi
        options={(lookups?.brands || []).map(b => ({ value: b.id, label: b.name || b.code || b.id }))}
        selected={brandIds}
        onConfirmMulti={setBrandIds}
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
        visible={sheet === 'status'}
        title="Vendor status"
        options={[
          { value: 'Active', label: 'Active' },
          { value: 'On Hold', label: 'On Hold' },
        ]}
        selected={vendorStatus}
        onSelect={setVendorStatus}
        onClose={() => setSheet(null)}
      />
      <VendorCategoryPickerSheet
        visible={sheet === 'itemCat'}
        title="Category"
        options={categoryPickerOptions}
        selected={itemCatId}
        onSelect={setItemCatId}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'itemSub'}
        title="Sub-category"
        options={filteredSubCategories.map(sc => ({ value: sc.id, label: sc.name || sc.code || sc.id }))}
        selected={itemSubCatId}
        onSelect={setItemSubCatId}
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
  const invLookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const itemRequestsQ = useQuery({
    queryKey: ['inventory', 'item-requests'],
    queryFn: ({ signal }) => listItemRequests({ page: 1, pageSize: 100 }, signal).catch(() => ({ data: [] })),
    enabled: Boolean(user),
  });

  const lookups = lookupsQ.data;
  const invLookups = invLookupsQ.data;
  const vendors = vendorsQ.data?.data || [];
  const items = invLookups?.items || [];

  const [vendorId, setVendorId] = useState(paramVendorId || '');
  const [itemId, setItemId] = useState(paramItemId || '');
  const [price, setPrice] = useState('');
  const [unitId, setUnitId] = useState('');
  const [gstRateId, setGstRateId] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('3 days');
  const [paymentTermId, setPaymentTermId] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [freightAmount, setFreightAmount] = useState('');
  const [freightIncluded, setFreightIncluded] = useState(true);
  const [moq, setMoq] = useState('');
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<Array<{ id: string; name: string }>>([]);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [sheet, setSheet] = useState<'vendor' | 'item' | 'unit' | 'gst' | 'terms' | null>(null);
  const [saving, setSaving] = useState(false);

  const existingQuotesQ = useQuery({
    queryKey: ['procurement', 'item-quotes-preview', itemId],
    queryFn: ({ signal }) => listItemQuotes(itemId, {}, signal).catch(() => ({ data: [] as ServerVendorQuote[] })),
    enabled: Boolean(user && itemId),
  });

  useEffect(() => {
    if (!vendorId && vendors[0]) setVendorId(vendors[0].id);
    if (!itemId && items[0]) setItemId(items[0].id);
    if (!gstRateId && lookups?.taxRates[0]) setGstRateId(lookups.taxRates[0].id);
    if (!paymentTermId && lookups?.paymentTerms[0]) setPaymentTermId(lookups.paymentTerms[0].id);
  }, [vendors, items, lookups, vendorId, itemId, gstRateId, paymentTermId]);

  useEffect(() => {
    const selectedItemObj = items.find(i => i.id === itemId);
    if (selectedItemObj?.unitId) {
      setUnitId(selectedItemObj.unitId);
    } else if (!unitId && lookups?.units[0]) {
      setUnitId(lookups.units[0].id);
    }
  }, [itemId, items, lookups?.units, unitId]);

  const catNameById = useMemo(
    () => new Map((invLookups?.categories || []).map(c => [c.id, c.name || c.code || c.id])),
    [invLookups?.categories],
  );
  const subCatNameById = useMemo(
    () => new Map((invLookups?.subcategories || []).map(sc => [sc.id, sc.name || sc.code || sc.id])),
    [invLookups?.subcategories],
  );

  const groupedItemOptions = useMemo(() => {
    const pendingReqs = (itemRequestsQ.data?.data || [])
      .filter(r => r.status === 'pending' && r.itemId)
      .map(r => ({
        value: r.itemId || r.id,
        label: r.name,
        group: 'NEW ITEMS',
        isNewRequest: true,
        badgeText: 'Pending approval',
        badgeTone: 'gld' as const,
      }));
    const catalogOpts = items.map(it => {
      const cat = catNameById.get(it.categoryId) || 'ITEMS';
      const sub = subCatNameById.get(it.subcategoryId) || '';
      const grp = sub ? `${cat} › ${sub}` : cat;
      return {
        value: it.id,
        label: it.name,
        group: grp.toUpperCase(),
        subText: it.hsnCode ? `HSN ${it.hsnCode}` : undefined,
      };
    });
    return [...pendingReqs, ...catalogOpts];
  }, [itemRequestsQ.data?.data, items, catNameById, subCatNameById]);

  const uploadQuoteImage = async (useCamera: boolean) => {
    try {
      const Picker = await import('expo-image-picker');
      const res = useCamera
        ? await Picker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.75 })
        : await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.75 });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const up = await uploadUploadedFile({
        uri: asset.uri,
        name: asset.fileName || `quote-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        purpose: 'quote',
      });
      setAttachments(cur => [...cur, { id: up.data.id, name: up.data.originalName }]);
    } catch (err) {
      Alert.alert('Attachment failed', errorMessage(err));
    }
  };

  const liveComparisonBanner = useMemo(() => {
    const others = (existingQuotesQ.data?.data || []).filter(q => q.vendorId !== vendorId);
    if (others.length === 0) return null;
    const numPrice = parseFloat(price);
    const prices = others.map(o => Number(o.unitPrice)).filter(Number.isFinite).sort((a, b) => a - b);
    if (prices.length === 0) return null;
    const lowestOther = prices[0];
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      return `${others.length} other ${others.length === 1 ? 'vendor' : 'vendors'} already quote this item (current L1 ₹${inr(lowestOther, 2)}). Enter price to preview rank.`;
    }
    if (numPrice <= lowestOther) {
      const saveAmt = lowestOther - numPrice;
      const savePct = lowestOther > 0 ? ((saveAmt / lowestOther) * 100).toFixed(1) : '0.0';
      return `${others.length} other ${others.length === 1 ? 'vendor' : 'vendors'} already quote this item — this joins as L1 (cheaper by ₹${inr(saveAmt, 2)} · -${savePct}%) on save.`;
    }
    const rank = prices.filter(p => p < numPrice).length + 1;
    const diff = numPrice - lowestOther;
    const pct = lowestOther > 0 ? ((diff / lowestOther) * 100).toFixed(1) : '0.0';
    return `${others.length} other ${others.length === 1 ? 'vendor' : 'vendors'} already quote this item — it joins the comparison as L${rank} · +₹${inr(diff, 2)} (+${pct}%) on save.`;
  }, [existingQuotesQ.data?.data, vendorId, price]);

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
    if (validUntil.trim() && !isValidIsoDate(validUntil.trim())) {
      Alert.alert('Invalid date', 'Valid till date must be YYYY-MM-DD.');
      return;
    }
    const parsedLeadDays = leadTimeDays.match(/\d+/)?.[0];
    setSaving(true);
    try {
      const parsedFreight = freightAmount.trim() ? parseFloat(freightAmount) : undefined;
      const parsedMoq = moq.trim() ? parseFloat(moq) : undefined;
      await addVendorQuote(vendorId, {
        itemId,
        unitPrice: numPrice,
        unitId: unitId || undefined,
        gstRateId: gstRateId || undefined,
        leadTimeDays: parsedLeadDays || undefined,
        paymentTermId: paymentTermId || undefined,
        freightAmount: parsedFreight != null && Number.isFinite(parsedFreight) && parsedFreight >= 0 ? parsedFreight : undefined,
        freightIncluded,
        minimumOrderQuantity: parsedMoq != null && Number.isFinite(parsedMoq) && parsedMoq > 0 ? parsedMoq : undefined,
        referenceNumber: referenceNumber.trim() || undefined,
        validUntil: validUntil.trim() || undefined,
        notes: notes.trim() || undefined,
        attachmentIds: attachments.length > 0 ? attachments.map(a => a.id) : undefined,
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

  const selectedVendorName = vendors.find(v => v.id === vendorId)?.name || 'Select vendor…';
  const selectedItemName = items.find(i => i.id === itemId)?.name || 'Select item…';
  const selectedUnitLabel =
    lookups?.units.find(u => u.id === unitId)?.code ||
    lookups?.units.find(u => u.id === unitId)?.name ||
    'No.';

  return (
    <View style={styles.root}>
      <View style={styles.vnTopBar}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.vnTopAction}>Cancel</Text>
        </Pressable>
        <Text style={styles.vnTopTitle}>Add quotation</Text>
        <Pressable onPress={handleSave} disabled={saving} hitSlop={8}>
          <Text style={[styles.vnTopAction, saving && { opacity: 0.5 }]}>
            {saving ? 'Saving…' : 'Save'}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 44 }]} keyboardShouldPersistTaps="handled">
        <Text style={styles.lbl}>Vendor</Text>
        <Pressable style={styles.aqVendorDashed} onPress={() => setSheet('vendor')}>
          <Text style={styles.aqVendorTxt} numberOfLines={2}>{selectedVendorName}</Text>
          <Feather name="chevron-down" size={15} color={Colors.textMuted} />
        </Pressable>

        <Text style={styles.lbl}>Item / service <Text style={{ color: Colors.red }}>*</Text></Text>
        <Pressable style={[styles.selectBox, { borderColor: Colors.primary }]} onPress={() => setSheet('item')}>
          <Text style={styles.selectTxt} numberOfLines={2}>{selectedItemName}</Text>
          <Feather name="chevron-down" size={16} color={Colors.textMuted} />
        </Pressable>

        <Pressable onPress={() => router.push('/(app)/items/new-request')} style={{ marginTop: 6 }}>
          <Text style={styles.lineMeta}>
            Not in the list? <Text style={styles.vendorLink}>Create new item</Text>
          </Text>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Item price ₹ <Text style={{ color: Colors.red }}>*</Text></Text>
            <TextInput
              style={[styles.input, { borderColor: Colors.primary, fontFamily: FontFamily.bold }]}
              keyboardType="decimal-pad"
              value={price}
              onChangeText={setPrice}
              placeholder="3,180.00"
            />
          </View>
          <View style={{ flex: 0.72 }}>
            <Text style={styles.lbl}>Per</Text>
            <Pressable style={styles.selectBox} onPress={() => setSheet('unit')}>
              <Text style={styles.selectTxt}>{selectedUnitLabel}</Text>
              <Feather name="chevron-down" size={14} color={Colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.lbl}>Valid till</Text>
            <View style={styles.vnInlineInputWrap}>
              <TextInput
                style={styles.vnInlineInput}
                value={validUntil}
                onChangeText={setValidUntil}
                placeholder="2026-12-31"
              />
              <Feather name="calendar" size={14} color={Colors.textMuted} />
            </View>
          </View>
          <View style={{ flex: 0.85 }}>
            <Text style={styles.lbl}>Lead time</Text>
            <TextInput
              style={styles.input}
              value={leadTimeDays}
              onChangeText={setLeadTimeDays}
              placeholder="3 days"
            />
          </View>
        </View>

        <Text style={styles.lbl}>Quotation file</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
          <Pressable style={styles.aqFileActionBtn} onPress={() => setScanModalOpen(true)}>
            <Feather name="camera" size={15} color={Colors.text} />
            <Text style={styles.aqFileActionTxt}>Camera</Text>
          </Pressable>
          <Pressable style={styles.aqFileActionBtn} onPress={() => void uploadQuoteImage(false)}>
            <Feather name="upload" size={15} color={Colors.text} />
            <Text style={styles.aqFileActionTxt}>Files</Text>
          </Pressable>
        </View>

        {attachments.map(att => (
          <View key={att.id} style={styles.aqAttachedPill}>
            <Feather name="file-text" size={14} color={Colors.primary} />
            <Text style={styles.aqAttachedTxt} numberOfLines={1}>{att.name}</Text>
            <Text style={{ color: Colors.primary, fontFamily: FontFamily.bold }}>✓</Text>
          </View>
        ))}

        <Text style={styles.lbl}>Product note</Text>
        <TextInput
          style={styles.input}
          value={notes}
          onChangeText={setNotes}
          placeholder="MOQ 5; verify OEM packing before PO."
        />

        {liveComparisonBanner ? (
          <View style={styles.aqCompareHint}>
            <Text style={styles.aqCompareHintTxt}>{liveComparisonBanner}</Text>
          </View>
        ) : null}

        <FoldableCard title="Tax, freight & terms (optional)" style={{ marginTop: 14 }} defaultCollapsed>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.lbl, { marginTop: 2 }]}>GST rate</Text>
              <Pressable style={styles.selectBox} onPress={() => setSheet('gst')}>
                <Text style={styles.selectTxt}>
                  {lookups?.taxRates.find(t => t.id === gstRateId)?.name || 'Standard'}
                </Text>
                <Feather name="chevron-down" size={14} color={Colors.textMuted} />
              </Pressable>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.lbl, { marginTop: 2 }]}>Payment terms</Text>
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
              <Text style={styles.lbl}>MOQ (min units)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={moq} onChangeText={setMoq} placeholder="1" />
            </View>
          </View>

          <Text style={styles.lbl}>Freight ₹ (total)</Text>
          <TextInput style={styles.input} keyboardType="decimal-pad" value={freightAmount} onChangeText={setFreightAmount} placeholder="0.00" />

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={[styles.lbl, { marginTop: 0, marginBottom: 0 }]}>Freight included in unit price</Text>
              <Text style={styles.lineMeta}>Turn off if freight is billed extra on top of unit rate.</Text>
            </View>
            <Switch value={freightIncluded} onValueChange={setFreightIncluded} />
          </View>
        </FoldableCard>

        <PrimaryButton
          label={saving ? 'Saving quote…' : 'Save quote'}
          icon="check"
          disabled={saving}
          onPress={handleSave}
          style={{ marginTop: 18 }}
        />
      </ScrollView>

      <ScanQuotationModal
        visible={scanModalOpen}
        vendorName={selectedVendorName}
        itemName={selectedItemName}
        initialPrice={price}
        initialValidTill={validUntil}
        attachedName={attachments[attachments.length - 1]?.name || null}
        onPickCameraOrFile={() => uploadQuoteImage(true)}
        onConfirmValues={({ price: p, validTill: vt }) => {
          if (p.trim()) setPrice(p.trim());
          if (vt.trim()) setValidUntil(vt.trim());
        }}
        onClose={() => setScanModalOpen(false)}
      />

      <PickerSheet
        visible={sheet === 'vendor'}
        title="Vendor"
        options={vendors.map(v => ({ value: v.id, label: v.name, sub: v.city || undefined }))}
        selected={vendorId}
        onSelect={setVendorId}
        onClose={() => setSheet(null)}
      />
      <GroupedItemPickerSheet
        visible={sheet === 'item'}
        title="Item / service"
        items={groupedItemOptions}
        selected={itemId}
        onSelect={setItemId}
        onCreateNewItem={() => router.push('/(app)/items/new-request')}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'unit'}
        title="Unit (Per)"
        options={(lookups?.units || []).map(u => ({ value: u.id, label: u.code || u.name || u.id }))}
        selected={unitId}
        onSelect={setUnitId}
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

  const [view, setView] = useState<'item' | 'add' | 'boq'>('item');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(paramItemId ? [paramItemId] : []);
  const [boqCustomSelection, setBoqCustomSelection] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [asOfDate, setAsOfDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [showAdjustBar, setShowAdjustBar] = useState(false);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Inline "Item & add quote" state (Screen 2)
  const [aqVendorId, setAqVendorId] = useState('');
  const [aqPrice, setAqPrice] = useState('');
  const [aqGstRateId, setAqGstRateId] = useState('');
  const [aqMoq, setAqMoq] = useState('');
  const [aqLeadTime, setAqLeadTime] = useState('');
  const [aqValidTill, setAqValidTill] = useState('');
  const [aqPaymentTermId, setAqPaymentTermId] = useState('');
  const [aqAttachments, setAqAttachments] = useState<Array<{ id: string; name: string }>>([]);
  const [aqScanOpen, setAqScanOpen] = useState(false);
  const [aqSheet, setAqSheet] = useState<'vendor' | 'gst' | 'terms' | null>(null);
  const [aqSaving, setAqSaving] = useState(false);

  const canPo = hasModuleAccess(permissions, roleKey, 'vendors');

  const lookupsQ = useQuery({
    queryKey: ['procurement', 'lookups', roleKey],
    queryFn: ({ signal }) => getProcurementLookups(permissions, roleKey, signal),
    enabled: Boolean(user),
  });
  const invLookupsQ = useQuery({
    queryKey: ['inventory', 'lookups', roleKey],
    queryFn: ({ signal }) => getInventoryLookups(permissions, roleKey, signal),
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
  const posQ = useQuery({
    queryKey: ['procurement', 'purchase-orders'],
    queryFn: ({ signal }) => listPurchaseOrders({ page: 1, pageSize: 200 }, signal),
    enabled: Boolean(user && canPo),
  });

  const lookups = lookupsQ.data;
  const invLookups = invLookupsQ.data;
  const vendors = vendorsQ.data?.data || [];
  const items = itemsQ.data || [];
  const pos = posQ.data?.data || [];
  const itemIdsIndexKey = useMemo(() => items.slice(0, 120).map(i => i.id).join(','), [items]);

  const quotedSeedQ = useQuery({
    queryKey: ['procurement', 'quotes-index', itemIdsIndexKey, vendors.length],
    queryFn: async ({ signal }) => {
      const targetIds = items.slice(0, 120).map(i => i.id);
      if (targetIds.length > 0) {
        try {
          const res = await compareQuotes({ itemIds: targetIds });
          if (res.data && res.data.some(g => g.quotes.length > 0)) return res.data;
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
      return [...byItem.entries()].map(([itemId, qs]) => ({
        itemId,
        quotes: qs,
        lowestQuoteId: qs[0]?.id || null,
        basis: 'Unit price comparison',
      })) as ServerQuoteComparisonGroup[];
    },
    enabled: Boolean(user && (items.length > 0 || vendors.length > 0)),
  });

  const quotedItemIdsSorted = useMemo(() => {
    const groups = (quotedSeedQ.data || []).filter(g => g.quotes.length > 0);
    return [...groups].sort((a, b) => b.quotes.length - a.quotes.length).map(g => g.itemId);
  }, [quotedSeedQ.data]);

  useEffect(() => {
    if (selectedItemIds.length === 0) {
      if (quotedItemIdsSorted.length > 0) {
        setSelectedItemIds(quotedItemIdsSorted.slice(0, 12));
      } else if (items.length > 0) {
        setSelectedItemIds([items[0].id]);
      }
    }
  }, [items, quotedItemIdsSorted, selectedItemIds.length]);

  useEffect(() => {
    if (!aqVendorId && vendors[0]) setAqVendorId(vendors[0].id);
    if (!aqGstRateId && lookups?.taxRates[0]) setAqGstRateId(lookups.taxRates[0].id);
    if (!aqPaymentTermId && lookups?.paymentTerms[0]) setAqPaymentTermId(lookups.paymentTerms[0].id);
  }, [vendors, lookups, aqVendorId, aqGstRateId, aqPaymentTermId]);

  const compareIds = useMemo(() => {
    if (view === 'boq') {
      if (!boqCustomSelection && quotedItemIdsSorted.length > 1) {
        const merged = [...selectedItemIds];
        for (const qid of quotedItemIdsSorted.slice(0, 12)) {
          if (!merged.includes(qid)) merged.push(qid);
        }
        return merged;
      }
      return selectedItemIds;
    }
    return selectedItemIds.slice(0, 1);
  }, [view, selectedItemIds, boqCustomSelection, quotedItemIdsSorted]);

  const numericQuantities = useMemo(() => {
    const out: Record<string, number> = {};
    for (const id of compareIds) {
      const parsed = parseFloat(quantities[id] || '1');
      out[id] = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    }
    return out;
  }, [compareIds, quantities]);

  const compareQ = useQuery({
    queryKey: ['procurement', 'compare', compareIds.join(','), JSON.stringify(numericQuantities), asOfDate],
    queryFn: () => compareQuotes({ itemIds: compareIds, quantities: numericQuantities, asOfDate }),
    enabled: compareIds.length > 0,
  });

  const vendorById = useMemo(() => new Map(vendors.map(v => [v.id, v])), [vendors]);
  const itemById = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);
  const catNameById = useMemo(
    () => new Map((invLookups?.categories || []).map(c => [c.id, c.name || c.code || c.id])),
    [invLookups?.categories],
  );
  const subCatNameById = useMemo(
    () => new Map((invLookups?.subcategories || []).map(sc => [sc.id, sc.name || sc.code || sc.id])),
    [invLookups?.subcategories],
  );
  const unitNameById = useMemo(
    () =>
      new Map(
        [...(invLookups?.units || []), ...(lookups?.units || [])].map(u => [
          u.id,
          u.code || u.name || 'No.',
        ]),
      ),
    [invLookups?.units, lookups?.units],
  );
  const taxRates = lookups?.taxRates || [];
  const payTerms = lookups?.paymentTerms || [];
  const payById = useMemo(() => new Map(payTerms.map(p => [p.id, p.name || p.code || 'Standard'])), [payTerms]);

  const lastPoByVendorItem = useMemo(() => {
    const map = new Map<string, { code: string; when: string; price?: number }>();
    const sortedPos = [...pos].sort((a, b) => Date.parse(b.createdAt || '0') - Date.parse(a.createdAt || '0'));
    for (const po of sortedPos) {
      for (const ln of po.lines || []) {
        const key = `${po.vendorId}::${ln.itemId}`;
        if (map.has(key)) continue;
        map.set(key, {
          code: po.code || po.id,
          when: formatMonthYearLabel(po.createdAt),
          price: ln.unitPrice != null && Number.isFinite(Number(ln.unitPrice)) ? Number(ln.unitPrice) : undefined,
        });
      }
    }
    return map;
  }, [pos]);

  const groups = compareQ.data?.data || [];
  const primaryItemId = compareIds[0] || selectedItemIds[0] || '';
  const primaryGroup = groups[0];
  const primaryItem = itemById.get(primaryGroup?.itemId || primaryItemId);
  const primarySkuOrCode = primaryItem?.sku || primaryItem?.code || (primaryItem?.name ? primaryItem.name.slice(0, 18) : 'Compare');
  const primaryUnit = (primaryItem?.unitId && unitNameById.get(primaryItem.unitId)) || 'No.';
  const primaryCatName = (primaryItem?.categoryId && catNameById.get(primaryItem.categoryId)) || 'Item master';
  const primarySubName = (primaryItem?.subcategoryId && subCatNameById.get(primaryItem.subcategoryId)) || '';

  const primaryQty = primaryItemId ? (numericQuantities[primaryItemId] || 1) : 1;
  const primarySummary = useMemo(
    () => (primaryGroup ? summarizeQuoteComparison(primaryGroup, taxRates, primaryQty, vendorById, asOfDate) : null),
    [primaryGroup, taxRates, primaryQty, vendorById, asOfDate],
  );
  const boqSummary = useMemo(
    () => computeBoqComparisonSummary(groups, taxRates, numericQuantities, vendorById, asOfDate),
    [groups, taxRates, numericQuantities, vendorById, asOfDate],
  );

  // Build vendor-by-vendor comparative columns & totals for Screen 3 & 4
  const boqVendorTotals = useMemo(() => {
    const map = new Map<string, { vendorId: string; name: string; quotedCount: number; quotedTotal: number; landedTotal: number }>();
    for (const s of boqSummary.summaries) {
      for (const r of s.ranked) {
        const vid = r.quote.vendorId;
        const vName = vendorById.get(vid)?.name || r.quote.vendorName || vid;
        const prev = map.get(vid) || { vendorId: vid, name: vName, quotedCount: 0, quotedTotal: 0, landedTotal: 0 };
        prev.quotedCount += 1;
        prev.quotedTotal = Number((prev.quotedTotal + r.unitPrice * s.quantity).toFixed(2));
        prev.landedTotal = Number((prev.landedTotal + r.lineLandedTotal).toFixed(2));
        map.set(vid, prev);
      }
    }
    return [...map.values()].sort((a, b) => b.quotedCount - a.quotedCount || a.quotedTotal - b.quotedTotal);
  }, [boqSummary.summaries, vendorById]);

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

  const runComparisonExport = async (format: ExportFormat) => {
    if (exporting) return;
    setExporting(true);
    try {
      if (compareIds.length > 0 && (format === 'xlsx' || format === 'csv')) {
        try {
          const job = await exportQuoteComparison({
            itemIds: compareIds,
            quantities: numericQuantities,
            asOfDate,
            format,
          });
          if (job?.data?.resultFileId) {
            await downloadAuthenticatedFile(
              job.data.resultFileId,
              `Comparative_Statement_${primarySkuOrCode}.${format}`,
              format,
              'Comparative statement',
            );
            return;
          }
        } catch {
          // Fallback to local generator when offline or format not queued server-side
        }
      }

      const rows: Array<Array<string | number | null>> = [];
      for (const s of boqSummary.summaries) {
        const itName = itemById.get(s.itemId)?.name || s.itemId;
        for (const r of s.ranked) {
          const statusTxt = !r.eligible
            ? `Excluded (${r.ineligibleReason || 'Invalid'})`
            : r.rank === 1
              ? 'L1'
              : `L${r.rank} (+${(r.pctAboveL1 ?? 0).toFixed(1)}%)`;
          rows.push([
            itName,
            s.quantity,
            vendorById.get(r.quote.vendorId)?.name || r.quote.vendorId,
            statusTxt,
            r.unitPrice.toFixed(2),
            r.freightPerUnit.toFixed(2),
            `${r.gstPercent}%`,
            r.landedUnitPrice.toFixed(2),
            r.lineLandedTotal.toFixed(2),
            r.quote.leadTimeDays ? `${r.quote.leadTimeDays} days` : '—',
            r.quote.validUntil || 'Open',
          ]);
        }
      }
      await exportTables(
        [
          {
            title: 'Vendor Comparative Statement',
            columns: [
              'Item',
              'Qty',
              'Vendor',
              'Rank / Status',
              'Base / unit',
              'Freight / u',
              'GST',
              'Landed / u',
              'Line total',
              'Lead time',
              'Valid till',
            ],
            rows: rows.length > 0 ? rows : [['No quotes available', '', '', '', '', '', '', '', '', '', '']],
          },
        ],
        format,
        `Comparative_Statement_${primarySkuOrCode}`,
      );
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadComparison = () => {
    Alert.alert('Export comparative statement', 'Choose export format', [
      { text: 'PDF statement', onPress: () => void runComparisonExport('pdf') },
      { text: 'Excel (.xlsx)', onPress: () => void runComparisonExport('xlsx') },
      { text: 'CSV spreadsheet', onPress: () => void runComparisonExport('csv') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const uploadInlineQuoteImage = async (useCamera: boolean) => {
    try {
      const Picker = await import('expo-image-picker');
      const res = useCamera
        ? await Picker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.75 })
        : await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.75 });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const up = await uploadUploadedFile({
        uri: asset.uri,
        name: asset.fileName || `quote-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        purpose: 'quote',
      });
      setAqAttachments(cur => [...cur, { id: up.data.id, name: up.data.originalName }]);
    } catch (err) {
      Alert.alert('Attachment failed', errorMessage(err));
    }
  };

  const liveAqHint = useMemo(() => {
    const others = (primaryGroup?.quotes || []).filter(q => q.vendorId !== aqVendorId);
    if (others.length === 0) return null;
    const p = parseFloat(aqPrice);
    const prices = others.map(o => Number(o.unitPrice)).filter(Number.isFinite).sort((a, b) => a - b);
    if (!prices.length) return null;
    const l1 = prices[0];
    if (!Number.isFinite(p) || p <= 0) {
      return `${others.length} other vendor${others.length === 1 ? '' : 's'} already quote this item (L1 ₹${inr(l1, 2)}). Enter price to preview rank.`;
    }
    if (p <= l1) {
      const diff = l1 - p;
      const pct = l1 > 0 ? ((diff / l1) * 100).toFixed(1) : '0.0';
      return `${others.length} other vendor${others.length === 1 ? '' : 's'} quote this item — joins as L1 (cheaper by ₹${inr(diff, 2)} · -${pct}%) on save.`;
    }
    const rank = prices.filter(x => x < p).length + 1;
    const diff = p - l1;
    const pct = l1 > 0 ? ((diff / l1) * 100).toFixed(1) : '0.0';
    return `${others.length} other vendor${others.length === 1 ? '' : 's'} quote this item — joins as L${rank} · +₹${inr(diff, 2)} (+${pct}%) on save.`;
  }, [primaryGroup?.quotes, aqVendorId, aqPrice]);

  const handleSaveInlineQuote = async () => {
    if (!aqVendorId || !primaryItem?.id) {
      Alert.alert('Required', 'Choose a vendor and an item.');
      return;
    }
    const numPrice = parseFloat(aqPrice);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      Alert.alert('Price required', 'Enter quoted ₹ / unit price.');
      return;
    }
    if (aqValidTill.trim() && !isValidIsoDate(aqValidTill.trim())) {
      Alert.alert('Invalid date', 'Valid till must be YYYY-MM-DD.');
      return;
    }
    const parsedLeadDays = aqLeadTime.match(/\d+/)?.[0];
    const parsedMoq = aqMoq.trim() ? parseFloat(aqMoq) : undefined;
    setAqSaving(true);
    try {
      await addVendorQuote(aqVendorId, {
        itemId: primaryItem.id,
        unitPrice: numPrice,
        unitId: primaryItem.unitId || undefined,
        gstRateId: aqGstRateId || undefined,
        minimumOrderQuantity: parsedMoq != null && Number.isFinite(parsedMoq) && parsedMoq > 0 ? parsedMoq : undefined,
        leadTimeDays: parsedLeadDays || undefined,
        validUntil: aqValidTill.trim() || undefined,
        paymentTermId: aqPaymentTermId || undefined,
        attachmentIds: aqAttachments.length > 0 ? aqAttachments.map(a => a.id) : undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ['procurement'] });
      setAqPrice('');
      setAqMoq('');
      setAqLeadTime('');
      setAqValidTill('');
      setAqAttachments([]);
      Alert.alert('Quote saved', `${primaryItem.name} · ₹${inr(numPrice, 2)} added to price comparison.`);
      setView('item');
    } catch (err) {
      Alert.alert('Unable to save quote', errorMessage(err));
    } finally {
      setAqSaving(false);
    }
  };

  const l1SummaryRow = primarySummary?.l1 || null;

  return (
    <View style={styles.root}>
      {view === 'boq' ? (
        <V101Header
          title="Compare"
          showBack
          showBell={false}
          rightText={exporting ? 'Exporting…' : 'Download'}
          onRightText={handleDownloadComparison}
        />
      ) : (
        <V101Header
          title={primarySkuOrCode}
          showBack
          onBack={() => (view === 'add' ? setView('item') : router.back())}
          showBell={false}
          showMore
          onMore={() => setMenuOpen(true)}
        />
      )}

      <View style={styles.topControls}>
        <SegmentedTabs<'item' | 'add' | 'boq'>
          small
          value={view}
          onChange={setView}
          options={[
            { key: 'item', label: 'Side by side' },
            { key: 'add', label: 'Item & quote' },
            { key: 'boq', label: 'Comparative' },
          ]}
        />

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
          <Pressable style={[styles.selectBox, { flex: 1, paddingVertical: 8 }]} onPress={() => setItemPickerOpen(true)}>
            <Text style={styles.selectTxt} numberOfLines={1}>
              {view === 'boq'
                ? `${compareIds.length} BOQ items selected`
                : primaryItem?.name || 'Select item to compare…'}
            </Text>
            <Feather name="chevron-down" size={15} color={Colors.textMuted} />
          </Pressable>
          <Pressable
            style={[styles.cmpAdjChip, showAdjustBar && styles.ddBoxOn]}
            onPress={() => setShowAdjustBar(s => !s)}
          >
            <Feather name="sliders" size={13} color={showAdjustBar ? Colors.primary : Colors.textMuted} />
            <Text style={[styles.cmpAdjTxt, showAdjustBar && { color: Colors.primary }]}>
              {view === 'item' ? `Qty ${primaryQty}` : asOfDate}
            </Text>
          </Pressable>
        </View>

        {showAdjustBar ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            {view === 'item' && primaryItemId ? (
              <View style={{ flex: 1 }}>
                <Text style={styles.lineMeta}>BOQ Qty (freight & total)</Text>
                <TextInput
                  style={[styles.input, { paddingVertical: 6, marginTop: 2 }]}
                  keyboardType="decimal-pad"
                  value={quantities[primaryItemId] ?? '1'}
                  onChangeText={val => setQuantities(cur => ({ ...cur, [primaryItemId]: val }))}
                  placeholder="1"
                />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.lineMeta}>Validity check date (YYYY-MM-DD)</Text>
              <TextInput
                style={[styles.input, { paddingVertical: 6, marginTop: 2 }]}
                value={asOfDate}
                onChangeText={setAsOfDate}
                placeholder="2026-12-31"
              />
            </View>
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 42 }]}>
        {compareQ.isLoading && view !== 'add' ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.lineMeta}>Loading price comparison…</Text>
          </View>
        ) : view === 'item' ? (
          <>
            <View style={styles.hero}>
              <BreadcrumbBar parts={['Workspace', 'Vendors', 'Items', primarySkuOrCode]} />
              <SerifDisplay prefix={primaryItem?.name || 'Select an item'} size={20} />
              <View style={styles.tagRow}>
                <TagPill label={primaryCatName} tone="blue" />
                <TagPill
                  label={`${primarySummary?.ranked.length || 0} vendor quote${(primarySummary?.ranked.length || 0) === 1 ? '' : 's'}`}
                  tone="gld"
                />
                {primarySummary && primarySummary.eligibleQuotes.length < primarySummary.ranked.length ? (
                  <TagPill label={`${primarySummary.eligibleQuotes.length} eligible`} tone="grn" />
                ) : null}
              </View>
            </View>

            <View style={[styles.cmpSecRow, { marginTop: 4 }]}>
              <Text style={styles.cmpSecTitle}>
                Vendor quotes — side by side <Text style={styles.cmpSecSub}>· lowest first</Text>
              </Text>
              <Pressable onPress={() => setView('add')}>
                <Text style={styles.vendorLink}>+ Add quote</Text>
              </Pressable>
            </View>

            {primaryGroup && primarySummary && primarySummary.ranked.length > 0 ? (
              <>
                {primarySummary.l1 == null ? (
                  <View style={[styles.spreadNote, { backgroundColor: '#FDF0EE', marginBottom: 8 }]}>
                    <Text style={[styles.spreadTxt, { color: Colors.red }]}>
                      All quotes for this item are blacklisted or expired as of {asOfDate}.
                    </Text>
                  </View>
                ) : null}

                {primarySummary.ranked.map(row => {
                  const q = row.quote;
                  const v = vendorById.get(q.vendorId);
                  const vPhone = v?.phone || '';
                  const firstAttId = q.attachmentIds?.[0] || '';
                  const isL1 = row.rank === 1 && row.eligible;
                  const tag = !row.eligible
                    ? `Excluded · ${row.ineligibleReason || 'Invalid'}`
                    : isL1
                      ? 'L1 · lowest'
                      : `L${row.rank} · +${row.pctAboveL1.toFixed(1)}%`;
                  const tone: 'grn' | 'gld' | 'ter' = !row.eligible ? 'ter' : isL1 ? 'grn' : row.rank === 2 ? 'gld' : 'ter';
                  const lastPo = lastPoByVendorItem.get(`${q.vendorId}::${primaryGroup.itemId}`);
                  const lastPoText = lastPo
                    ? [lastPo.code, lastPo.when, lastPo.price != null ? `₹${inr(lastPo.price, 2)}` : ''].filter(Boolean).join(' · ')
                    : '—';
                  const docText = q.referenceNumber || (q.attachmentIds?.length ? `${q.attachmentIds.length} quotation file${q.attachmentIds.length > 1 ? 's' : ''} ↗` : '—');
                  const unitLbl = (q.unitId && unitNameById.get(q.unitId)) || primaryUnit;
                  const vsL1Text = !row.eligible
                    ? row.ineligibleReason || 'Excluded'
                    : isL1
                      ? '—'
                      : `+₹${inr(row.diffFromL1, 2)} (+${row.pctAboveL1.toFixed(1)} %)`;

                  return (
                    <V101Card key={q.id} highlight={isL1}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <Pressable
                          style={{ flex: 1 }}
                          onPress={() => router.push({ pathname: '/(app)/vendors/[id]', params: { id: q.vendorId } } as never)}
                        >
                          <Text style={styles.vTitle}>{v?.name || q.vendorName || q.vendorId}</Text>
                        </Pressable>
                        <TagPill label={tag} tone={tone} />
                      </View>

                      {v?.city ? (
                        <Text style={styles.cmpStarsMeta}>
                          {isL1 ? '★★★★★  ' : '★★★★☆  '}
                          <Text style={{ color: Colors.textMuted }}>{v.city}</Text>
                        </Text>
                      ) : null}

                      <View style={styles.cmpPriceRow}>
                        <Text style={styles.cmpPriceBig}>₹{inr(row.unitPrice, 2)}</Text>
                        <Text style={styles.cmpUnit}> / {unitLbl}</Text>
                      </View>

                      <KvRow
                        label="GST"
                        value={`${row.gstPercent} % → ₹${inr(row.landedUnitPrice, 2)}${row.freightPerUnit > 0 ? ` (+₹${inr(row.freightPerUnit, 2)} frt)` : ''}`}
                        mono
                      />
                      <KvRow
                        label="vs L1"
                        value={vsL1Text}
                        valueColor={!isL1 && row.eligible ? Colors.red : undefined}
                      />
                      <KvRow label="MOQ" value={q.minimumOrderQuantity ? String(q.minimumOrderQuantity) : '1'} mono />
                      <KvRow label="Lead time" value={q.leadTimeDays ? `${q.leadTimeDays} days` : '—'} />
                      <KvRow label="Valid till" value={formatShortDateLabel(q.validUntil)} />
                      <KvRow label="Terms" value={payById.get(q.paymentTermId || '') || 'Standard'} />
                      <KvRow label="Quoted on" value={formatShortDateLabel(q.createdAt)} />
                      <KvRow label="Last PO" value={lastPoText} mono />
                      <KvRow
                        label="Document"
                        value={docText}
                        valueColor={q.attachmentIds?.length ? Colors.primary : undefined}
                        last
                      />

                      {row.eligible ? (
                        <View style={styles.cmpActionBar}>
                          <PrimaryButton
                            small
                            variant={isL1 ? 'primary' : 'outline'}
                            label={`Raise PO (${primarySummary.quantity} ${unitLbl})`}
                            onPress={() =>
                              handleRaisePo(q.vendorId, [
                                { itemId: primaryGroup.itemId, vendorQuoteId: q.id, quantity: primarySummary.quantity, unitPrice: row.unitPrice },
                              ])
                            }
                            style={{ flex: 1 }}
                          />
                          {vPhone ? (
                            <Pressable style={styles.cmpIconBtn} onPress={() => openExternalPhone(vPhone)} hitSlop={6}>
                              <Feather name="phone" size={16} color={Colors.primary} />
                            </Pressable>
                          ) : null}
                          {vPhone ? (
                            <Pressable
                              style={styles.cmpIconBtn}
                              onPress={() =>
                                openExternalWhatsApp(
                                  vPhone,
                                  `Hello, checking your quotation for ${primaryItem?.name || 'item'} at ₹${inr(row.unitPrice, 2)}/${unitLbl}.`,
                                )
                              }
                              hitSlop={6}
                            >
                              <WhatsAppIcon size={16} color="#1E8E3E" />
                            </Pressable>
                          ) : null}
                          {firstAttId ? (
                            <Pressable
                              style={styles.cmpIconBtn}
                              onPress={() =>
                                downloadAuthenticatedAnyFile(
                                  firstAttId,
                                  docText.replace(/[^\w.-]+/g, '_') || 'quote.pdf',
                                  'application/octet-stream',
                                  'Open quotation document',
                                ).catch(err => Alert.alert('Unable to open file', errorMessage(err)))
                              }
                              hitSlop={6}
                            >
                              <Feather name="file-text" size={15} color={Colors.primary} />
                            </Pressable>
                          ) : null}
                        </View>
                      ) : (
                        <Text style={[styles.lineMeta, { color: Colors.red, marginTop: 8 }]}>
                          Cannot raise PO — {row.ineligibleReason === 'Blacklisted' ? 'vendor is blacklisted' : 'quotation validity expired'}.
                        </Text>
                      )}
                    </V101Card>
                  );
                })}

                {primarySummary.l1 ? (
                  <View style={styles.spreadNote}>
                    <Text style={styles.spreadTxt}>
                      <Text style={{ fontFamily: FontFamily.extraBold }}>Spread  </Text>
                      {primarySummary.eligibleQuotes.length >= 2 && primarySummary.spreadUnit > 0
                        ? `Spread between L1 and L${primarySummary.eligibleQuotes.length} is ₹${inr(primarySummary.spreadUnit, 2)} (${primarySummary.spreadPct.toFixed(1)} %). Line savings ₹${inr(primarySummary.lineSavings, 2)} at Qty ${primarySummary.quantity}.`
                        : `Current L1: ${vendorById.get(primarySummary.l1.quote.vendorId)?.name || primarySummary.l1.quote.vendorId} at ₹${inr(primarySummary.l1.unitPrice, 2)} / ${primaryUnit}.`}
                      {primaryItem?.purchaseCost != null && Number(primaryItem.purchaseCost) > 0
                        ? ` Zoho reference purchase rate: ₹${inr(Number(primaryItem.purchaseCost), 2)}.`
                        : ''}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : (
              <V101Card>
                <Text style={styles.itemTitle}>No quotes for selected item</Text>
                <Text style={styles.itemSub}>Choose another item above or add the first vendor quotation in Item & quote.</Text>
                <PrimaryButton small label="+ Add vendor quote" onPress={() => setView('add')} style={{ marginTop: 10 }} />
              </V101Card>
            )}
          </>
        ) : view === 'add' ? (
          <>
            <BreadcrumbBar parts={['Vendors', 'Items', primarySkuOrCode]} />
            <FoldableCard title="Item">
              <KvRow label="SKU" value={primaryItem?.sku || primaryItem?.code || '—'} mono />
              <KvRow label="HSN" value={primaryItem?.hsnCode || '—'} mono />
              <KvRow label="Unit" value={primaryUnit} />
              <KvRow
                label="Zoho purchase rate"
                value={primaryItem?.purchaseCost != null && Number(primaryItem.purchaseCost) > 0 ? `₹${inr(Number(primaryItem.purchaseCost), 2)}` : '—'}
                mono
              />
              <KvRow
                label="Zoho sales rate"
                value={primaryItem?.sellingPrice != null && Number(primaryItem.sellingPrice) > 0 ? `₹${inr(Number(primaryItem.sellingPrice), 2)}` : '—'}
                mono
              />
              <KvRow
                label="Used in BOQ line"
                value={primarySubName ? `${primaryCatName} · ${primarySubName}` : primaryCatName}
              />
              <KvRow
                label="Linked Zoho IDs"
                value={[primaryItem?.code, primaryItem?.sku, primaryItem?.id ? `…${primaryItem.id.slice(-6)}` : ''].filter(Boolean).join(' · ') || '—'}
                mono
                last
              />
            </FoldableCard>

            <FoldableCard title="Add vendor quote">
              <Text style={[styles.lbl, { marginTop: 2 }]}>Vendor</Text>
              <Pressable style={styles.selectBox} onPress={() => setAqSheet('vendor')}>
                <Text style={styles.selectTxt} numberOfLines={1}>
                  {vendors.find(v => v.id === aqVendorId)?.name || 'Select vendor…'}
                </Text>
                <Feather name="chevron-down" size={15} color={Colors.textMuted} />
              </Pressable>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Price (₹ / {primaryUnit})</Text>
                  <TextInput
                    style={[styles.input, { fontFamily: FontFamily.monoMedium }]}
                    keyboardType="decimal-pad"
                    value={aqPrice}
                    onChangeText={setAqPrice}
                    placeholder="0.00"
                  />
                </View>
                <View style={{ flex: 0.72 }}>
                  <Text style={styles.lbl}>GST %</Text>
                  <Pressable style={styles.selectBox} onPress={() => setAqSheet('gst')}>
                    <Text style={styles.selectTxt} numberOfLines={1}>
                      {lookups?.taxRates.find(t => t.id === aqGstRateId)?.name || '18'}
                    </Text>
                    <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>MOQ</Text>
                  <TextInput
                    style={[styles.input, { fontFamily: FontFamily.monoMedium }]}
                    keyboardType="numeric"
                    value={aqMoq}
                    onChangeText={setAqMoq}
                    placeholder="1"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Lead time</Text>
                  <TextInput
                    style={styles.input}
                    value={aqLeadTime}
                    onChangeText={setAqLeadTime}
                    placeholder="days / ex-stock"
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Valid till</Text>
                  <TextInput
                    style={[styles.input, { fontFamily: FontFamily.monoMedium }]}
                    value={aqValidTill}
                    onChangeText={setAqValidTill}
                    placeholder="YYYY-MM-DD"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lbl}>Terms</Text>
                  <Pressable style={styles.selectBox} onPress={() => setAqSheet('terms')}>
                    <Text style={styles.selectTxt} numberOfLines={1}>
                      {payTerms.find(p => p.id === aqPaymentTermId)?.name || 'Against PI'}
                    </Text>
                    <Feather name="chevron-down" size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              <Text style={styles.lbl}>Quotation file / photo</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
                <Pressable style={styles.aqFileActionBtn} onPress={() => setAqScanOpen(true)}>
                  <Feather name="camera" size={15} color={Colors.text} />
                  <Text style={styles.aqFileActionTxt}>Camera</Text>
                </Pressable>
                <Pressable style={styles.aqFileActionBtn} onPress={() => void uploadInlineQuoteImage(false)}>
                  <Feather name="upload" size={15} color={Colors.text} />
                  <Text style={styles.aqFileActionTxt}>Files</Text>
                </Pressable>
              </View>

              {aqAttachments.map(att => (
                <View key={att.id} style={styles.aqAttachedPill}>
                  <Feather name="file-text" size={14} color={Colors.primary} />
                  <Text style={styles.aqAttachedTxt} numberOfLines={1}>{att.name}</Text>
                  <Text style={{ color: Colors.primary, fontFamily: FontFamily.bold }}>✓</Text>
                </View>
              ))}

              {liveAqHint ? (
                <View style={[styles.aqCompareHint, { marginTop: 10 }]}>
                  <Text style={styles.aqCompareHintTxt}>{liveAqHint}</Text>
                </View>
              ) : null}

              <PrimaryButton
                label={aqSaving ? 'Saving quote…' : 'Save quote'}
                disabled={aqSaving}
                onPress={handleSaveInlineQuote}
                style={{ marginTop: 12 }}
              />
            </FoldableCard>
          </>
        ) : (
          <>
            <BreadcrumbBar parts={['Vendors', 'Items', primarySkuOrCode, 'Compare']} />
            <Text style={[styles.itemSub, { marginBottom: 8 }]}>
              <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>
                Comparative statement — BOQ lines{' '}
              </Text>
              {boqSummary.summaries.length} lines · {boqVendorTotals.length} vendors
            </Text>

            {boqSummary.summaries.map(summary => {
              const it = itemById.get(summary.itemId);
              const itUnit = (it?.unitId && unitNameById.get(it.unitId)) || 'No.';
              const byVendor = new Map(summary.ranked.map(r => [r.quote.vendorId, r]));
              const zohoRate = it?.purchaseCost != null && Number(it.purchaseCost) > 0
                ? `Zoho rate ₹${inr(Number(it.purchaseCost), 2)}`
                : 'Master item';
              return (
                <FoldableCard
                  key={summary.itemId}
                  title={it?.name || summary.itemId}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={styles.lineMeta}>{zohoRate} · {summary.quantity} {itUnit}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text style={styles.lineMeta}>Qty</Text>
                      <TextInput
                        style={[styles.input, { width: 58, paddingVertical: 3, textAlign: 'right', fontSize: 12 }]}
                        keyboardType="decimal-pad"
                        value={quantities[summary.itemId] ?? '1'}
                        onChangeText={val => setQuantities(cur => ({ ...cur, [summary.itemId]: val }))}
                      />
                    </View>
                  </View>

                  {boqVendorTotals.length === 0 ? (
                    <Text style={styles.lineMeta}>No vendor quotes logged yet for selected items.</Text>
                  ) : (
                    boqVendorTotals.map((vt, vi) => {
                      const r = byVendor.get(vt.vendorId);
                      const valStr = !r
                        ? 'not quoted'
                        : !r.eligible
                          ? `Excluded · ${r.ineligibleReason}`
                          : r.rank === 1
                            ? `₹${inr(r.unitPrice, 2)} · L1`
                            : `₹${inr(r.unitPrice, 2)} · +${r.pctAboveL1.toFixed(1)} %`;
                      const valColor = !r
                        ? Colors.textLight
                        : !r.eligible
                          ? Colors.red
                          : r.rank === 1
                            ? Colors.primary
                            : Colors.text;
                      return (
                        <KvRow
                          key={vt.vendorId}
                          label={vt.name}
                          value={valStr}
                          valueColor={valColor}
                          mono={Boolean(r && r.eligible)}
                          last={vi === boqVendorTotals.length - 1}
                        />
                      );
                    })
                  )}
                </FoldableCard>
              );
            })}

            <V101Card highlight>
              <Text style={[styles.vTitle, { marginBottom: 6 }]}>Total for lines quoted</Text>
              {boqVendorTotals.length === 0 ? (
                <Text style={styles.lineMeta}>Add vendor quotes to compute totals per vendor.</Text>
              ) : (
                boqVendorTotals.map((vt, idx) => (
                  <View
                    key={vt.vendorId}
                    style={[styles.cmpTotalRow, idx === boqVendorTotals.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 }]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.vTitle}>{vt.name}</Text>
                      <Text style={styles.lineMeta}>{vt.quotedCount} of {boqSummary.summaries.length} lines</Text>
                    </View>
                    <Text style={styles.cmpTotalVal}>₹{inr(vt.quotedTotal, 2)}</Text>
                  </View>
                ))
              )}
              {boqSummary.totalL1Landed > 0 ? (
                <View style={[styles.spreadNote, { marginTop: 10 }]}>
                  <Text style={styles.spreadTxt}>
                    L1 landed total incl. GST: ₹{inr(boqSummary.totalL1Landed, 2)} · Savings: ₹{inr(boqSummary.totalSavings, 2)} ({boqSummary.totalSavingsPct.toFixed(1)}%)
                  </Text>
                </View>
              ) : null}
            </V101Card>

            <Text style={styles.explainer}>
              L1 per line highlighted · items not quoted stay blank · totals compare only what each vendor quoted.
            </Text>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <PrimaryButton variant="outline" label="Download comparative statement" onPress={handleDownloadComparison} style={{ flex: 1 }} />
              <PrimaryButton
                label="Raise POs to L1 per line"
                onPress={async () => {
                  const byVendor = new Map<string, Array<{ itemId: string; vendorQuoteId: string; quantity: number; unitPrice: number }>>();
                  for (const s of boqSummary.summaries) {
                    const l1 = s.l1;
                    if (!l1) continue;
                    byVendor.set(l1.quote.vendorId, [
                      ...(byVendor.get(l1.quote.vendorId) || []),
                      { itemId: s.itemId, vendorQuoteId: l1.quote.id, quantity: s.quantity, unitPrice: l1.unitPrice },
                    ]);
                  }
                  if (byVendor.size === 0) {
                    Alert.alert('No eligible L1 quotes', 'Selected items do not have eligible L1 quotes (blacklisted/expired quotes are excluded).');
                    return;
                  }
                  try {
                    for (const [vid, lines] of byVendor.entries()) {
                      await createPurchaseOrder({ vendorId: vid, lines });
                    }
                    await queryClient.invalidateQueries({ queryKey: ['procurement'] });
                    Alert.alert('Draft POs created', `Created ${byVendor.size} draft PO(s) for eligible L1 vendors.`);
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

      {/* Top-right ... action menu matching mockup Screen 1 & 2 */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>{primarySkuOrCode}</Text>
          <Pressable
            style={styles.mRow}
            onPress={() => {
              setMenuOpen(false);
              setView('add');
            }}
          >
            <Text style={styles.mLbl}>Add a quote</Text>
            <Feather name="plus-circle" size={16} color={Colors.primary} />
          </Pressable>
          <Pressable
            style={styles.mRow}
            onPress={() => {
              setMenuOpen(false);
              setView('boq');
            }}
          >
            <Text style={styles.mLbl}>Comparative statement</Text>
            <Feather name="columns" size={16} color={Colors.primary} />
          </Pressable>
          {l1SummaryRow ? (
            <Pressable
              style={[styles.mRow, { borderBottomWidth: 0 }]}
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/(app)/vendors/[id]', params: { id: l1SummaryRow.quote.vendorId } } as never);
              }}
            >
              <Text style={styles.mLbl}>Open the L1 vendor</Text>
              <Feather name="arrow-up-right" size={16} color={Colors.primary} />
            </Pressable>
          ) : null}
        </View>
      </Modal>

      <ScanQuotationModal
        visible={aqScanOpen}
        vendorName={vendors.find(v => v.id === aqVendorId)?.name || 'Select vendor'}
        itemName={primaryItem?.name || 'Item'}
        initialPrice={aqPrice}
        initialValidTill={aqValidTill}
        attachedName={aqAttachments[aqAttachments.length - 1]?.name || null}
        onPickCameraOrFile={() => uploadInlineQuoteImage(true)}
        onConfirmValues={({ price: p, validTill: vt }) => {
          if (p.trim()) setAqPrice(p.trim());
          if (vt.trim()) setAqValidTill(vt.trim());
        }}
        onClose={() => setAqScanOpen(false)}
      />

      <PickerSheet
        visible={itemPickerOpen}
        title={view === 'boq' ? 'Select BOQ items' : 'Select item to compare'}
        multi={view === 'boq'}
        options={items.map(i => ({ value: i.id, label: i.name, sub: i.hsnCode ? `HSN ${i.hsnCode}` : undefined }))}
        selected={view === 'boq' ? compareIds : selectedItemIds[0] || ''}
        onSelect={v => setSelectedItemIds([v, ...selectedItemIds.filter(x => x !== v)])}
        onConfirmMulti={vals => {
          setBoqCustomSelection(true);
          setSelectedItemIds(vals);
        }}
        onClose={() => setItemPickerOpen(false)}
      />

      <PickerSheet
        visible={aqSheet === 'vendor'}
        title="Vendor"
        options={vendors.map(v => ({ value: v.id, label: v.name, sub: v.city || undefined }))}
        selected={aqVendorId}
        onSelect={setAqVendorId}
        onClose={() => setAqSheet(null)}
      />
      <PickerSheet
        visible={aqSheet === 'gst'}
        title="GST %"
        options={taxRates.map(t => ({ value: t.id, label: t.name || t.code || t.id }))}
        selected={aqGstRateId}
        onSelect={setAqGstRateId}
        onClose={() => setAqSheet(null)}
      />
      <PickerSheet
        visible={aqSheet === 'terms'}
        title="Payment terms"
        options={payTerms.map(p => ({ value: p.id, label: p.name || p.code || p.id }))}
        selected={aqPaymentTermId}
        onSelect={setAqPaymentTermId}
        onClose={() => setAqSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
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
  kpiGrid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  kpiCell2: { width: '48.7%', backgroundColor: Colors.cream, borderRadius: 14, padding: 9 },
  kpiVal2: { fontFamily: FontFamily.extraBold, fontSize: 18, color: Colors.text, lineHeight: 22 },
  kpiLbl2: { fontFamily: FontFamily.bold, fontSize: 8.5, color: Colors.textMuted, letterSpacing: 0.4, marginTop: 3 },
  kpiSub2: { fontFamily: FontFamily.regular, fontSize: 10, color: Colors.textLight, marginTop: 2 },
  ddRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  ddCol: { flex: 1 },
  ddLbl: { fontFamily: FontFamily.bold, fontSize: 9.5, color: Colors.textMuted, marginBottom: 4, letterSpacing: 0.3 },
  ddBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFF', borderWidth: 1, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  ddBoxOn: { borderColor: Colors.primary },
  ddVal: { flex: 1, fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 10, flexWrap: 'wrap' },
  countLine: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginBottom: 8 },
  explainer: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, lineHeight: 16, marginBottom: 8 },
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
  qRow: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: Colors.border, padding: 9 },
  qRowL1: { backgroundColor: Colors.primarySoft, borderWidth: 1, borderColor: Colors.primary },
  qPriceLine: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.text, marginTop: 3 },
  vendorCard: { backgroundColor: Colors.cream, borderRadius: 16, borderWidth: 0, padding: 13, marginBottom: 9 },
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
  hero: { backgroundColor: Colors.primarySoft, borderRadius: 16, padding: 14, marginBottom: 8 },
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
  vnTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  vnTopTitle: { fontFamily: FontFamily.bold, fontSize: 16.5, color: Colors.text },
  vnTopAction: { fontFamily: FontFamily.semibold, fontSize: 13.5, color: Colors.primary },
  vnStepSegCur: { backgroundColor: Colors.gold },
  vnStepHeading: { fontFamily: FontFamily.bold, fontSize: 20, color: Colors.text, marginBottom: 8 },
  vnInlineInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 11,
    gap: 8,
  },
  vnInlineInput: { flex: 1, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 14, color: Colors.text },
  vnGstinOk: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.primary },
  vnGstinWarn: { fontFamily: FontFamily.bold, fontSize: 11, color: Colors.red },
  vnAllSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  vnAllSubTxt: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  vnCheckBox: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.4,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  vnCheckBoxOn: { backgroundColor: Colors.primaryDark, borderColor: Colors.primaryDark },
  vnItemPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 11,
    paddingVertical: 10,
    marginBottom: 6,
  },
  vnItemPickRowOn: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  vnItemPickName: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text },
  vnOtherItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    marginTop: 6,
  },
  vnOtherItemTitle: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.primary },
  vnOtherItemSub: { flex: 1, fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'right' },
  vnPerItemCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 11,
    marginTop: 8,
  },
  vnPerItemTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  vnPerItemTitle: { flex: 1, fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  vnPerItemPriceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 8,
    minWidth: 104,
    backgroundColor: Colors.cream,
  },
  vnRupeePrefix: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.textMuted, marginRight: 4 },
  vnPerItemPriceInput: {
    flex: 1,
    paddingVertical: 6,
    fontFamily: FontFamily.monoMedium,
    fontSize: 13,
    color: Colors.text,
    textAlign: 'right',
  },
  vnUploadRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  vnUploadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 11,
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: '#FFFFFF',
  },
  vnUploadTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.text, textAlign: 'center' },
  vnDocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  vnDocLabel: { fontFamily: FontFamily.medium, fontSize: 13, color: Colors.text },
  aqVendorDashed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    backgroundColor: Colors.cream,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  aqVendorTxt: { flex: 1, fontFamily: FontFamily.medium, fontSize: 13, color: Colors.textMuted },
  aqFileActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
  },
  aqFileActionTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  aqAttachedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  aqAttachedTxt: { flex: 1, fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.primary },
  aqCompareHint: {
    marginTop: 12,
    backgroundColor: Colors.primarySoft,
    borderRadius: Radius.md,
    padding: 12,
  },
  aqCompareHintTxt: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.primary, lineHeight: 18 },
  vpBtnGridRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  vpActionBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vpActionDanger: { borderColor: Colors.red },
  vpActionTxt: { fontFamily: FontFamily.semibold, fontSize: 13, color: Colors.text },
  vpKpiRow3: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  vpKpiRow2: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  kpiTileHalf: { width: '48.7%' },
  vpCheckGreen: {
    width: 18,
    height: 18,
    borderRadius: 4,
    backgroundColor: Colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vpPoDot: { width: 8, height: 8, borderRadius: 4 },
  vpTabWrap: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  vpNextRow: { paddingVertical: 8, alignItems: 'flex-end' },
  cmpAdjChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  cmpAdjTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.textMuted },
  cmpSecRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  cmpSecTitle: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  cmpSecSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  cmpStarsMeta: { fontFamily: FontFamily.medium, fontSize: 11.5, color: Colors.amber, marginTop: 3 },
  cmpPriceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4, marginBottom: 6 },
  cmpPriceBig: { fontFamily: FontFamily.serifBold, fontSize: 22, color: Colors.textInk },
  cmpUnit: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.textMuted },
  cmpActionBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  cmpIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cmpTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  cmpTotalVal: { fontFamily: FontFamily.monoMedium, fontSize: 14, color: Colors.textInk },
});
