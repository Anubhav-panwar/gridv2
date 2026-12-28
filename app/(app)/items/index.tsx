import React, { useMemo, useState } from 'react';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { ServerItemsMasterScreen } from '../../../src/components/v101/ServerItemsScreens';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { FilterChip, FloatingFab, SearchBar, TagPill } from '../../../src/components/v101/V101UI';
import { PickerSheet } from '../../../src/components/v101/V101Sheets';
import { useV101Store, V101_MASTER_ITEMS, V101_OPTIONS } from '../../../src/v101/store';

export default function ItemsMasterScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewItemsMasterScreen />;
  return <ServerItemsMasterScreen />;
}

function PreviewItemsMasterScreen() {
  const newItemRequests = useV101Store(s => s.newItemRequests);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All categories');
  const [sub, setSub] = useState('All sub-categories');
  const [sheet, setSheet] = useState<'cat' | 'sub' | null>(null);

  const subOptions = useMemo(() => {
    const cleanCat = cat.replace(/ ·.*|\s*\(\d+.*?\)$/, '').trim();
    const tree = (V101_OPTIONS.tree as unknown as Record<string, Array<[string, string[]]>>)[cleanCat];
    if (tree) return [{ value: 'All sub-categories', label: 'All sub-categories' }, ...tree.map(s => ({ value: s[0], label: `${s[0]} (${s[1].length})` }))];
    return V101_OPTIONS.lists.itemsSub.map(s => ({ value: s.t, label: s.t }));
  }, [cat]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cleanCat = cat.replace(/ ·.*|\s*\(\d+.*?\)$/, '').trim();
    const cleanSub = sub.replace(/\s*\(\d+\)$/, '').trim();
    return V101_MASTER_ITEMS.filter(row => {
      if (cat !== 'All categories' && row[2] !== cleanCat) return false;
      if (sub !== 'All sub-categories' && row[3] !== cleanSub) return false;
      if (q && !`${row[0]} ${row[1]} ${row[2]} ${row[3]}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, cat, sub]);

  const pendingReq = newItemRequests.filter(x => x.st === 'pending').length;

  return (
    <View style={styles.root}>
      <V101Header
        title="Items"
        showBack
        rightText="Sync Zoho"
        onRightText={() => Alert.alert('Zoho sync', 'Synced 927 items across 17 categories — up to date.')}
      />

      <View style={styles.top}>
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search 927 items by name, SKU, HSN…" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <FilterChip label={cat} active={cat !== 'All categories'} chevron onPress={() => setSheet('cat')} />
          <FilterChip label={sub} active={sub !== 'All sub-categories'} chevron onPress={() => setSheet('sub')} />
          <FilterChip
            label={`New item requests${pendingReq ? ` (${pendingReq})` : ''}`}
            active={pendingReq > 0}
            onPress={() => router.push('/(app)/items/new-request')}
          />
          {cat !== 'All categories' || sub !== 'All sub-categories' || query.trim() ? (
            <FilterChip
              label="Clear filters"
              onPress={() => {
                setCat('All categories');
                setSub('All sub-categories');
                setQuery('');
              }}
            />
          ) : null}
        </ScrollView>
        <Text style={styles.count}>
          Showing {Math.min(filtered.length, 60)} of {filtered.length} matching items (927 master) · Zoho rates stay as reference; PO prices come from vendor quotes.
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {filtered.slice(0, 60).map((it, idx) => (
          <Pressable
            key={`${it[0]}-${idx}`}
            style={({ pressed }) => [styles.card, pressed && { borderColor: Colors.primary }]}
            onPress={() => router.push({ pathname: '/(app)/items/[id]', params: { id: it[0] } } as never)}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={styles.title} numberOfLines={2}>{it[0]}</Text>
              <Text style={styles.rate}>{it[5]}</Text>
            </View>
            <Text style={styles.sub}>{it[2]} › {it[3]}</Text>
            <View style={styles.foot}>
              <Text style={styles.mono}>{it[1]}</Text>
              <TagPill label={`Per ${it[4]}`} tone="gry" />
            </View>
          </Pressable>
        ))}
      </ScrollView>

      <FloatingFab onPress={() => router.push('/(app)/items/new-request')} />

      <PickerSheet
        visible={sheet === 'cat'}
        title="Category (17 categories)"
        options={V101_OPTIONS.lists.itemsCat.map(c => ({ value: c.t, label: c.t }))}
        selected={cat}
        onSelect={v => { setCat(v); setSub('All sub-categories'); }}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'sub'}
        title="Sub-category"
        options={subOptions}
        selected={sub}
        onSelect={setSub}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  top: { padding: 14, paddingBottom: 8, backgroundColor: '#FFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  chips: { gap: 6, paddingVertical: 8 },
  count: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, lineHeight: 16 },
  content: { padding: 14, paddingBottom: 92 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: Colors.borderWarm, padding: 13, marginBottom: 9 },
  title: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  rate: { fontFamily: FontFamily.monoMedium, fontSize: 13, color: Colors.primary },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 3 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  mono: { fontFamily: FontFamily.mono, fontSize: 10.5, color: Colors.textMuted },
});
