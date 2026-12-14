/**
 * M07B Retail Leads — list screen
 * Search, stage filter chips, paginated FlatList, navigate to detail.
 */

import { useCallback, useRef, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, Pressable, ActivityIndicator,
  TextInput, ScrollView, RefreshControl, Platform,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useAuthStore } from '../../../../src/auth/store';
import { request } from '../../../../src/lib/api';
import { Colors, FontSize, Radius, Spacing } from '../../../../src/components/theme';
import type { RetailLeadListItem, RetailLeadListResponse } from '../../../../src/leads/retail/types';
import type { LeadStage } from '../../../../src/leads/industrial/types';
import {
  RETAIL_STAGE_FILTER_OPTIONS,
  retailStageLabel,
  stageBadgeStyle,
  priorityBadgeStyle,
  priorityLabel,
  formatDealValueYear,
  formatCylinders,
  formatDate,
  followUpLabel,
  isOverdue,
} from '../../../../src/leads/retail/utils';

const PAGE_SIZE = 20;

// ─── Stage filter chips ───────────────────────────────────────────────────

function StageChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

// ─── Lead list card ───────────────────────────────────────────────────────

function LeadCard({ item }: { item: RetailLeadListItem }) {
  const sb = stageBadgeStyle(item.stage);
  const pb = priorityBadgeStyle(item.priority);
  const cylinders = formatCylinders(item.cylindersPerMonth);
  const dealValue = formatDealValueYear(item.dealValuePerYear);
  const hasFollowUp = !!item.followUpDue;
  const followUpOverdue = hasFollowUp && isOverdue(item.followUpDue!, null);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push({ pathname: '/(app)/leads/retail/[id]', params: { id: item.id } })}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardMain}>
          <Text style={styles.companyName} numberOfLines={1}>{item.companyName}</Text>
          {(item.city || item.state) && (
            <Text style={styles.location} numberOfLines={1}>
              {[item.city, item.state].filter(Boolean).join(', ')}
            </Text>
          )}
        </View>
        <View style={[styles.stageBadge, { backgroundColor: sb.bg, borderColor: sb.border }]}>
          <Text style={[styles.stageBadgeText, { color: sb.text }]}>{retailStageLabel(item.stage)}</Text>
        </View>
      </View>

      <View style={styles.cardMeta}>
        {item.priority && (
          <View style={[styles.priorityBadge, { backgroundColor: pb.bg, borderColor: pb.border }]}>
            <Text style={[styles.priorityBadgeText, { color: pb.text }]}>{priorityLabel(item.priority)}</Text>
          </View>
        )}
        {cylinders !== '—' && (
          <View style={styles.cylinderChip}>
            <Feather name="package" size={10} color={Colors.primary} />
            <Text style={styles.cylinderText}>{cylinders}</Text>
          </View>
        )}
        {dealValue !== '—' && (
          <View style={styles.dealChip}>
            <Feather name="trending-up" size={10} color="#059669" />
            <Text style={styles.dealText}>{dealValue}</Text>
          </View>
        )}
        {item.score != null && (
          <View style={styles.scoreChip}>
            <Text style={styles.scoreText}>Score {item.score}</Text>
          </View>
        )}
      </View>

      <View style={styles.cardFooter}>
        {item.owner && (
          <Text style={styles.footerText} numberOfLines={1}>
            <Feather name="user" size={10} color={Colors.textLight} /> {item.owner.displayName}
          </Text>
        )}
        {item.followUpDue && (
          <Text style={[styles.footerText, followUpOverdue && styles.overdueText]} numberOfLines={1}>
            <Feather name="clock" size={10} color={followUpOverdue ? Colors.error : Colors.textLight} />
            {' '}{followUpLabel(item.followUpDue, null)}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

// ─── Main list screen ─────────────────────────────────────────────────────

export default function RetailLeadListScreen() {
  const { accessToken } = useAuthStore();
  const token = accessToken ?? '';

  const [items, setItems] = useState<RetailLeadListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [draftSearch, setDraftSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<LeadStage | ''>('');

  const reqIdRef = useRef(0);
  const initializedRef = useRef(false);
  // Refs mirror state so useFocusEffect closure never captures stale values (D1 pattern).
  const searchRef = useRef<string>('');
  const stageFilterRef = useRef<LeadStage | ''>('');

  async function loadPage(p: number, q: string, stage: LeadStage | '', silent = false) {
    if (p === 1 && !silent) setLoading(true);
    if (p > 1) setLoadingMore(true);
    setError('');
    const reqId = ++reqIdRef.current;

    const params = new URLSearchParams({ page: String(p), limit: String(PAGE_SIZE) });
    if (q.trim()) params.set('search', q.trim());
    if (stage) params.set('stage', stage);

    try {
      const resp = await request<RetailLeadListResponse>(
        `/leads/retail?${params.toString()}`, {}, token,
      );
      if (reqId !== reqIdRef.current) return;
      initializedRef.current = true;
      if (p === 1) {
        setItems(resp.data);
      } else {
        setItems(prev => [...prev, ...resp.data]);
      }
      setTotal(resp.total);
      setPage(p);
    } catch (e) {
      if (reqId !== reqIdRef.current) return;
      setError(e instanceof Error ? e.message : 'Failed to load leads.');
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }

  useFocusEffect(
    useCallback(() => {
      // Always read from refs so returning from detail preserves current filters (D1 pattern).
      void loadPage(1, searchRef.current, stageFilterRef.current, initializedRef.current);
    }, [token]),
  );

  function onRefresh() {
    setRefreshing(true);
    void loadPage(1, searchRef.current, stageFilterRef.current, true);
  }

  function applySearch() {
    searchRef.current = draftSearch;
    setSearch(draftSearch);
    void loadPage(1, draftSearch, stageFilterRef.current);
  }

  function applyStageFilter(s: LeadStage | '') {
    stageFilterRef.current = s;
    setStageFilter(s);
    void loadPage(1, searchRef.current, s);
  }

  function loadMore() {
    const hasMore = items.length < total;
    if (!hasMore || loadingMore || loading) return;
    void loadPage(page + 1, searchRef.current, stageFilterRef.current, true);
  }

  const hasData = initializedRef.current;

  if (loading && !hasData) {
    return (
      <View style={styles.centred}>
        <ActivityIndicator color={Colors.primary} size="large" />
        <Text style={styles.loadingText}>Loading leads…</Text>
      </View>
    );
  }

  if (error && !hasData) {
    return (
      <View style={styles.centred}>
        <Feather name="wifi-off" size={36} color={Colors.textMuted} />
        <Text style={styles.errorTitle}>Couldn't load leads</Text>
        <Text style={styles.errorBody}>{error}</Text>
        <Pressable style={styles.retryBtn} onPress={() => void loadPage(1, searchRef.current, stageFilterRef.current)}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      {/* Search bar */}
      <View style={styles.searchBar}>
        <Feather name="search" size={15} color={Colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search company, city, contact…"
          placeholderTextColor={Colors.textLight}
          value={draftSearch}
          onChangeText={setDraftSearch}
          onSubmitEditing={applySearch}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {draftSearch !== search && (
          <Pressable style={styles.searchGoBtn} onPress={applySearch}>
            <Text style={styles.searchGoText}>Go</Text>
          </Pressable>
        )}
      </View>

      {/* Stage filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroll}
      >
        {RETAIL_STAGE_FILTER_OPTIONS.map(opt => (
          <StageChip
            key={opt.value}
            label={opt.label}
            active={stageFilter === opt.value}
            onPress={() => applyStageFilter(opt.value)}
          />
        ))}
      </ScrollView>

      {/* Total count */}
      <View style={styles.countRow}>
        <Text style={styles.countLabel}>
          {total} lead{total !== 1 ? 's' : ''}
          {stageFilter ? ` · ${retailStageLabel(stageFilter)}` : ''}
          {search ? ` · "${search}"` : ''}
        </Text>
        {loading && hasData && <ActivityIndicator size="small" color={Colors.primary} />}
      </View>

      {/* List */}
      <FlatList
        data={items}
        keyExtractor={i => i.id}
        renderItem={({ item }) => <LeadCard item={item} />}
        contentContainerStyle={styles.listContent}
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
            tintColor={Colors.primary} colors={[Colors.primary]} />
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyState}>
              <Feather name="inbox" size={40} color={Colors.textLight} />
              <Text style={styles.emptyTitle}>No leads found</Text>
              <Text style={styles.emptyBody}>
                {search || stageFilter ? 'Try clearing the search or filter.' : 'No retail leads yet.'}
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={loadingMore ? (
          <View style={styles.footerLoader}>
            <ActivityIndicator color={Colors.primary} size="small" />
          </View>
        ) : undefined}
      />

      {error && hasData && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{error}</Text>
          <Pressable onPress={() => void loadPage(page, searchRef.current, stageFilterRef.current, true)}>
            <Text style={styles.errorBannerRetry}>Retry</Text>
          </Pressable>
        </View>
      )}

      <Pressable
        style={styles.fab}
        onPress={() => router.push('/(app)/leads/retail/new')}
        accessibilityLabel="New retail lead"
      >
        <Feather name="plus" size={22} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Colors.background },

  // Search
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: FontSize.base, color: Colors.text, paddingVertical: 2 },
  searchGoBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    marginLeft: 8,
  },
  searchGoText: { color: '#fff', fontSize: FontSize.xs, fontWeight: '700' },

  // Filter chips
  chipScroll: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  chipRow: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  chipActive: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  chipText: { fontSize: FontSize.xs, color: Colors.textMuted, fontWeight: '600' },
  chipTextActive: { color: Colors.primary },

  // Count row
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
  },
  countLabel: { color: Colors.textMuted, fontSize: FontSize.xs, fontWeight: '600', flex: 1 },

  // List
  listContent: { paddingHorizontal: Spacing.xl, paddingBottom: 40, gap: Spacing.sm },

  // Card
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: 8,
  },
  cardPressed: { opacity: 0.85 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardMain: { flex: 1 },
  companyName: { color: Colors.text, fontSize: FontSize.base, fontWeight: '600' },
  location: { color: Colors.textMuted, fontSize: FontSize.xs, marginTop: 2 },
  stageBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  stageBadgeText: { fontSize: FontSize.xs, fontWeight: '600' },

  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  priorityBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  priorityBadgeText: { fontSize: FontSize.xs, fontWeight: '600' },
  cylinderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.primarySoft,
    borderRadius: Radius.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  cylinderText: { color: Colors.primary, fontSize: FontSize.xs, fontWeight: '700' },
  dealChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#D1FAE5',
    borderRadius: Radius.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dealText: { color: '#059669', fontSize: FontSize.xs, fontWeight: '700' },
  scoreChip: {
    backgroundColor: '#F9FAFB',
    borderRadius: Radius.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  scoreText: { color: Colors.textMuted, fontSize: FontSize.xs },

  cardFooter: { flexDirection: 'row', gap: 12 },
  footerText: { color: Colors.textLight, fontSize: FontSize.xs },
  overdueText: { color: Colors.error },

  // States
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl, gap: 12 },
  loadingText: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: 8 },
  errorTitle: { color: Colors.primaryDark, fontSize: FontSize.lg, fontWeight: '700', textAlign: 'center' },
  errorBody: { color: Colors.textMuted, fontSize: FontSize.sm, textAlign: 'center' },
  retryBtn: { backgroundColor: Colors.primary, paddingHorizontal: 24, paddingVertical: 10, borderRadius: Radius.sm },
  retryText: { color: '#fff', fontWeight: '600', fontSize: FontSize.sm },
  emptyState: { paddingTop: 60, alignItems: 'center', gap: 8 },
  emptyTitle: { color: Colors.primaryDark, fontSize: FontSize.md, fontWeight: '600' },
  emptyBody: { color: Colors.textMuted, fontSize: FontSize.sm, textAlign: 'center', paddingHorizontal: 24 },
  footerLoader: { paddingVertical: Spacing.lg, alignItems: 'center' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#FCA5A5',
    padding: Spacing.md,
    gap: 8,
  },
  errorBannerText: { flex: 1, color: '#991B1B', fontSize: FontSize.xs },
  errorBannerRetry: { color: Colors.error, fontWeight: '700', fontSize: FontSize.xs },

  fab: {
    position: 'absolute', right: Spacing.xl, bottom: 24,
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
    elevation: 4, shadowColor: '#000', shadowOpacity: 0.2,
    shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
});
