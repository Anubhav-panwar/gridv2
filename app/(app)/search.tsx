/**
 * V101 Global Search Screen (`app/(app)/search.tsx`) — matches Phone #4 in Grid V101 - Mobile App.html.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import { BreadcrumbBar } from '../../src/components/v101/V101UI';
import { useV101Store, V101_MASTER_ITEMS, V101_PEOPLE } from '../../src/v101/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { useAuthStore } from '../../src/auth/store';
import { useQuery } from '@tanstack/react-query';
import { searchRecords } from '../../src/services/directory';

interface SearchItemRow {
  id: string;
  title: string;
  rightMeta: string;
  itemName: string;
}

interface SearchVendorRow {
  id: string;
  title: string;
  rightMeta: string;
}

const GAS_FILTER_CURATED_ITEMS: SearchItemRow[] = [
  {
    id: 'gf-1',
    title: 'FM060000-D20 Madas Make, Gas Filter',
    rightMeta: '3 vendors · L1\n₹3,049.65',
    itemName: 'FM060000-D20 Madas Make, Gas Filter',
  },
  {
    id: 'gf-2',
    title: 'Gas Filter - DN50\n(Madas)',
    rightMeta: '2 vendors · L1\n₹4,042.00',
    itemName: 'Gas Filter - DN50',
  },
  {
    id: 'gf-3',
    title: 'FF10A000 - M20 - Gas Filter 20 micron',
    rightMeta: '1 vendor',
    itemName: 'FF10A000 - M20- Gas Filter 20 micron',
  },
];

const GAS_FILTER_CURATED_VENDORS: SearchVendorRow[] = [
  {
    id: 'V-0031',
    title: 'Gas-train dealer – Madas\n(Mumbai)',
    rightMeta: 'Active · 7\nitems',
  },
  {
    id: 'V-0024',
    title: 'Valves & instrumentation stockist',
    rightMeta: 'Active · 4 items',
  },
];

export default function GlobalSearchScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewGlobalSearchScreen /> : <ServerGlobalSearchScreen />;
}

function ServerGlobalSearchScreen() {
  const user = useAuthStore(s => s.user);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const timer = setTimeout(() => { setQuery(input.trim()); setPage(1); }, 350); return () => clearTimeout(timer); }, [input]);
  const result = useQuery({ queryKey: ['search', user?.id, query, page], queryFn: ({ signal }) => searchRecords(query, page, signal), enabled: query.length > 0 });
  return <View style={styles.root}><V101Header title="Search" showBack showBell={false} showAvatar={false} />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.searchBox}><Feather name="search" size={14} color={Colors.text} /><TextInput style={styles.searchInput} value={input} onChangeText={setInput} placeholder="Search items, vendors, leads…" placeholderTextColor={Colors.textLight} returnKeyType="search" />{input ? <Pressable onPress={() => setInput('')} accessibilityLabel="Clear search"><Feather name="x" size={14} color={Colors.textMuted} /></Pressable> : null}</View>
      {!query ? <Text style={styles.emptyTxt}>Enter a search term.</Text> : result.isPending ? <ActivityIndicator color={Colors.primary} /> : result.isError ? <View style={styles.emptyBox}><Text style={styles.emptyTxt}>{result.error.message}</Text><Text onPress={() => void result.refetch()} style={styles.secHdr}>Try again</Text></View> : <>
        <Text style={styles.secHdr}>{result.data.meta.total} RESULTS</Text>
        {result.data.data.length ? <View style={styles.groupCard}>{result.data.data.map((record, index) => {
          const title = record.companyName || record.fullName || record.name || record.title || record.code || record.id;
          const onPressRecord = () => {
            if (record.kind === 'employees' || record.kind === 'users') {
              router.push({ pathname: '/(app)/profile', params: { id: record.id, name: title } });
            } else if (record.kind === 'tasks') {
              router.push({ pathname: '/(app)/task-detail', params: { id: record.id } });
            } else if (record.kind === 'leads') {
              router.push({ pathname: '/(app)/leads/industrial/[id]', params: { id: record.id } });
            }
          };
          const navigable = ['employees', 'users', 'tasks', 'leads'].includes(record.kind);
          return navigable ? (
            <Pressable key={record.id} style={[styles.optRow, index === result.data.data.length - 1 && styles.optRowLast]} onPress={onPressRecord}>
              <Text style={styles.optTitle}>{title}</Text>
              <Text style={styles.optRight}>{record.kind}</Text>
            </Pressable>
          ) : (
            <View key={record.id} style={[styles.optRow, index === result.data.data.length - 1 && styles.optRowLast]}>
              <Text style={styles.optTitle}>{title}</Text>
              <Text style={styles.optRight}>{record.kind}</Text>
            </View>
          );
        })}</View> : <View style={styles.emptyBox}><Text style={styles.emptyTxt}>No matching records.</Text></View>}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.secHdr} onPress={() => setPage(Math.max(1, page - 1))}>{page > 1 ? 'Previous' : ''}</Text><Text style={styles.secHdr}>Page {page}</Text><Text style={styles.secHdr} onPress={() => { if (page * result.data.meta.pageSize < result.data.meta.total) setPage(page + 1); }}>{page * result.data.meta.pageSize < result.data.meta.total ? 'Next' : ''}</Text></View>
      </>}
    </ScrollView></View>;
}

function PreviewGlobalSearchScreen() {
  const [query, setQuery] = useState('gas filter');
  const { leads, tasks, vendorsDir, vendorItems } = useV101Store();

  const quoteCounts = useMemo(() => {
    const map: Record<string, { count: number; l1?: string }> = {};
    vendorItems.forEach(g => {
      const l1Row = g.q.find(x => /L1/i.test(String(x.price)));
      const firstPrice = l1Row?.price || g.q[0]?.price;
      const cleanPrice = firstPrice ? String(firstPrice).replace(/\s*L1$/i, '').trim() : undefined;
      map[g.item.toLowerCase()] = {
        count: g.q.length,
        l1: cleanPrice && cleanPrice !== 'on request' ? cleanPrice : undefined,
      };
    });
    return map;
  }, [vendorItems]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (s: string) => !q || s.toLowerCase().includes(q);

    // Exact curated parity when searching "gas filter" (matches Phone #4 in Grid V101 - Mobile App.html)
    const isGasFilterQuery = q === 'gas filter';

    const itemRows: SearchItemRow[] = isGasFilterQuery
      ? GAS_FILTER_CURATED_ITEMS
      : V101_MASTER_ITEMS.filter(it => match(`${it[0]} ${it[1]} ${it[2]} ${it[3]} ${it[4]}`))
          .sort((a, b) => {
            const aQuoted = a[6] && a[6] !== '—' ? 0 : 1;
            const bQuoted = b[6] && b[6] !== '—' ? 0 : 1;
            return aQuoted - bQuoted;
          })
          .slice(0, q ? 8 : 6)
          .map((it, idx) => {
            const qm = quoteCounts[String(it[0]).toLowerCase()];
            const hasSeedQuotes = it[6] && it[6] !== '—';
            const rightMeta = qm
              ? `${qm.count} vendor${qm.count > 1 ? 's' : ''}${qm.l1 ? ` · L1\n${qm.l1}` : ''}`
              : hasSeedQuotes
              ? `${it[6]} · L1${it[7] && it[7] !== '—' ? `\n${it[7]}` : ''}`
              : it[5] && it[5] !== '—'
              ? it[5]
              : '1 vendor';
            return {
              id: `${it[0]}-${idx}`,
              title: it[0],
              rightMeta,
              itemName: it[0],
            };
          });

    const quotedVendorNames = new Set<string>();
    if (q && !isGasFilterQuery) {
      vendorItems.forEach(g => {
        if (`${g.item} ${g.cat} ${g.sub}`.toLowerCase().includes(q)) {
          g.q.forEach(x => quotedVendorNames.add(x.v));
        }
      });
    }

    const vendorRows: SearchVendorRow[] = isGasFilterQuery
      ? GAS_FILTER_CURATED_VENDORS
      : vendorsDir
          .filter(v => match(`${v.id} ${v.name} ${v.city} ${v.cat} ${v.notes || ''}`) || quotedVendorNames.has(v.name))
          .slice(0, 5)
          .map(v => ({
            id: v.id,
            title: v.name,
            rightMeta: `${v.st} · ${v.itemsQuoted} items`,
          }));

    const matchedLeads = leads
      .filter(l => match(`${l.id} ${l.n} ${l.city} ${l.state} ${l.plant} ${l.fuel} ${l.equip} ${l.owner}`))
      .slice(0, 6);

    const matchedTasks = q
      ? tasks.filter(t => !t.del && match(`${t.id} ${t.t} ${t.lead}`)).slice(0, 5)
      : [];

    const matchedPeople = q
      ? V101_PEOPLE.filter(p => match(`${p.n} ${p.o} ${p.r}`)).slice(0, 4)
      : [];

    return {
      items: itemRows,
      vendors: vendorRows,
      leads: matchedLeads,
      tasks: matchedTasks,
      people: matchedPeople,
    };
  }, [query, leads, tasks, vendorsDir, vendorItems, quoteCounts]);

  const qLabel = query.trim() || 'your query';

  return (
    <View style={styles.root}>
      <V101Header title="Search" showBack showBell={false} showAvatar={false} onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.push('/leads' as never)}>
          <BreadcrumbBar parts={['Leads', 'Search']} />
        </Pressable>

        <View style={styles.searchBox}>
          <Feather name="search" size={14} color={Colors.text} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search items, vendors, leads…"
            placeholderTextColor={Colors.textLight}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
              <Feather name="x" size={14} color={Colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* ITEMS */}
        <Text style={styles.secHdr}>
          {`ITEMS · ${results.items.length} OF ${V101_MASTER_ITEMS.length}`}
        </Text>
        {results.items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTxt}>{`No item mentions "${qLabel}"`}</Text>
          </View>
        ) : (
          <View style={styles.groupCard}>
            {results.items.map((it, idx) => (
              <Pressable
                key={it.id}
                style={[styles.optRow, idx === results.items.length - 1 && styles.optRowLast]}
                onPress={() => router.push({ pathname: '/items/[id]', params: { id: it.itemName } } as never)}
              >
                <Text style={styles.optTitle}>{it.title}</Text>
                <Text style={styles.optRight}>{it.rightMeta}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* VENDORS */}
        <Text style={styles.secHdr}>{`VENDORS · ${results.vendors.length}`}</Text>
        {results.vendors.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTxt}>{`No vendor mentions "${qLabel}"`}</Text>
          </View>
        ) : (
          <View style={styles.groupCard}>
            {results.vendors.map((v, idx) => (
              <Pressable
                key={v.id}
                style={[styles.optRow, idx === results.vendors.length - 1 && styles.optRowLast]}
                onPress={() => router.push({ pathname: '/vendors/[id]', params: { id: v.id } } as never)}
              >
                <Text style={styles.optTitle}>{v.title}</Text>
                <Text style={styles.optRight}>{v.rightMeta}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* LEADS */}
        <Text style={styles.secHdr}>{`LEADS · ${results.leads.length}`}</Text>
        {results.leads.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTxt}>{`No lead mentions “${qLabel}”`}</Text>
          </View>
        ) : (
          <View style={styles.groupCard}>
            {results.leads.map((l, idx) => (
              <Pressable
                key={l.id}
                style={[styles.optRow, idx === results.leads.length - 1 && styles.optRowLast]}
                onPress={() => {
                  const seg = l.seg === 'retail' ? 'retail' : l.seg === 'teaas' ? 'teaas' : 'industrial';
                  router.push({ pathname: `/leads/${seg}/[id]`, params: { id: l.id } } as never);
                }}
              >
                <Text style={styles.optTitle}>{l.n}</Text>
                <Text style={styles.optRight}>{`${l.st}\nScore ${l.score}`}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {results.tasks.length > 0 ? (
          <>
            <Text style={styles.secHdr}>{`TASKS · ${results.tasks.length}`}</Text>
            <View style={styles.groupCard}>
              {results.tasks.map((t, idx) => (
                <Pressable
                  key={t.id}
                  style={[styles.optRow, idx === results.tasks.length - 1 && styles.optRowLast]}
                  onPress={() => router.push({ pathname: '/task-detail', params: { id: t.id } } as never)}
                >
                  <Text style={styles.optTitle}>{t.t}</Text>
                  <Text style={styles.optRight}>{t.p}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {results.people.length > 0 ? (
          <>
            <Text style={styles.secHdr}>{`PEOPLE · ${results.people.length}`}</Text>
            <View style={styles.groupCard}>
              {results.people.map((p, idx) => (
                <Pressable
                  key={p.n}
                  style={[styles.optRow, idx === results.people.length - 1 && styles.optRowLast]}
                  onPress={() => router.push({ pathname: '/profile', params: { name: p.n } } as never)}
                >
                  <Text style={styles.optTitle}>{p.n}</Text>
                  <Text style={styles.optRight}>{p.o}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 32 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    borderWidth: 1.4,
    borderColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 4,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 12.5,
    color: Colors.text,
    padding: 0,
  },
  secHdr: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: Colors.primary,
    paddingTop: 10,
    paddingBottom: 5,
  },
  groupCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5EAE7',
    overflow: 'hidden',
    shadowColor: '#14201B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E8ECEA',
  },
  optRowLast: {
    borderBottomWidth: 0,
  },
  optTitle: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.text,
    lineHeight: 16.5,
  },
  optRight: {
    fontFamily: FontFamily.regular,
    fontSize: 10.5,
    color: Colors.textMuted,
    textAlign: 'right',
    lineHeight: 14,
    maxWidth: '48%',
  },
  emptyBox: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  emptyTxt: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
  },
});
