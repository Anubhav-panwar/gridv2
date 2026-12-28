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
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canViewSystemActivity } from '../../src/auth/roles';
import { Colors, FontFamily, Radius, formatDateTime } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  KvRow,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import {
  exportSystemActivity,
  formatActivityModuleLabel,
  listOfficesAdmin,
  listSystemActivity,
  sanitizeActivityChanges,
  type SystemActivityEvent,
} from '../../src/services/admin';
import { listEmployees } from '../../src/services/tasks';
import { downloadAuthenticatedAnyFile, exportTables } from '../../src/lib/exportTables';

const MODULE_OPTIONS = [
  { value: '', label: 'All modules' },
  { value: 'leads', label: 'Leads' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'vendors', label: 'Vendors' },
  { value: 'proposals', label: 'Proposals' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'leave', label: 'Leave' },
  { value: 'employees', label: 'People' },
  { value: 'priority-rules', label: 'Priority rules' },
  { value: 'price-bases', label: 'Price basis' },
  { value: 'masters', label: 'Masters' },
  { value: 'roles', label: 'Roles & permissions' },
  { value: 'offices', label: 'Offices' },
  { value: 'settings', label: 'Settings' },
  { value: 'reporting-timings', label: 'Reporting timings' },
];

export default function SystemActivityScreen() {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role?.key || 'MEMBER';
  const canView = canViewSystemActivity(permissions, roleKey);

  const [search, setSearch] = useState('');
  const [moduleCode, setModuleCode] = useState('');
  const [officeId, setOfficeId] = useState('');
  const [actorId, setActorId] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);
  const [picker, setPicker] = useState<'module' | 'office' | 'actor' | null>(null);
  const [selected, setSelected] = useState<SystemActivityEvent | null>(null);
  const [exporting, setExporting] = useState(false);

  const lookups = useQuery({
    queryKey: ['activity-lookups', user?.id],
    queryFn: async ({ signal }) => {
      const [employeesRes, offices] = await Promise.all([
        listEmployees(signal).catch(() => ({ data: [], meta: { total: 0 } })),
        listOfficesAdmin(signal).catch(() => []),
      ]);
      return { employees: employeesRes.data || [], offices };
    },
    enabled: !!user?.id && canView,
  });

  const activityQuery = useQuery({
    queryKey: ['system-activity', user?.id, search, moduleCode, officeId, actorId, sortOrder, page],
    queryFn: ({ signal }) =>
      listSystemActivity(
        {
          page,
          pageSize: 30,
          search: search.trim() || undefined,
          moduleCode: moduleCode || undefined,
          officeId: officeId || undefined,
          actorId: actorId || undefined,
          sortOrder,
        },
        signal,
      ),
    enabled: !!user?.id && canView,
  });

  const empNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of lookups.data?.employees || []) {
      map.set(e.id, e.fullName);
    }
    return map;
  }, [lookups.data?.employees]);

  const officeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of lookups.data?.offices || []) {
      map.set(o.id, o.name);
    }
    return map;
  }, [lookups.data?.offices]);

  const rows = activityQuery.data?.data || [];
  const total = activityQuery.data?.meta?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / 30));

  async function handleExport(format: 'csv' | 'xlsx') {
    setExporting(true);
    try {
      const res = await exportSystemActivity(format, {
        moduleCode: moduleCode || undefined,
        officeId: officeId || undefined,
        actorId: actorId || undefined,
        search: search.trim() || undefined,
      });
      const fileId = res?.data?.resultFileId;
      if (fileId) {
        await downloadAuthenticatedAnyFile(
          fileId,
          `system-activity.${format}`,
          format === 'csv'
            ? 'text/csv'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'System Activity Export',
        );
        return;
      }
      throw new Error('Export file ID unavailable');
    } catch {
      const fallbackRows = rows.map(r => [
        r.createdAt || '',
        r.actorName || empNameById.get(r.actorId || '') || r.actorId || '',
        formatActivityModuleLabel(r.moduleCode),
        r.actionCode || '',
        r.entityId || '',
        JSON.stringify(sanitizeActivityChanges(r.changes) || {}),
      ]);
      await exportTables(
        [
          {
            title: 'Audit Events',
            columns: ['Timestamp', 'Actor', 'Module', 'Action', 'Entity ID', 'Changes'],
            rows: fallbackRows,
          },
        ],
        'csv',
        `system-activity-${page}`,
      );
    } finally {
      setExporting(false);
    }
  }

  function openEntity(ev: SystemActivityEvent) {
    const mod = String(ev.moduleCode || '').toLowerCase();
    const id = ev.entityId || '';
    setSelected(null);
    if (!id) return;
    if (mod === 'leads') router.push({ pathname: '/(app)/leads/industrial/[id]', params: { id } } as never);
    else if (mod === 'tasks') router.push({ pathname: '/(app)/task-detail', params: { id } } as never);
    else if (mod === 'vendors') router.push({ pathname: '/(app)/vendors/[id]', params: { id } } as never);
    else if (mod === 'items') router.push({ pathname: '/(app)/items/[id]', params: { id } } as never);
    else if (mod === 'proposals') router.push({ pathname: '/(app)/proposal', params: { proposalId: id } } as never);
    else if (mod === 'employees') router.push({ pathname: '/(app)/profile', params: { id } } as never);
  }

  if (!canView) {
    return (
      <View style={styles.screen}>
        <V101Header title="System activity" showBack onBack={() => router.back()} />
        <View style={styles.scrollContent}>
          <BreadcrumbBar parts={['More', 'System activity']} />
          <V101Card>
            <Text style={styles.title}>Access restricted</Text>
            <Text style={styles.sub}>Only Admin or roles with Audit approve access can view System Activity.</Text>
          </V101Card>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <V101Header title="System activity" showBack onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={activityQuery.isRefetching}
            onRefresh={() => void activityQuery.refetch()}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={['More', 'System activity']} />
        <Text style={styles.sub}>
          Audit trail of every create, edit, approval, restore, and configuration change across Grid.
        </Text>

        <SearchBar
          value={search}
          onChangeText={v => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search actor, module, entity ID…"
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <FilterChip
            label={moduleCode ? formatActivityModuleLabel(moduleCode) : 'Module'}
            active={!!moduleCode}
            chevron
            onPress={() => setPicker('module')}
          />
          <FilterChip
            label={officeId ? officeNameById.get(officeId) || 'Office' : 'Office'}
            active={!!officeId}
            chevron
            onPress={() => setPicker('office')}
          />
          <FilterChip
            label={actorId ? empNameById.get(actorId) || 'Person' : 'Person'}
            active={!!actorId}
            chevron
            onPress={() => setPicker('actor')}
          />
          <FilterChip
            label={sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}
            active
            onPress={() => setSortOrder(s => (s === 'desc' ? 'asc' : 'desc'))}
          />
          {moduleCode || officeId || actorId || search.trim() ? (
            <FilterChip
              label="Clear"
              onPress={() => {
                setModuleCode('');
                setOfficeId('');
                setActorId('');
                setSearch('');
                setPage(1);
              }}
            />
          ) : null}
        </ScrollView>

        <View style={styles.rowBetween}>
          <Text style={styles.metaTxt}>{`${total} audit events · page ${page} of ${totalPages}`}</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <PrimaryButton
              small
              variant="outline"
              icon="download"
              label={exporting ? 'Exporting…' : 'CSV'}
              disabled={exporting}
              onPress={() => void handleExport('csv')}
            />
            <PrimaryButton
              small
              variant="outline"
              label="XLSX"
              disabled={exporting}
              onPress={() => void handleExport('xlsx')}
            />
          </View>
        </View>

        {activityQuery.isPending ? (
          <V101Card>
            <ActivityIndicator color={Colors.primary} />
          </V101Card>
        ) : activityQuery.isError ? (
          <V101Card>
            <Text style={styles.sub}>{activityQuery.error.message}</Text>
            <PrimaryButton small label="Retry" onPress={() => void activityQuery.refetch()} style={{ marginTop: 8 }} />
          </V101Card>
        ) : rows.length === 0 ? (
          <V101Card>
            <Text style={styles.sub}>No audit events match your current filters.</Text>
          </V101Card>
        ) : (
          rows.map(ev => {
            const actor = ev.actorName || empNameById.get(ev.actorId || '') || ev.actorId || 'System';
            const cleanChanges = sanitizeActivityChanges(ev.changes);
            const summary = cleanChanges ? JSON.stringify(cleanChanges).slice(0, 96) : '';
            return (
              <Pressable key={ev.id} onPress={() => setSelected(ev)}>
                <V101Card>
                  <View style={styles.rowBetween}>
                    <Text style={styles.title} numberOfLines={1}>
                      {`${formatActivityModuleLabel(ev.moduleCode)} · ${ev.actionCode || 'update'}`}
                    </Text>
                    <TagPill label={ev.actionCode || 'event'} tone="grn" />
                  </View>
                  <Text style={styles.sub}>
                    {`${actor}${ev.createdAt ? ` · ${formatDateTime(ev.createdAt)}` : ''}`}
                  </Text>
                  {ev.entityId ? (
                    <Text style={[styles.sub, { fontFamily: FontFamily.semibold, marginTop: 3 }]}>
                      {`Record: ${ev.entityType || ev.moduleCode || 'item'} · ${ev.entityId}`}
                    </Text>
                  ) : null}
                  {summary && summary !== '{}' ? (
                    <Text style={styles.diffPreview} numberOfLines={2}>{summary}</Text>
                  ) : null}
                </V101Card>
              </Pressable>
            );
          })
        )}

        {totalPages > 1 ? (
          <View style={[styles.rowBetween, { marginTop: 8 }]}>
            <PrimaryButton
              small
              variant="outline"
              label="Previous"
              disabled={page <= 1}
              onPress={() => setPage(p => Math.max(1, p - 1))}
            />
            <Text style={styles.metaTxt}>{`Page ${page} / ${totalPages}`}</Text>
            <PrimaryButton
              small
              variant="outline"
              label="Next"
              disabled={page >= totalPages}
              onPress={() => setPage(p => Math.min(totalPages, p + 1))}
            />
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={!!selected} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSelected(null)}>
        {selected ? (
          <View style={styles.screen}>
            <V101Header title="Audit event" showBack onBack={() => setSelected(null)} showBell={false} showAvatar={false} />
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <V101Card>
                <KvRow label="Module" value={formatActivityModuleLabel(selected.moduleCode)} />
                <KvRow label="Action" value={selected.actionCode || '—'} />
                <KvRow
                  label="Actor"
                  value={selected.actorName || empNameById.get(selected.actorId || '') || selected.actorId || 'System'}
                />
                <KvRow
                  label="Timestamp"
                  value={selected.createdAt ? formatDateTime(selected.createdAt) : '—'}
                />
                <KvRow label="Entity ID" value={selected.entityId || '—'} mono last />
              </V101Card>

              <SectionLabel>Recorded field changes</SectionLabel>
              <V101Card>
                <Text style={styles.jsonBlock}>
                  {JSON.stringify(sanitizeActivityChanges(selected.changes) || {}, null, 2)}
                </Text>
              </V101Card>

              {selected.entityId && ['leads', 'tasks', 'vendors', 'items', 'proposals', 'employees'].includes(String(selected.moduleCode || '').toLowerCase()) ? (
                <PrimaryButton
                  icon="external-link"
                  label="Open related record"
                  onPress={() => openEntity(selected)}
                />
              ) : null}
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      <PickerSheet
        visible={picker === 'module'}
        title="Filter by module"
        selected={moduleCode}
        options={MODULE_OPTIONS}
        onSelect={v => {
          setModuleCode(v);
          setPage(1);
        }}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'office'}
        title="Filter by office"
        selected={officeId}
        options={[
          { value: '', label: 'All offices' },
          ...(lookups.data?.offices || []).map(o => ({ value: o.id, label: o.name })),
        ]}
        onSelect={v => {
          setOfficeId(v);
          setPage(1);
        }}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'actor'}
        title="Filter by person"
        selected={actorId}
        options={[
          { value: '', label: 'All people' },
          ...(lookups.data?.employees || []).map(e => ({ value: e.id, label: e.fullName })),
        ]}
        onSelect={v => {
          setActorId(v);
          setPage(1);
        }}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  chipRow: { gap: 8, paddingVertical: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  title: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, flex: 1 },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  metaTxt: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.textMuted },
  diffPreview: {
    fontFamily: FontFamily.mono,
    fontSize: 10.5,
    color: Colors.primaryDark,
    backgroundColor: Colors.cream,
    padding: 6,
    borderRadius: Radius.sm,
    marginTop: 6,
  },
  jsonBlock: { fontFamily: FontFamily.mono, fontSize: 11, color: Colors.text, lineHeight: 16 },
});
