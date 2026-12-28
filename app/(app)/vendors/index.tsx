import React, { useMemo, useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerVendorsIndexScreen } from '../../../src/components/v101/ServerVendorsScreens';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { exportTables } from '../../../src/lib/exportTables';
import {
  Colors,
  FontFamily,
  Radius,
  inr,
} from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import {
  FilterChip,
  FloatingFab,
  PrimaryButton,
  SearchBar,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../../src/components/v101/V101UI';
import { VendorFiltersSheet } from '../../../src/components/v101/V101Sheets';
import { useV101Store, V101_OPTIONS } from '../../../src/v101/store';

export default function VendorsIndexScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewVendorsIndexScreen />;
  return <ServerVendorsIndexScreen />;
}

function PreviewVendorsIndexScreen() {
  const { vendorItems, vendorsDir } = useV101Store();

  const [tab, setTab] = useState<'items' | 'vendors' | 'compare'>('items');
  const [query, setQuery] = useState('');
  const [onlyMulti, setOnlyMulti] = useState(false);
  const [catFilter, setCatFilter] = useState('All categories (BOQ heads)');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendorItems
      .map(it => {
        const matchedQ = it.q.filter(row => {
          const v = vendorsDir.find(x => x.name === row.v || row.v.includes(x.shortName));
          if (statusFilter !== 'All statuses' && row.st !== statusFilter) return false;
          if (catFilter !== 'All categories (BOQ heads)') {
            const hayCat = `${it.cat} ${v?.cat || ''}`.toLowerCase();
            if (!hayCat.includes(catFilter.toLowerCase())) return false;
          }
          return true;
        });
        return { ...it, q: matchedQ };
      })
      .filter(it => {
        if (it.q.length === 0) return false;
        if (onlyMulti && it.q.length < 2) return false;
        if (q && !`${it.item} ${it.cat} ${it.sub} ${it.q.map(x => x.v).join(' ')}`.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [vendorItems, vendorsDir, onlyMulti, catFilter, statusFilter, query]);

  const filteredVendors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendorsDir.filter(v => {
      if (statusFilter !== 'All statuses' && v.st !== statusFilter) return false;
      if (catFilter !== 'All categories (BOQ heads)' && !v.cat.toLowerCase().includes(catFilter.toLowerCase())) return false;
      if (q && !`${v.name} ${v.cat} ${v.city} ${v.gstin}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [vendorsDir, statusFilter, catFilter, query]);

  function openVendorByName(name: string) {
    const match = vendorsDir.find(v => name.toLowerCase().includes(v.shortName.toLowerCase()) || v.name === name);
    router.push({ pathname: '/(app)/vendors/[id]', params: { id: match?.id || 'V-0031' } } as never);
  }

  return (
    <View style={styles.root}>
      <V101Header
        title="Vendors"
        showSearch
        showFilter
        filterActive={catFilter !== 'All categories (BOQ heads)' || statusFilter !== 'All statuses' || onlyMulti}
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

      <ScrollView contentContainerStyle={styles.content}>
        {tab === 'items' ? (
          <>
            {/* 4 KPIs */}
            <View style={styles.kpiRow}>
              {[
                { v: vendorsDir.length, l: 'Vendors' },
                { v: '14', l: 'BOQ heads' },
                { v: vendorItems.filter(x => x.q.length >= 2).length, l: '2+ quotes' },
                { v: '4', l: 'POs / mo' },
              ].map(k => (
                <View key={k.l} style={styles.kpiCell}>
                  <Text style={styles.kpiVal}>{k.v}</Text>
                  <Text style={styles.kpiLbl}>{k.l}</Text>
                </View>
              ))}
            </View>

            <View style={styles.filterRow}>
              <FilterChip
                label={catFilter === 'All categories (BOQ heads)' ? 'All BOQ categories' : catFilter}
                active={catFilter !== 'All categories (BOQ heads)'}
                chevron
                onPress={() => setFilterSheetOpen(true)}
              />
              <FilterChip
                label={statusFilter}
                active={statusFilter !== 'All statuses'}
                chevron
                onPress={() => setFilterSheetOpen(true)}
              />
              <FilterChip
                label="Items with 2+ quotes"
                active={onlyMulti}
                onPress={() => setOnlyMulti(v => !v)}
              />
              <FilterChip
                label="927 Zoho items ›"
                onPress={() => router.push('/(app)/items')}
              />
              {catFilter !== 'All categories (BOQ heads)' || statusFilter !== 'All statuses' || onlyMulti || query.trim() ? (
                <FilterChip
                  label="Clear"
                  onPress={() => {
                    setCatFilter('All categories (BOQ heads)');
                    setStatusFilter('All statuses');
                    setOnlyMulti(false);
                    setQuery('');
                  }}
                />
              ) : null}
            </View>

            <Text style={styles.countLine}>Showing {filteredItems.length} item quotes · ranked lowest first with L1 comparison</Text>

            {filteredItems.map(it => {
              const sortedQ = [...it.q].sort((a, b) => a.price - b.price);
              const l1 = sortedQ[0];
              const isMulti = sortedQ.length >= 2;
              const isOpen = !!expanded[it.item];

              return (
                <V101Card key={it.item}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={styles.itemTitle}>{it.item}</Text>
                    <Text style={styles.priceBig}>₹{inr(l1.price, 2)}</Text>
                  </View>
                  <Text style={styles.itemSub}>{it.sub} · {it.cat}</Text>
                  {it.note ? <Text style={styles.itemNote}>{it.note}</Text> : null}

                  {isMulti ? (
                    <Pressable
                      style={styles.compareBanner}
                      onPress={() => setExpanded(cur => ({ ...cur, [it.item]: !cur[it.item] }))}
                    >
                      <Text style={styles.compareBannerTxt}>
                        {isOpen ? '▲ Hide compare' : `${sortedQ.length} vendors — compare`}
                      </Text>
                      <Text style={styles.compareMeta}>L1 ₹{inr(l1.price, 2)}</Text>
                    </Pressable>
                  ) : (
                    <Pressable style={styles.singleVendorRow} onPress={() => openVendorByName(l1.v)}>
                      <Text style={styles.vendorLink}>{l1.v}</Text>
                      <Text style={styles.lineMeta}>{l1.lead} · {l1.pay} · valid {l1.valid}</Text>
                    </Pressable>
                  )}

                  {isMulti && isOpen ? (
                    <View style={styles.quoteList}>
                      {sortedQ.map((q, qi) => {
                        const diff = q.price - l1.price;
                        const pct = l1.price > 0 ? ((diff / l1.price) * 100).toFixed(1) : '0.0';
                        return (
                          <Pressable
                            key={`${q.v}-${qi}`}
                            style={[styles.qRow, qi === 0 && styles.qRowL1]}
                            onPress={() => openVendorByName(q.v)}
                          >
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={styles.vendorLink}>{q.v}</Text>
                              <TagPill
                                label={qi === 0 ? 'L1' : `+₹${inr(diff)} (+${pct}%)`}
                                tone={qi === 0 ? 'grn' : 'gld'}
                              />
                            </View>
                            <Text style={styles.qPriceLine}>
                              ₹{inr(q.price, 2)} · {q.lead} · {q.pay} · {q.qno} (valid {q.valid})
                            </Text>
                            <Text style={styles.lineMeta}>{q.city} · GSTIN {q.gstin} · {q.st}</Text>
                          </Pressable>
                        );
                      })}
                      <PrimaryButton
                        small
                        variant="outline"
                        label="Open side-by-side compare"
                        onPress={() => router.push('/(app)/vendors/compare')}
                        style={{ marginTop: 8 }}
                      />
                    </View>
                  ) : null}
                </V101Card>
              );
            })}
          </>
        ) : (
          <>
            <View style={styles.filterRow}>
              <FilterChip
                label={catFilter === 'All categories (BOQ heads)' ? 'All BOQ categories' : catFilter}
                active={catFilter !== 'All categories (BOQ heads)'}
                chevron
                onPress={() => setFilterSheetOpen(true)}
              />
              <FilterChip
                label={statusFilter}
                active={statusFilter !== 'All statuses'}
                chevron
                onPress={() => setFilterSheetOpen(true)}
              />
              {catFilter !== 'All categories (BOQ heads)' || statusFilter !== 'All statuses' || query.trim() ? (
                <FilterChip
                  label="Clear"
                  onPress={() => {
                    setCatFilter('All categories (BOQ heads)');
                    setStatusFilter('All statuses');
                    setQuery('');
                  }}
                />
              ) : null}
            </View>
            <Text style={styles.countLine}>Showing {filteredVendors.length} of {vendorsDir.length} vendors · tap to view compliance, quotes &amp; POs</Text>
            {filteredVendors.map(v => (
              <Pressable
                key={v.id}
                style={({ pressed }) => [styles.vendorCard, pressed && { borderColor: Colors.primary }]}
                onPress={() => router.push({ pathname: '/(app)/vendors/[id]', params: { id: v.id } } as never)}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={styles.itemTitle}>{v.name}</Text>
                  <TagPill
                    label={v.st}
                    tone={v.st === 'Active' ? 'grn' : v.st === 'Blacklisted' ? 'ter' : 'gld'}
                  />
                </View>
                <Text style={styles.itemSub}>{v.cat} · {v.city}</Text>
                <View style={styles.vFoot}>
                  <Text style={styles.lineMeta}>Lead time {v.leadTime} · {v.payTerms}</Text>
                  <Text style={styles.itemsCount}>{v.itemsQuoted} item{v.itemsQuoted === 1 ? '' : 's'}</Text>
                </View>
                <Text style={styles.gstLine}>GSTIN {v.gstin} · {v.id}</Text>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>

      <FloatingFab onPress={() => router.push('/(app)/vendors/new')} />

      <VendorFiltersSheet
        visible={filterSheetOpen}
        categories={V101_OPTIONS.lists.vcat
          .filter(c => c.t !== 'All categories (BOQ heads)')
          .map(c => ({ value: c.t, label: c.t }))}
        allCategoryValue="All categories (BOQ heads)"
        selectedCategory={catFilter}
        onSelectCategory={setCatFilter}
        allStatusValue="All statuses"
        selectedStatus={statusFilter}
        onSelectStatus={setStatusFilter}
        onlyMulti={onlyMulti}
        onToggleOnlyMulti={() => setOnlyMulti(v => !v)}
        multiQuotesCount={vendorItems.filter(x => x.q.length >= 2).length}
        resultCount={
          tab === 'items'
            ? filteredItems.reduce((sum, it) => sum + it.q.length, 0)
            : filteredVendors.length
        }
        resultNoun={tab === 'items' ? 'quotation' : 'vendor'}
        onImportExcel={() => {
          setFilterSheetOpen(false);
          Alert.alert(
            'Import vendor list (Excel)',
            'Select an .xlsx vendor list on web Admin — GSTIN and duplicates are validated automatically.',
          );
        }}
        onDownloadCsv={() => {
          setFilterSheetOpen(false);
          void exportTables(
            [
              {
                title: 'Vendors Directory',
                columns: ['Code', 'Name', 'Category', 'City', 'GSTIN', 'Status', 'Lead Time', 'Payment Terms'],
                rows: filteredVendors.map(v => [
                  v.id,
                  v.name,
                  v.cat,
                  v.city,
                  v.gstin,
                  v.st,
                  v.leadTime,
                  v.payTerms,
                ]),
              },
            ],
            'csv',
          );
        }}
        onReset={() => {
          setCatFilter('All categories (BOQ heads)');
          setStatusFilter('All statuses');
          setOnlyMulti(false);
        }}
        onClose={() => setFilterSheetOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  topControls: { padding: 14, paddingBottom: 10, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  content: { padding: 14, paddingBottom: 92 },
  kpiRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  kpiCell: { flex: 1, backgroundColor: Colors.cream, borderRadius: Radius.md, padding: 9, alignItems: 'center' },
  kpiVal: { fontFamily: FontFamily.extraBold, fontSize: 16, color: Colors.primary },
  kpiLbl: { fontFamily: FontFamily.semibold, fontSize: 9.5, color: Colors.textMuted, marginTop: 1 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 10, flexWrap: 'wrap' },
  countLine: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginBottom: 8 },
  itemTitle: { flex: 1, fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text },
  priceBig: { fontFamily: FontFamily.monoMedium, fontSize: 14.5, color: Colors.primary },
  itemSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  itemNote: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textInk, marginTop: 4 },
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
});
