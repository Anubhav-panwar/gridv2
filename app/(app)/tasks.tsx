import React, { useMemo, useState } from 'react';
import {
  Modal,
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, Radius, formatDM } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  FilterChip,
  FloatingFab,
  PrimaryButton,
  SearchBar,
} from '../../src/components/v101/V101UI';
import { PickerSheet, ReminderComposerSheet } from '../../src/components/v101/V101Sheets';
import {
  personByName,
  personForRole,
  useV101Store,
  V101_PEOPLE,
  V101_TODAY,
} from '../../src/v101/store';
import type { TaskPriority, TaskStatusCol, V101Task } from '../../src/v101/types';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMasterRecords } from '../../src/services/masters';
import { createTask as createServerTask, listEmployees, listTasks } from '../../src/services/tasks';

type TaskSortKey = 'due' | 'pri' | 'age' | 'title' | 'assignee';

const STATUS_COLS: Array<{ key: TaskStatusCol; label: string }> = [
  { key: 'todo', label: 'To-Do' },
  { key: 'week', label: 'This Week' },
  { key: 'prog', label: 'In Progress' },
  { key: 'done', label: 'Done' },
];

const SORT_OPTIONS: Array<{ key: TaskSortKey; label: string }> = [
  { key: 'due', label: 'Due' },
  { key: 'pri', label: 'Priority' },
  { key: 'age', label: 'Age' },
  { key: 'title', label: 'Task' },
  { key: 'assignee', label: 'Assignee' },
];

const DATE_OPTIONS = [
  { key: 'any', label: 'Any time' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Due today' },
  { key: 'week', label: 'Due this week' },
  { key: 'next7', label: 'Next 7 days' },
  { key: 'month', label: 'This month' },
] as const;

const AGE_OPTIONS = [
  { key: 'any', label: 'Any age' },
  { key: '0-7', label: '0–7 days' },
  { key: '8-15', label: '8–15 days' },
  { key: '16-30', label: '16–30 days' },
  { key: '30+', label: '30+ days' },
] as const;

const PRIS: TaskPriority[] = ['Urgent', 'High', 'Medium', 'Low'];
const PRI_RANK: Record<TaskPriority, number> = { Urgent: 0, High: 1, Medium: 2, Low: 3 };

function taskAgeDays(c: string): number {
  const [y1, m1, d1] = c.split('-').map(Number);
  const [y2, m2, d2] = V101_TODAY.split('-').map(Number);
  return Math.max(
    0,
    Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86400000),
  );
}

function priPillStyle(p: TaskPriority) {
  if (p === 'Urgent') return { bg: '#FBE7E9', fg: '#C4122F', dot: '#C4122F' };
  if (p === 'High') return { bg: '#FBF2D6', fg: '#8A6414', dot: '#C9961A' };
  if (p === 'Medium') return { bg: '#E8F3ED', fg: '#0F4A3A', dot: '#0F4A3A' };
  return { bg: '#EFF2F0', fg: '#66756D', dot: '#66756D' };
}

export default function TasksScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewTasksScreen /> : <ServerTasksScreen />;
}

function ServerTasksScreen() {
  const user = useAuthStore(s => s.user);
  const client = useQueryClient();
  const [col, setCol] = useState<TaskStatusCol>('todo');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priorityId, setPriorityId] = useState('');
  const [assigneeId, setAssigneeId] = useState(user?.employeeId ?? '');
  const [picker, setPicker] = useState<'priority' | 'assignee' | null>(null);
  const [validation, setValidation] = useState('');
  const tasks = useQuery({ queryKey: ['tasks', user?.id, col, query, page], queryFn: ({ signal }) => listTasks(col, query.trim(), page, signal) });
  const priorities = useQuery({ queryKey: ['master', user?.id, 'task-priorities'], queryFn: ({ signal }) => getMasterRecords('task-priorities', '', 1, signal) });
  const employees = useQuery({ queryKey: ['employees', user?.id], queryFn: ({ signal }) => listEmployees(signal), enabled: createOpen });
  const create = useMutation({ mutationFn: createServerTask, onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ['tasks', user?.id] }), client.invalidateQueries({ queryKey: ['today', user?.id] })]); setCreateOpen(false); setTitle(''); setDescription(''); setDueDate(''); setPriorityId(''); setValidation(''); } });
  function save() {
    if (title.trim().length < 4 || !priorityId || !assigneeId || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) { setValidation('Enter a title of at least four characters, a priority, an assignee and a due date in YYYY-MM-DD format.'); return; }
    setValidation(''); create.mutate({ title: title.trim(), description: description.trim() || undefined, priorityId, dueDate, assigneeIds: [assigneeId] });
  }
  const choices = picker === 'priority' ? (priorities.data?.data ?? []).filter(x => x.active !== false).map(x => ({ value: x.id, label: x.name || x.code || x.id })) : (employees.data?.data ?? []).map(x => ({ value: x.id, label: x.fullName }));
  return <View style={styles.root}><V101Header title="Tasks" showBell showAvatar />
    <View style={styles.controlsWrap}><SearchBar value={query} onChangeText={value => { setQuery(value); setPage(1); }} placeholder="Search tasks or customers" /><View style={styles.statusTrack}>{STATUS_COLS.map(item => <Pressable key={item.key} style={[styles.statusTab, col === item.key && styles.statusTabActive]} onPress={() => { setCol(item.key); setPage(1); }}><Text style={[styles.statusLabel, col === item.key && styles.statusLabelActive]}>{item.label}</Text></Pressable>)}</View></View>
    <ScrollView contentContainerStyle={styles.listContent} refreshControl={<RefreshControl refreshing={tasks.isRefetching} onRefresh={() => void tasks.refetch()} />}>
      {tasks.isPending ? <ActivityIndicator color={Colors.primary} /> : tasks.isError ? <Text style={styles.emptyTxt} onPress={() => void tasks.refetch()}>{tasks.error.message} · Tap to retry</Text> : tasks.data.data.length ? <>
        <Text style={styles.summaryTxt}>{tasks.data.meta.total} tasks</Text>
        {tasks.data.data.map(task => <Pressable key={task.id} style={styles.taskCard} onPress={() => router.push({ pathname: '/(app)/task-detail', params: { id: task.id } } as never)}><View style={styles.cardTopRow}><Text style={[styles.taskTitle, task.status === 'done' && styles.taskDone]}>{task.title}</Text></View><View style={styles.metaRow}><Text style={styles.priTxt}>{priorities.data?.data.find(p => p.id === task.priorityId)?.name || ''}</Text></View><View style={styles.footRow}><Text style={styles.dueTxt}>{task.dueDate}</Text></View></Pressable>)}
        <View style={styles.summaryRow}><Text style={styles.clearTxt} onPress={() => setPage(Math.max(1, page - 1))}>{page > 1 ? 'Previous' : ''}</Text><Text style={styles.summaryTxt}>Page {page}</Text><Text style={styles.clearTxt} onPress={() => { if (page * tasks.data.meta.pageSize < tasks.data.meta.total) setPage(page + 1); }}>{page * tasks.data.meta.pageSize < tasks.data.meta.total ? 'Next' : ''}</Text></View>
      </> : <View style={styles.emptyBox}><Text style={styles.emptyTxt}>No tasks here match the filters.</Text></View>}
    </ScrollView><FloatingFab onPress={() => { setCreateOpen(true); create.reset(); }} />
    <Modal visible={createOpen} transparent animationType="slide" onRequestClose={() => setCreateOpen(false)}><Pressable style={styles.backdrop} onPress={() => setCreateOpen(false)} /><View style={styles.sheet}><View style={styles.grabber} /><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>New task</Text><Pressable onPress={() => setCreateOpen(false)}><Feather name="x" size={20} color={Colors.textMuted} /></Pressable></View>
      <Text style={styles.flHdr}>Task title *</Text><TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="Task title" />
      <Text style={styles.flHdr}>Due date * · YYYY-MM-DD</Text><TextInput style={styles.input} value={dueDate} onChangeText={setDueDate} placeholder="YYYY-MM-DD" />
      <Text style={styles.flHdr}>Priority *</Text><Pressable style={styles.input} onPress={() => setPicker('priority')}><Text>{priorities.data?.data.find(x => x.id === priorityId)?.name || 'Choose priority'}</Text></Pressable>
      <Text style={styles.flHdr}>Assign to *</Text><Pressable style={styles.input} onPress={() => setPicker('assignee')}><Text>{employees.data?.data.find(x => x.id === assigneeId)?.fullName || 'Choose assignee'}</Text></Pressable>
      <Text style={styles.flHdr}>Notes</Text><TextInput style={styles.input} value={description} onChangeText={setDescription} multiline placeholder="Details or checklist" />
      {validation || create.isError || priorities.isError || employees.isError ? <Text style={styles.emptyTxt}>{validation || create.error?.message || priorities.error?.message || employees.error?.message}</Text> : null}
      <View style={{ marginTop: 14 }}><PrimaryButton label={create.isPending ? 'Saving…' : 'Create task'} disabled={create.isPending} onPress={save} /></View>
    </View></Modal>
    <PickerSheet visible={!!picker} title={picker === 'priority' ? 'Priority' : 'Assignee'} options={choices} selected={picker === 'priority' ? priorityId : assigneeId} onSelect={value => { if (picker === 'priority') setPriorityId(value); else setAssigneeId(value); setPicker(null); }} onClose={() => setPicker(null)} />
  </View>;
}

function PreviewTasksScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const me = personForRole(roleKey);

  const { tasks, createTask, addTaskReminder } = useV101Store();

  const [col, setCol] = useState<TaskStatusCol>('todo');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<TaskSortKey>('due');
  const [sortAsc, setSortAsc] = useState(true);
  const [dateFilter, setDateFilter] = useState<string>('any');
  const [ageFilter, setAgeFilter] = useState<string>('any');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [selectedPris, setSelectedPris] = useState<TaskPriority[]>([]);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newLead, setNewLead] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPri, setNewPri] = useState<TaskPriority>('High');
  const [newAssignee, setNewAssignee] = useState(me.n);

  // Quick Remind modal
  const [remindTask, setRemindTask] = useState<V101Task | null>(null);

  const liveBase = useMemo(
    () =>
      tasks.filter(
        t => !t.del && (isMgr || t.a === me.n || t.as?.includes(me.n)),
      ),
    [tasks, isMgr, me.n],
  );

  const filteredAllCols = useMemo(() => {
    const q = query.trim().toLowerCase();
    return liveBase.filter(t => {
      if (q && !`${t.t} ${t.lead} ${t.a}`.toLowerCase().includes(q)) return false;
      if (dateFilter === 'overdue' && !(t.col !== 'done' && t.due < V101_TODAY)) return false;
      if (dateFilter === 'today' && t.due !== V101_TODAY) return false;
      if (dateFilter === 'next7' && (t.due < V101_TODAY || t.due > '2026-12-10')) return false;
      if (dateFilter === 'week' && (t.due < '2026-11-30' || t.due > '2026-12-06')) return false;
      if (dateFilter === 'month' && t.due.slice(0, 7) !== V101_TODAY.slice(0, 7)) return false;

      const age = taskAgeDays(t.c);
      if (ageFilter === '0-7' && age > 7) return false;
      if (ageFilter === '8-15' && (age < 8 || age > 15)) return false;
      if (ageFilter === '16-30' && (age < 16 || age > 30)) return false;
      if (ageFilter === '30+' && age <= 30) return false;

      const assignees = t.as?.length ? t.as : [t.a];
      if (selectedMembers.length && !assignees.some(a => selectedMembers.includes(a))) return false;
      if (selectedPris.length && !selectedPris.includes(t.p)) return false;
      return true;
    });
  }, [liveBase, query, dateFilter, ageFilter, selectedMembers, selectedPris]);

  const listForCol = useMemo(() => {
    const dir = sortAsc ? 1 : -1;
    return filteredAllCols
      .filter(t => t.col === col)
      .sort((a, b) => {
        if (sortKey === 'pri') return (PRI_RANK[a.p] - PRI_RANK[b.p]) * dir;
        if (sortKey === 'age') return (taskAgeDays(b.c) - taskAgeDays(a.c)) * dir;
        if (sortKey === 'title') return a.t.localeCompare(b.t) * dir;
        if (sortKey === 'assignee') return a.a.localeCompare(b.a) * dir;
        return a.due.localeCompare(b.due) * dir;
      });
  }, [filteredAllCols, col, sortKey, sortAsc]);

  const activeFilterCount =
    (dateFilter !== 'any' ? 1 : 0) +
    (ageFilter !== 'any' ? 1 : 0) +
    (selectedMembers.length > 0 ? 1 : 0) +
    (selectedPris.length > 0 ? 1 : 0);

  function clearFilters() {
    setDateFilter('any');
    setAgeFilter('any');
    setSelectedMembers([]);
    setSelectedPris([]);
    setQuery('');
  }

  function handleCreateTask() {
    if (!newTitle.trim()) return;
    createTask(
      {
        t: newTitle.trim(),
        lead: newLead.trim(),
        d: newDesc.trim(),
        p: newPri,
        a: newAssignee,
        as: [newAssignee],
        col: 'todo',
      },
      me.n,
    );
    setNewTitle('');
    setNewLead('');
    setNewDesc('');
    setCreateOpen(false);
  }

  return (
    <View style={styles.root}>
      <V101Header title={isMgr ? 'Tasks' : 'My tasks'} showBell showAvatar />

      <View style={styles.controlsWrap}>
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search tasks or customers" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <FilterChip
            label="Filters"
            icon="sliders"
            badge={activeFilterCount}
            active={activeFilterCount > 0}
            onPress={() => setFilterSheetOpen(true)}
          />
          <FilterChip
            label={dateFilter === 'any' ? 'Date' : DATE_OPTIONS.find(d => d.key === dateFilter)?.label || 'Date'}
            active={dateFilter !== 'any'}
            icon="calendar"
            chevron
            onPress={() => setFilterSheetOpen(true)}
          />
          <FilterChip
            label={ageFilter === 'any' ? 'Age' : `${ageFilter} d`}
            active={ageFilter !== 'any'}
            chevron
            onPress={() => setFilterSheetOpen(true)}
          />
          <FilterChip
            label={selectedPris.length ? selectedPris.join(', ') : 'Priority'}
            active={selectedPris.length > 0}
            chevron
            onPress={() => setFilterSheetOpen(true)}
          />
          {isMgr ? (
            <FilterChip
              label={
                selectedMembers.length === 0
                  ? 'Member'
                  : selectedMembers.length === 1
                  ? selectedMembers[0].split(' ')[0]
                  : `${selectedMembers.length} members`
              }
              active={selectedMembers.length > 0}
              chevron
              onPress={() => setFilterSheetOpen(true)}
            />
          ) : null}
        </ScrollView>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryTxt}>
            Showing <Text style={{ color: Colors.text, fontFamily: FontFamily.bold }}>{filteredAllCols.length}</Text> of {liveBase.length} tasks
          </Text>
          {activeFilterCount > 0 || query.length > 0 ? (
            <Pressable onPress={clearFilters}>
              <Text style={styles.clearTxt}>Clear all</Text>
            </Pressable>
          ) : null}
        </View>

        {/* V101 Dark-Green Stacked Status Tabs with Count */}
        <View style={styles.statusTrack}>
          {STATUS_COLS.map(c => {
            const count = filteredAllCols.filter(t => t.col === c.key).length;
            const active = col === c.key;
            return (
              <Pressable
                key={c.key}
                style={[styles.statusTab, active && styles.statusTabActive]}
                onPress={() => setCol(c.key)}
              >
                <Text style={[styles.statusLabel, active && styles.statusLabelActive]} numberOfLines={1}>
                  {c.label}
                </Text>
                <Text style={[styles.statusCount, active && styles.statusCountActive]}>{count}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Sort Chips Row */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortRow}>
          <Text style={styles.sortPrefix}>Sort</Text>
          {SORT_OPTIONS.map(opt => {
            const active = sortKey === opt.key;
            return (
              <Pressable
                key={opt.key}
                style={[styles.sortPill, active && styles.sortPillActive]}
                onPress={() => {
                  if (sortKey === opt.key) setSortAsc(v => !v);
                  else {
                    setSortKey(opt.key);
                    setSortAsc(true);
                  }
                }}
              >
                <Text style={[styles.sortPillTxt, active && styles.sortPillTxtActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.listContent}>
        {listForCol.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTxt}>No tasks here match the filters.</Text>
          </View>
        ) : (
          listForCol.map(t => {
            const age = taskAgeDays(t.c);
            const over = t.col !== 'done' && t.due < V101_TODAY;
            const asg = personByName(t.a);
            const cmtCount = t.cm.filter(c => !c.sys && !c.del).length;
            const ps = priPillStyle(t.p);

            return (
              <Pressable
                key={t.id}
                style={({ pressed }) => [styles.taskCard, pressed && { borderColor: Colors.primary }]}
                onPress={() => router.push({ pathname: '/(app)/task-detail', params: { id: t.id } } as never)}
              >
                <View style={styles.cardTopRow}>
                  <Text style={[styles.taskTitle, t.col === 'done' && styles.taskDone]} numberOfLines={2}>
                    {t.t}
                  </Text>
                  {isMgr && t.col !== 'done' ? (
                    <Pressable
                      style={styles.quickRemindBtn}
                      onPress={() => setRemindTask(t)}
                      hitSlop={6}
                    >
                      <Feather name="bell" size={14} color={Colors.primary} />
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.metaRow}>
                  <View style={[styles.priBadge, { backgroundColor: ps.bg }]}>
                    <View style={[styles.priDot, { backgroundColor: ps.dot }]} />
                    <Text style={[styles.priTxt, { color: ps.fg }]}>{t.p}</Text>
                  </View>
                  {t.col !== 'done' ? (
                    <View style={[styles.ageBadge, age > 30 ? styles.ageBadgeOld : styles.ageBadgeNorm]}>
                      <Text style={[styles.ageTxt, age > 30 ? styles.ageTxtOld : styles.ageTxtNorm]}>
                        {age} d old
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.footRow}>
                  <View style={styles.dueWrap}>
                    <Feather name="calendar" size={12} color={over ? Colors.red : Colors.textMuted} />
                    <Text style={[styles.dueTxt, over && styles.dueOver]}>
                      {formatDM(t.due)}
                      {over ? ' · late' : ''}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {cmtCount > 0 ? (
                      <View style={styles.icoStat}>
                        <Feather name="message-square" size={12} color={Colors.textMuted} />
                        <Text style={styles.icoStatTxt}>{cmtCount}</Text>
                      </View>
                    ) : null}
                    {t.rm.length > 0 ? (
                      <View style={styles.icoStat}>
                        <Feather name="bell" size={12} color="#D48806" />
                        <Text style={[styles.icoStatTxt, { color: '#D48806' }]}>{t.rm.length}</Text>
                      </View>
                    ) : null}
                    <AvatarCircle name={t.a} color={asg.c} size={24} />
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <FloatingFab onPress={() => setCreateOpen(true)} />

      {/* Filter Bottom Sheet */}
      <Modal visible={filterSheetOpen} transparent animationType="slide" onRequestClose={() => setFilterSheetOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setFilterSheetOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Filter tasks</Text>
            <Pressable onPress={() => setFilterSheetOpen(false)}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 430 }}>
            <Text style={styles.flHdr}>Date</Text>
            <View style={styles.flWrap}>
              {DATE_OPTIONS.map(d => (
                <FilterChip
                  key={d.key}
                  label={d.label}
                  active={dateFilter === d.key}
                  onPress={() => setDateFilter(d.key)}
                />
              ))}
            </View>

            <Text style={styles.flHdr}>Age · days since created</Text>
            <View style={styles.flWrap}>
              {AGE_OPTIONS.map(a => (
                <FilterChip
                  key={a.key}
                  label={a.label}
                  active={ageFilter === a.key}
                  onPress={() => setAgeFilter(a.key)}
                />
              ))}
            </View>

            {isMgr ? (
              <>
                <Text style={styles.flHdr}>Member</Text>
                <View style={styles.flWrap}>
                  {V101_PEOPLE.slice(0, 10).map(p => {
                    const on = selectedMembers.includes(p.n);
                    return (
                      <FilterChip
                        key={p.n}
                        label={p.n.split(' ')[0]}
                        active={on}
                        onPress={() =>
                          setSelectedMembers(cur => (on ? cur.filter(x => x !== p.n) : [...cur, p.n]))
                        }
                      />
                    );
                  })}
                </View>
              </>
            ) : null}

            <Text style={styles.flHdr}>Priority</Text>
            <View style={styles.flWrap}>
              {PRIS.map(p => {
                const on = selectedPris.includes(p);
                return (
                  <FilterChip
                    key={p}
                    label={p}
                    active={on}
                    onPress={() => setSelectedPris(cur => (on ? cur.filter(x => x !== p) : [...cur, p]))}
                  />
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.sheetFoot}>
            <PrimaryButton label="Clear" variant="outline" onPress={clearFilters} style={{ flex: 1 }} />
            <PrimaryButton
              label={`Show ${filteredAllCols.length} tasks`}
              onPress={() => setFilterSheetOpen(false)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      {/* New Task Modal */}
      <Modal visible={createOpen} transparent animationType="slide" onRequestClose={() => setCreateOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setCreateOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>New task</Text>
            <Pressable onPress={() => setCreateOpen(false)}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>
          <Text style={styles.flHdr}>Task title *</Text>
          <TextInput
            style={styles.input}
            value={newTitle}
            onChangeText={setNewTitle}
            placeholder="e.g. Share updated quotation with K2 Infragen"
          />
          <Text style={styles.flHdr}>Customer / lead</Text>
          <TextInput
            style={styles.input}
            value={newLead}
            onChangeText={setNewLead}
            placeholder="Optional company name"
          />
          <Text style={styles.flHdr}>Priority</Text>
          <View style={styles.flWrap}>
            {PRIS.map(p => (
              <FilterChip key={p} label={p} active={newPri === p} onPress={() => setNewPri(p)} />
            ))}
          </View>
          {isMgr ? (
            <>
              <Text style={styles.flHdr}>Assign to</Text>
              <View style={styles.flWrap}>
                {V101_PEOPLE.slice(2, 9).map(p => (
                  <FilterChip
                    key={p.n}
                    label={p.n.split(' ')[0]}
                    active={newAssignee === p.n}
                    onPress={() => setNewAssignee(p.n)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <Text style={styles.flHdr}>Notes</Text>
          <TextInput
            style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
            multiline
            value={newDesc}
            onChangeText={setNewDesc}
            placeholder="Details or checklist"
          />
          <View style={{ marginTop: 14 }}>
            <PrimaryButton label="Create task" disabled={!newTitle.trim()} onPress={handleCreateTask} />
          </View>
        </View>
      </Modal>

      <ReminderComposerSheet
        visible={!!remindTask}
        subjectLabel={remindTask?.t || ''}
        defaultTo={remindTask ? [remindTask.a] : []}
        defaultMsg={remindTask ? `Please close "${remindTask.t}" — due ${formatDM(remindTask.due)}.` : ''}
        onClose={() => setRemindTask(null)}
        onSend={rem => {
          if (remindTask) {
            addTaskReminder(remindTask.id, { ...rem, by: me.n });
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  controlsWrap: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  chipsRow: { gap: 6, paddingVertical: 8 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  summaryTxt: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  clearTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.primary },
  statusTrack: {
    flexDirection: 'row',
    backgroundColor: '#F5F6F4',
    borderRadius: Radius.md,
    padding: 3,
    gap: 3,
    marginBottom: 8,
  },
  statusTab: {
    flex: 1,
    borderRadius: Radius.sm + 1,
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTabActive: {
    backgroundColor: Colors.primary,
  },
  statusLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    color: Colors.text,
  },
  statusLabelActive: {
    color: '#FFFFFF',
  },
  statusCount: {
    fontFamily: FontFamily.bold,
    fontSize: 11.5,
    color: Colors.textMuted,
    marginTop: 1,
  },
  statusCountActive: {
    color: '#FFFFFF',
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  sortPrefix: {
    fontFamily: FontFamily.semibold,
    fontSize: 11.5,
    color: Colors.textMuted,
    marginRight: 2,
  },
  sortPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: Colors.primary,
    opacity: 0.85,
  },
  sortPillActive: {
    backgroundColor: '#0A3328',
    opacity: 1,
  },
  sortPillTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  sortPillTxtActive: {
    fontFamily: FontFamily.bold,
  },
  listContent: { padding: 14, paddingTop: 4, paddingBottom: 92 },
  taskCard: {
    backgroundColor: '#F5F6F4',
    borderRadius: Radius.lg,
    padding: 13,
    marginBottom: 10,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  taskTitle: { flex: 1, fontFamily: FontFamily.semibold, fontSize: 14, color: Colors.text, lineHeight: 19 },
  taskDone: { textDecorationLine: 'line-through', color: Colors.textMuted },
  quickRemindBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8 },
  priBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  priDot: { width: 6, height: 6, borderRadius: 3 },
  priTxt: { fontFamily: FontFamily.bold, fontSize: 11 },
  ageBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  ageBadgeOld: { backgroundColor: '#F9E3E0' },
  ageBadgeNorm: { backgroundColor: '#E8EAE7' },
  ageTxt: { fontFamily: FontFamily.semibold, fontSize: 11 },
  ageTxtOld: { color: '#9F3A38' },
  ageTxtNorm: { color: '#66756D' },
  footRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  dueWrap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dueTxt: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.textMuted },
  dueOver: { color: Colors.red, fontFamily: FontFamily.bold },
  icoStat: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  icoStatTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.textMuted },
  emptyBox: { padding: 40, alignItems: 'center' },
  emptyTxt: { fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.textMuted },

  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text },
  flHdr: { fontFamily: FontFamily.bold, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, color: Colors.textMuted, marginTop: 12, marginBottom: 6 },
  flWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sheetFoot: { flexDirection: 'row', gap: 10, marginTop: 14 },
  input: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, paddingHorizontal: 11, paddingVertical: 9, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
});
