import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam, hasModuleAccess } from '../../src/auth/roles';
import { isValidIsoDate } from '../../src/utils/validation';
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
import type { TaskPriority, TaskStatusCol } from '../../src/v101/types';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { addDaysIso } from '../../src/services/leads';
import { createReminder, listComments, listReminders } from '../../src/services/collaboration';
import { notifyTaskAssigned } from '../../src/services/notificationEvents';
import {
  createTask as createServerTask,
  getTaskReferenceLookups,
  listAllTasks,
  normalizePriorityName,
  normalizeTaskStatusCol,
  taskAgeDaysFrom,
} from '../../src/services/tasks';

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
  { key: 'custom', label: 'Custom range' },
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

function priPillStyle(p: TaskPriority) {
  if (p === 'Urgent') return { bg: '#FBE7E9', fg: '#C4122F', dot: '#C4122F' };
  if (p === 'High') return { bg: '#FBF2D6', fg: '#8A6414', dot: '#C9961A' };
  if (p === 'Medium') return { bg: '#E8F3ED', fg: '#0F4A3A', dot: '#0F4A3A' };
  return { bg: '#EFF2F0', fg: '#66756D', dot: '#66756D' };
}

type BoardTask = {
  id: string;
  code: string;
  title: string;
  leadName: string;
  leadId?: string | null;
  priority: TaskPriority;
  col: TaskStatusCol;
  dueDate: string;
  ageDays: number;
  assigneeName: string;
  assigneeNames: string[];
  assigneeIds: string[];
  avatarColor?: string;
  commentCount: number;
  reminderCount: number;
  isGivenByMe?: boolean;
};

export default function TasksScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewTasksScreen /> : <ServerTasksScreen />;
}

function ServerTasksScreen() {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const canCreate = hasModuleAccess(permissions, roleKey, 'tasks', 'write');
  const canComments = hasModuleAccess(permissions, roleKey, 'comments');
  const canReminders = hasModuleAccess(permissions, roleKey, 'reminders');
  const client = useQueryClient();

  const tasksQuery = useQuery({
    queryKey: ['tasks-board', user?.id],
    queryFn: ({ signal }) => listAllTasks({}, signal),
    enabled: !!user?.id,
  });

  const lookupsQuery = useQuery({
    queryKey: ['task-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getTaskReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });

  const commentsCountQuery = useQuery({
    queryKey: ['task-comments-counts', user?.id],
    queryFn: ({ signal }) => listComments('tasks', '', 1, signal),
    enabled: !!user?.id && canComments,
  });

  const remindersCountQuery = useQuery({
    queryKey: ['task-reminders-counts', user?.id],
    queryFn: ({ signal }) => listReminders('tasks', '', 1, signal),
    enabled: !!user?.id && canReminders,
  });

  const lookups = lookupsQuery.data;
  const todayIso = lookups?.todayDate || new Date().toISOString().slice(0, 10);

  const maps = useMemo(() => {
    const priMap = new Map<string, TaskPriority>();
    for (const p of lookups?.priorities || []) {
      priMap.set(p.id, normalizePriorityName(p.name || p.code));
    }
    const empMap = new Map<string, string>();
    for (const e of lookups?.employees || []) empMap.set(e.id, e.fullName);
    if (user?.id && user?.displayName && !empMap.has(user.id)) empMap.set(user.id, user.displayName);
    if (user?.employeeId && user?.displayName && !empMap.has(user.employeeId)) empMap.set(user.employeeId, user.displayName);

    const leadMap = new Map<string, string>();
    for (const l of lookups?.leads || []) leadMap.set(l.id, l.companyName);

    const cmtCountById = new Map<string, number>();
    for (const c of commentsCountQuery.data?.data || []) {
      if (c.entityType === 'tasks' && c.entityId) {
        cmtCountById.set(c.entityId, (cmtCountById.get(c.entityId) || 0) + 1);
      }
    }

    const remCountById = new Map<string, number>();
    for (const r of remindersCountQuery.data?.data || []) {
      if (r.entityType === 'tasks' && r.entityId) {
        remCountById.set(r.entityId, (remCountById.get(r.entityId) || 0) + 1);
      }
    }
    return { priMap, empMap, leadMap, cmtCountById, remCountById };
  }, [lookups, user, commentsCountQuery.data, remindersCountQuery.data]);

  const boardTasks = useMemo<BoardTask[]>(() => {
    const actorIds = new Set([user?.id, user?.employeeId].filter(Boolean) as string[]);
    return (tasksQuery.data?.data || []).map(t => {
      const names = (t.assigneeIds || []).map(id => maps.empMap.get(id)).filter((x): x is string => !!x);
      const primaryName =
        names[0] ||
        (t.ownerId ? maps.empMap.get(t.ownerId) : undefined) ||
        'Unassigned';
      const pri = (t.priorityId ? maps.priMap.get(t.priorityId) : undefined) || normalizePriorityName(t.priorityBand);
      const givenByMe = Boolean(
        (t.createdBy && actorIds.has(t.createdBy)) ||
        (t.ownerId && actorIds.has(t.ownerId) && !t.assigneeIds.some(id => actorIds.has(id))),
      );
      return {
        id: t.id,
        code: t.code || t.id,
        title: t.title,
        leadName: t.leadId ? maps.leadMap.get(t.leadId) || '' : '',
        leadId: t.leadId,
        priority: pri,
        col: normalizeTaskStatusCol(t.status),
        dueDate: t.dueDate || '',
        createdDate: t.createdAt?.slice(0, 10) || '',
        updatedDate: t.updatedAt?.slice(0, 10) || '',
        ageDays: taskAgeDaysFrom(t.createdAt, todayIso),
        assigneeName: primaryName,
        assigneeNames: names.length ? names : [primaryName],
        assigneeIds: t.assigneeIds || [],
        commentCount: maps.cmtCountById.get(t.id) || 0,
        reminderCount: maps.remCountById.get(t.id) || 0,
        isGivenByMe: givenByMe,
      };
    });
  }, [tasksQuery.data, maps, todayIso, user?.id, user?.employeeId]);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDue, setNewDue] = useState(todayIso);
  const [newPriorityId, setNewPriorityId] = useState('');
  const [newAssigneeId, setNewAssigneeId] = useState(user?.employeeId || '');
  const [newLeadId, setNewLeadId] = useState('');
  const [leadPickerOpen, setLeadPickerOpen] = useState(false);
  const [savingTask, setSavingTask] = useState(false);

  const [remindTask, setRemindTask] = useState<BoardTask | null>(null);

  React.useEffect(() => {
    if (!newDue) setNewDue(todayIso);
    if (!newPriorityId && lookups?.priorities?.length) {
      const med = lookups.priorities.find(p => /med/i.test(p.name || p.code || '')) || lookups.priorities[0];
      if (med) setNewPriorityId(med.id);
    }
    if (!newAssigneeId && (user?.employeeId || lookups?.employees?.[0]?.id)) {
      setNewAssigneeId(user?.employeeId || lookups?.employees?.[0]?.id || '');
    }
  }, [todayIso, lookups, newDue, newPriorityId, newAssigneeId, user?.employeeId]);

  const onRefresh = () => {
    void tasksQuery.refetch();
    void lookupsQuery.refetch();
    if (canComments) void commentsCountQuery.refetch();
    if (canReminders) void remindersCountQuery.refetch();
  };

  async function handleSaveNewTask() {
    if (newTitle.trim().length < 4) {
      Alert.alert('Title too short', 'Task title needs at least 4 characters.');
      return;
    }
    const cleanDue = newDue.trim();
    if (!isValidIsoDate(cleanDue)) {
      Alert.alert('Invalid due date', 'Enter a valid due date as YYYY-MM-DD.');
      return;
    }
    if (cleanDue < todayIso) {
      Alert.alert('Invalid due date', 'Due date for a new task cannot be in the past.');
      return;
    }
    const assignee = isMgr ? newAssigneeId || user?.employeeId : user?.employeeId || newAssigneeId;
    if (!assignee || !newPriorityId) {
      Alert.alert('Missing fields', 'Please choose a priority and an assignee.');
      return;
    }

    setSavingTask(true);
    try {
      const createdRes = await createServerTask({
        title: newTitle.trim(),
        description: newDesc.trim() || undefined,
        priorityId: newPriorityId,
        dueDate: cleanDue,
        assigneeIds: [assignee],
        leadId: newLeadId || undefined,
      });
      if (createdRes?.data?.id) {
        void notifyTaskAssigned({
          taskId: createdRes.data.id,
          taskTitle: createdRes.data.title || newTitle.trim(),
          dueDate: createdRes.data.dueDate || cleanDue,
          assigneeIds: createdRes.data.assigneeIds || [assignee],
          actorName: user?.displayName || 'Teammate',
          actorUserId: user?.id,
          actorEmployeeId: user?.employeeId,
        });
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: ['tasks-board'] }),
        client.invalidateQueries({ queryKey: ['tasks'] }),
        client.invalidateQueries({ queryKey: ['today'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      setNewTitle('');
      setNewDesc('');
      setNewLeadId('');
      setCreateOpen(false);
    } catch (err) {
      Alert.alert('Unable to create task', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSavingTask(false);
    }
  }

  const memberOptions = useMemo(() => {
    const names = Array.from(new Set(lookups?.employees.map(e => e.fullName).filter(Boolean) || []));
    return names.length ? names : boardTasks.map(t => t.assigneeName).filter((x, i, a) => x && a.indexOf(x) === i);
  }, [lookups?.employees, boardTasks]);

  const errorMsg = tasksQuery.isError
    ? tasksQuery.error instanceof Error
      ? tasksQuery.error.message
      : 'Unable to load tasks.'
    : null;

  return (
    <>
      <TasksBoardView
        headerTitle={isMgr ? 'Tasks' : 'My tasks'}
        isMgr={isMgr}
        canCreate={canCreate}
        canRemind={isMgr && canReminders}
        todayIso={todayIso}
        tasks={boardTasks}
        memberOptions={memberOptions}
        isLoading={tasksQuery.isPending && !tasksQuery.data}
        errorMsg={errorMsg}
        refreshing={tasksQuery.isRefetching}
        onRefresh={onRefresh}
        onOpenCreate={() => setCreateOpen(true)}
        onOpenRemind={t => setRemindTask(t)}
      />

      {/* Server New Task Full-Screen Modal */}
      <Modal
        visible={createOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          if (leadPickerOpen) {
            setLeadPickerOpen(false);
          } else {
            setCreateOpen(false);
          }
        }}
      >
        <View style={styles.fullModalRoot}>
          <V101Header
            title={leadPickerOpen ? 'Link customer / lead' : 'New task'}
            showBack
            onBack={() => (leadPickerOpen ? setLeadPickerOpen(false) : setCreateOpen(false))}
            showBell={false}
          />
          {leadPickerOpen ? (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.fullFormContent}
              keyboardShouldPersistTaps="always"
            >
              {[{ id: '', companyName: 'None (general task)', code: '' }, ...(lookups?.leads || [])].map(l => {
                const selected = newLeadId === l.id;
                return (
                  <Pressable
                    key={l.id || '__none__'}
                    style={[styles.leadPickRow, selected && styles.leadPickRowOn]}
                    onPress={() => { setNewLeadId(l.id); setLeadPickerOpen(false); }}
                  >
                    <Text style={[styles.leadPickTxt, selected && styles.leadPickTxtOn]}>
                      {l.companyName}{l.code ? ` (${l.code})` : ''}
                    </Text>
                    {selected && <Feather name="check" size={16} color={Colors.primary} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <>
              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={styles.fullFormContent}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                automaticallyAdjustKeyboardInsets
              >
                <Text style={styles.breadcrumbTxt}>
                  Tasks  ›  <Text style={{ color: Colors.text, fontFamily: FontFamily.semibold }}>New task</Text>
                </Text>

                <Text style={styles.v101Lbl}>WHAT NEEDS DOING *</Text>
                <TextInput
                  style={styles.input}
                  value={newTitle}
                  onChangeText={setNewTitle}
                  placeholder="e.g. Share updated quotation with K2 Infragen"
                  placeholderTextColor={Colors.textLight}
                  returnKeyType="next"
                  autoFocus
                />

                {isMgr && lookups?.employees?.length ? (
                  <>
                    <Text style={styles.v101Lbl}>ASSIGN TO *</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ marginBottom: 4 }}>
                      <View style={[styles.flWrap, { flexWrap: 'nowrap' }]}>
                        {lookups.employees.slice(0, 10).map(e => (
                          <FilterChip
                            key={e.id}
                            label={e.fullName.split(' ')[0]}
                            active={newAssigneeId === e.id}
                            onPress={() => setNewAssigneeId(e.id)}
                          />
                        ))}
                      </View>
                    </ScrollView>
                  </>
                ) : null}

                <Text style={styles.v101Lbl}>PRIORITY *</Text>
                <View style={styles.flWrap}>
                  {(lookups?.priorities || []).map(p => (
                    <FilterChip
                      key={p.id}
                      label={p.name || p.code || p.id}
                      active={newPriorityId === p.id}
                      onPress={() => setNewPriorityId(p.id)}
                    />
                  ))}
                </View>

                <Text style={styles.v101Lbl}>DUE DATE *</Text>
                <View style={styles.flWrap}>
                  {[
                    { label: 'Today', iso: todayIso },
                    { label: 'Tomorrow', iso: addDaysIso(todayIso, 1) },
                    { label: '+3 days', iso: addDaysIso(todayIso, 3) },
                    { label: '+7 days', iso: addDaysIso(todayIso, 7) },
                  ].map(d => (
                    <FilterChip key={d.label} label={d.label} active={newDue === d.iso} onPress={() => setNewDue(d.iso)} />
                  ))}
                </View>
                <TextInput
                  style={[styles.input, { marginTop: 8 }]}
                  value={newDue}
                  onChangeText={setNewDue}
                  placeholder={todayIso}
                  placeholderTextColor={Colors.textLight}
                  keyboardType="numeric"
                />

                <Text style={styles.v101Lbl}>CUSTOMER / LEAD</Text>
                <Pressable style={styles.inputPressable} onPress={() => setLeadPickerOpen(true)}>
                  <Text style={{ fontFamily: FontFamily.regular, fontSize: 14, color: newLeadId ? Colors.text : Colors.textLight }}>
                    {lookups?.leads.find(l => l.id === newLeadId)?.companyName || 'Optional — link to a lead'}
                  </Text>
                  <Feather name="chevron-right" size={16} color={Colors.textLight} />
                </Pressable>

                <Text style={styles.v101Lbl}>DETAILS</Text>
                <TextInput
                  style={[styles.input, styles.inputMulti]}
                  multiline
                  value={newDesc}
                  onChangeText={setNewDesc}
                  placeholder="Details or checklist"
                  placeholderTextColor={Colors.textLight}
                  textAlignVertical="top"
                />
              </ScrollView>

              <View style={styles.stickyFoot}>
                <PrimaryButton
                  label="Cancel"
                  variant="outline"
                  onPress={() => setCreateOpen(false)}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label={savingTask ? 'Creating…' : 'Create task'}
                  disabled={savingTask || newTitle.trim().length < 4}
                  onPress={() => void handleSaveNewTask()}
                  style={{ flex: 2 }}
                />
              </View>
            </>
          )}
        </View>
      </Modal>

      <ReminderComposerSheet
        visible={!!remindTask}
        subjectLabel={remindTask?.title || ''}
        people={(lookups?.employees || []).slice(0, 8).map(e => e.fullName)}
        defaultTo={remindTask ? remindTask.assigneeNames : []}
        defaultMsg={remindTask ? `Please close "${remindTask.title}" — due ${formatDM(remindTask.dueDate)}.` : ''}
        onClose={() => setRemindTask(null)}
        onSend={rem => {
          if (!remindTask) return;
          void (async () => {
            try {
              const recipientIds = rem.to
                .map(name => lookups?.employees.find(e => e.fullName === name)?.id)
                .filter((x): x is string => !!x);
              if (!recipientIds.length && remindTask.assigneeIds.length) {
                recipientIds.push(...remindTask.assigneeIds);
              }
              if (!recipientIds.length && user?.employeeId) {
                recipientIds.push(user.employeeId);
              }
              const scheduleType = rem.when === 'sched' ? 'once' : rem.when === 'daily' ? 'daily' : 'now';
              await createReminder({
                entityType: 'tasks',
                entityId: remindTask.id,
                recipientIds,
                channels: rem.ch,
                message: rem.msg,
                scheduleType,
                scheduledAt: scheduleType === 'once' ? `${addDaysIso(todayIso, 1)}T10:00:00+05:30` : undefined,
                repeatTime: scheduleType === 'daily' ? '10:00' : undefined,
                repeatUntil: scheduleType === 'daily' ? addDaysIso(todayIso, 30) : undefined,
              });
              await client.invalidateQueries({ queryKey: ['task-reminders-counts'] });
              Alert.alert('Reminder sent', `Reminder queued via ${rem.ch.join(', ')}.`);
            } catch (err) {
              Alert.alert('Unable to send reminder', err instanceof Error ? err.message : 'Please try again.');
            }
          })();
        }}
      />
    </>
  );
}

function PreviewTasksScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const me = personForRole(roleKey);

  const { tasks, createTask, addTaskReminder } = useV101Store();

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newLead, setNewLead] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPri, setNewPri] = useState<TaskPriority>('High');
  const [newAssignee, setNewAssignee] = useState(me.n);
  const [remindTask, setRemindTask] = useState<BoardTask | null>(null);

  const boardTasks = useMemo<BoardTask[]>(() => {
    return tasks
      .filter(t => !t.del && (isMgr || t.a === me.n || t.as?.includes(me.n)))
      .map(t => ({
        id: t.id,
        code: t.id,
        title: t.t,
        leadName: t.lead || '',
        priority: t.p,
        col: t.col,
        dueDate: t.due,
        ageDays: taskAgeDaysFrom(t.c, V101_TODAY),
        assigneeName: t.a,
        assigneeNames: t.as?.length ? t.as : [t.a],
        assigneeIds: t.as?.length ? t.as : [t.a],
        avatarColor: personByName(t.a).c,
        commentCount: t.cm.filter(c => !c.sys && !c.del).length,
        reminderCount: t.rm.length,
      }));
  }, [tasks, isMgr, me.n]);

  function handleCreateTask() {
    if (newTitle.trim().length < 4) {
      Alert.alert('Required', 'Task title needs at least 4 characters.');
      return;
    }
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
    <>
      <TasksBoardView
        headerTitle={isMgr ? 'Tasks' : 'My tasks'}
        isMgr={isMgr}
        canCreate
        canRemind={isMgr}
        todayIso={V101_TODAY}
        tasks={boardTasks}
        memberOptions={V101_PEOPLE.slice(0, 10).map(p => p.n)}
        isLoading={false}
        errorMsg={null}
        refreshing={false}
        onOpenCreate={() => setCreateOpen(true)}
        onOpenRemind={t => setRemindTask(t)}
      />

      <Modal visible={createOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setCreateOpen(false)}>
        <View style={styles.fullModalRoot}>
          <V101Header title="New task" showBack onBack={() => setCreateOpen(false)} showBell={false} />
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.fullFormContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
          >
            <Text style={styles.breadcrumbTxt}>
              Tasks  ›  <Text style={{ color: Colors.text, fontFamily: FontFamily.semibold }}>New task</Text>
            </Text>
            <Text style={styles.v101Lbl}>WHAT NEEDS DOING *</Text>
            <TextInput
              style={styles.input}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="e.g. Share updated quotation with K2 Infragen"
              placeholderTextColor={Colors.textLight}
              returnKeyType="next"
              autoFocus
            />
            {isMgr ? (
              <>
                <Text style={styles.v101Lbl}>ASSIGN TO</Text>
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
            <Text style={styles.v101Lbl}>PRIORITY</Text>
            <View style={styles.flWrap}>
              {PRIS.map(p => (
                <FilterChip key={p} label={p} active={newPri === p} onPress={() => setNewPri(p)} />
              ))}
            </View>
            <Text style={styles.v101Lbl}>CUSTOMER / LEAD</Text>
            <TextInput
              style={styles.input}
              value={newLead}
              onChangeText={setNewLead}
              placeholder="Optional company name"
              placeholderTextColor={Colors.textLight}
            />
            <Text style={styles.v101Lbl}>DETAILS</Text>
            <TextInput
              style={[styles.input, styles.inputMulti]}
              multiline
              value={newDesc}
              onChangeText={setNewDesc}
              placeholder="Details or checklist"
              placeholderTextColor={Colors.textLight}
              textAlignVertical="top"
            />
          </ScrollView>
          <View style={styles.stickyFoot}>
            <PrimaryButton label="Cancel" variant="outline" onPress={() => setCreateOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label="Create task" disabled={!newTitle.trim()} onPress={handleCreateTask} style={{ flex: 2 }} />
          </View>
        </View>
      </Modal>

      <ReminderComposerSheet
        visible={!!remindTask}
        subjectLabel={remindTask?.title || ''}
        defaultTo={remindTask ? [remindTask.assigneeName] : []}
        defaultMsg={remindTask ? `Please close "${remindTask.title}" — due ${formatDM(remindTask.dueDate)}.` : ''}
        onClose={() => setRemindTask(null)}
        onSend={rem => {
          if (remindTask) {
            addTaskReminder(remindTask.id, { ...rem, by: me.n });
          }
        }}
      />
    </>
  );
}

function TasksBoardView({
  headerTitle,
  isMgr,
  canCreate,
  canRemind,
  todayIso,
  tasks,
  memberOptions,
  isLoading,
  errorMsg,
  refreshing,
  onRefresh,
  onOpenCreate,
  onOpenRemind,
}: {
  headerTitle: string;
  isMgr: boolean;
  canCreate: boolean;
  canRemind: boolean;
  todayIso: string;
  tasks: BoardTask[];
  memberOptions: string[];
  isLoading: boolean;
  errorMsg: string | null;
  refreshing: boolean;
  onRefresh?: () => void;
  onOpenCreate: () => void;
  onOpenRemind: (t: BoardTask) => void;
}) {
  const [col, setCol] = useState<TaskStatusCol>('todo');
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [givenByMeOnly, setGivenByMeOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<TaskSortKey>('due');
  const [sortAsc, setSortAsc] = useState(true);
  const [dateMode, setDateMode] = useState<'due' | 'created' | 'modified'>('due');
  const [dateFilter, setDateFilter] = useState<string>('any');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [ageFilter, setAgeFilter] = useState<string>('any');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedPris, setSelectedPris] = useState<TaskPriority[]>([]);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const openCountsByMember = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tasks) {
      if (t.col === 'done') continue;
      for (const m of t.assigneeNames) {
        counts.set(m, (counts.get(m) || 0) + 1);
      }
    }
    return counts;
  }, [tasks]);

  const next7Iso = useMemo(() => addDaysIso(todayIso, 7), [todayIso]);
  const weekBounds = useMemo(() => {
    const [y, m, d] = todayIso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const monOffset = dt.getUTCDay() === 0 ? -6 : 1 - dt.getUTCDay();
    const mon = addDaysIso(todayIso, monOffset);
    const sun = addDaysIso(mon, 6);
    return { mon, sun };
  }, [todayIso]);

  const filteredAllCols = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter(t => {
      if (givenByMeOnly && !t.isGivenByMe) return false;
      if (q && !`${t.title} ${t.leadName} ${t.assigneeName} ${t.code}`.toLowerCase().includes(q)) return false;
      const targetDate =
        dateMode === 'created'
          ? ((t as BoardTask & { createdDate?: string }).createdDate || '')
          : dateMode === 'modified'
            ? ((t as BoardTask & { updatedDate?: string }).updatedDate || '')
            : t.dueDate;
      if (dateFilter === 'overdue' && !(t.col !== 'done' && !!t.dueDate && t.dueDate < todayIso)) return false;
      if (dateFilter === 'today' && targetDate !== todayIso) return false;
      if (dateFilter === 'next7' && (!targetDate || targetDate < todayIso || targetDate > next7Iso)) return false;
      if (dateFilter === 'week' && (!targetDate || targetDate < weekBounds.mon || targetDate > weekBounds.sun)) return false;
      if (dateFilter === 'month' && targetDate.slice(0, 7) !== todayIso.slice(0, 7)) return false;
      if (dateFilter === 'custom') {
        if (customFrom.trim() && (!targetDate || targetDate < customFrom.trim())) return false;
        if (customTo.trim() && (!targetDate || targetDate > customTo.trim())) return false;
      }

      const age = t.ageDays;
      if (ageFilter === '0-7' && age > 7) return false;
      if (ageFilter === '8-15' && (age < 8 || age > 15)) return false;
      if (ageFilter === '16-30' && (age < 16 || age > 30)) return false;
      if (ageFilter === '30+' && age <= 30) return false;

      if (selectedMembers.length && !t.assigneeNames.some(a => selectedMembers.includes(a))) return false;
      if (selectedPris.length && !selectedPris.includes(t.priority)) return false;
      return true;
    });
  }, [tasks, query, givenByMeOnly, dateMode, dateFilter, customFrom, customTo, ageFilter, selectedMembers, selectedPris, todayIso, next7Iso, weekBounds]);

  const listForCol = useMemo(() => {
    const dir = sortAsc ? 1 : -1;
    const base = viewMode === 'list' ? filteredAllCols : filteredAllCols.filter(t => t.col === col);
    return [...base].sort((a, b) => {
      if (sortKey === 'pri') return (PRI_RANK[a.priority] - PRI_RANK[b.priority]) * dir;
      if (sortKey === 'age') return (b.ageDays - a.ageDays) * dir;
      if (sortKey === 'title') return a.title.localeCompare(b.title) * dir;
      if (sortKey === 'assignee') return a.assigneeName.localeCompare(b.assigneeName) * dir;
      return a.dueDate.localeCompare(b.dueDate) * dir;
    });
  }, [filteredAllCols, col, viewMode, sortKey, sortAsc]);

  const activeFilterCount =
    (dateFilter !== 'any' ? 1 : 0) +
    (ageFilter !== 'any' ? 1 : 0) +
    (selectedMembers.length > 0 ? 1 : 0) +
    (selectedPris.length > 0 ? 1 : 0) +
    (givenByMeOnly ? 1 : 0);

  function clearFilters() {
    setDateMode('due');
    setDateFilter('any');
    setCustomFrom('');
    setCustomTo('');
    setAgeFilter('any');
    setSelectedMembers([]);
    setMemberSearch('');
    setSelectedPris([]);
    setGivenByMeOnly(false);
    setQuery('');
  }

  return (
    <View style={styles.root}>
      <V101Header title={headerTitle} showBell showAvatar />

      <View style={styles.controlsWrap}>
        <Text style={styles.explainerTxt}>
          All tasks &amp; auto-created lead follow-ups · filter by date, age, owner, or priority.
        </Text>
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search tasks, customer, assignee, ID…" />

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
          <FilterChip
            label="Given by me"
            active={givenByMeOnly}
            onPress={() => setGivenByMeOnly(v => !v)}
          />
          <FilterChip
            label={viewMode === 'board' ? 'Board' : 'All list'}
            icon={viewMode === 'board' ? 'columns' : 'list'}
            active={viewMode === 'list'}
            onPress={() => setViewMode(m => (m === 'board' ? 'list' : 'board'))}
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
            Showing <Text style={{ color: Colors.text, fontFamily: FontFamily.bold }}>{listForCol.length}</Text> of {filteredAllCols.length} tasks
          </Text>
          {activeFilterCount > 0 || query.length > 0 ? (
            <Pressable onPress={clearFilters}>
              <Text style={styles.clearTxt}>Clear all</Text>
            </Pressable>
          ) : null}
        </View>

        {viewMode === 'board' ? (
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
        ) : null}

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

      <ScrollView
        contentContainerStyle={styles.listContent}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} /> : undefined
        }
      >
        {isLoading ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={[styles.emptyTxt, { marginTop: 10 }]}>Loading tasks…</Text>
          </View>
        ) : errorMsg ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.taskTitle, { textAlign: 'center', flex: 0 }]}>Unable to load tasks</Text>
            <Text style={[styles.emptyTxt, { marginTop: 4, textAlign: 'center' }]}>{errorMsg}</Text>
            {onRefresh ? (
              <View style={{ marginTop: 12, width: '100%' }}>
                <PrimaryButton label="Try again" small onPress={onRefresh} />
              </View>
            ) : null}
          </View>
        ) : listForCol.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTxt}>No tasks here match the filters.</Text>
          </View>
        ) : (
          listForCol.map(t => {
            const over = t.col !== 'done' && !!t.dueDate && t.dueDate < todayIso;
            const ps = priPillStyle(t.priority);
            const avatarBg = t.avatarColor || personByName(t.assigneeName).c || Colors.primary;

            return (
              <Pressable
                key={t.id}
                style={({ pressed }) => [styles.taskCard, pressed && { borderColor: Colors.primary }]}
                onPress={() => router.push({ pathname: '/(app)/task-detail', params: { id: t.id } } as never)}
              >
                <View style={styles.cardTopRow}>
                  <Text style={[styles.taskTitle, t.col === 'done' && styles.taskDone]} numberOfLines={2}>
                    {t.title}
                  </Text>
                  {canRemind && t.col !== 'done' ? (
                    <Pressable
                      style={styles.quickRemindBtn}
                      onPress={() => onOpenRemind(t)}
                      hitSlop={6}
                    >
                      <Feather name="bell" size={14} color={Colors.primary} />
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.metaRow}>
                  <View style={[styles.priBadge, { backgroundColor: ps.bg }]}>
                    <View style={[styles.priDot, { backgroundColor: ps.dot }]} />
                    <Text style={[styles.priTxt, { color: ps.fg }]}>{t.priority}</Text>
                  </View>
                  {t.col !== 'done' ? (
                    <View style={[styles.ageBadge, t.ageDays > 30 ? styles.ageBadgeOld : styles.ageBadgeNorm]}>
                      <Text style={[styles.ageTxt, t.ageDays > 30 ? styles.ageTxtOld : styles.ageTxtNorm]}>
                        {t.ageDays} d old
                      </Text>
                    </View>
                  ) : null}
                  {t.leadName ? (
                    <Text style={styles.leadChipTxt} numberOfLines={1}>
                      {t.leadName}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.footRow}>
                  <View style={styles.dueWrap}>
                    <Feather name="calendar" size={12} color={over ? Colors.red : Colors.textMuted} />
                    <Text style={[styles.dueTxt, over && styles.dueOver]}>
                      {t.dueDate ? formatDM(t.dueDate) : '—'}
                      {over ? ' · late' : ''}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {t.commentCount > 0 ? (
                      <View style={styles.icoStat}>
                        <Feather name="message-square" size={12} color={Colors.textMuted} />
                        <Text style={styles.icoStatTxt}>{t.commentCount}</Text>
                      </View>
                    ) : null}
                    {t.reminderCount > 0 ? (
                      <View style={styles.icoStat}>
                        <Feather name="bell" size={12} color="#D48806" />
                        <Text style={[styles.icoStatTxt, { color: '#D48806' }]}>{t.reminderCount}</Text>
                      </View>
                    ) : null}
                    <AvatarCircle name={t.assigneeName} color={avatarBg} size={24} />
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {canCreate ? <FloatingFab onPress={onOpenCreate} /> : null}

      <Modal visible={filterSheetOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setFilterSheetOpen(false)}>
        <View style={styles.modalOuter}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFilterSheetOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.grabber} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter tasks</Text>
              <Pressable onPress={() => setFilterSheetOpen(false)} style={styles.sheetClose} hitSlop={10}>
                <Feather name="x" size={18} color={Colors.textMuted} />
              </Pressable>
            </View>
          <ScrollView style={{ maxHeight: 440 }} showsVerticalScrollIndicator={false}>
            <Text style={styles.flHdr}>DATE</Text>
            <View style={styles.dateModeRow}>
              {(
                [
                  ['due', 'Due'],
                  ['created', 'Created'],
                  ['modified', 'Modified'],
                ] as const
              ).map(([mKey, mLabel]) => {
                const on = dateMode === mKey;
                return (
                  <Pressable
                    key={mKey}
                    style={[styles.dateModeBtn, on && styles.dateModeBtnOn]}
                    onPress={() => setDateMode(mKey)}
                  >
                    <Text style={[styles.dateModeTxt, on && styles.dateModeTxtOn]}>{mLabel}</Text>
                  </Pressable>
                );
              })}
            </View>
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
            {dateFilter === 'custom' ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={customFrom}
                  onChangeText={setCustomFrom}
                  placeholder="From YYYY-MM-DD"
                  placeholderTextColor={Colors.textLight}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={customTo}
                  onChangeText={setCustomTo}
                  placeholder="To YYYY-MM-DD"
                  placeholderTextColor={Colors.textLight}
                />
              </View>
            ) : null}

            <Text style={styles.flHdr}>AGE · DAYS SINCE CREATED</Text>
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

            {isMgr && memberOptions.length > 0 ? (
              <>
                <Text style={styles.flHdr}>MEMBER NAME</Text>
                <View style={{ marginBottom: 8 }}>
                  <SearchBar value={memberSearch} onChangeText={setMemberSearch} placeholder="Search member…" />
                </View>
                <View style={styles.flWrap}>
                  {memberOptions
                    .filter(name => !memberSearch.trim() || name.toLowerCase().includes(memberSearch.trim().toLowerCase()))
                    .slice(0, 15)
                    .map(name => {
                      const on = selectedMembers.includes(name);
                      const openCnt = openCountsByMember.get(name) || 0;
                      return (
                        <FilterChip
                          key={name}
                          label={`${name.split(' ')[0]} · ${openCnt}`}
                          active={on}
                          onPress={() =>
                            setSelectedMembers(cur => (on ? cur.filter(x => x !== name) : [...cur, name]))
                          }
                        />
                      );
                    })}
                </View>
              </>
            ) : null}

            <Text style={styles.flHdr}>PRIORITY</Text>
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
        </View>
      </Modal>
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
    backgroundColor: Colors.cream,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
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
  explainerTxt: {
    fontFamily: FontFamily.regular,
    fontSize: 11.5,
    color: Colors.textMuted,
    lineHeight: 16,
    marginBottom: 8,
  },
  sortPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  sortPillActive: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  sortPillTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    color: Colors.text,
  },
  sortPillTxtActive: {
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
  listContent: { padding: 14, paddingTop: 4, paddingBottom: 92 },
  taskCard: {
    backgroundColor: Colors.cream,
    borderRadius: 16,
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
  leadChipTxt: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.textMuted, maxWidth: 160 },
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

  fullModalRoot: { flex: 1, backgroundColor: '#FFFFFF' },
  fullFormContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32 },
  breadcrumbTxt: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginBottom: 4 },
  v101Lbl: { fontFamily: FontFamily.bold, fontSize: 10.5, letterSpacing: 0.6, color: Colors.textMuted, marginTop: 14, marginBottom: 6 },
  stickyFoot: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 26, backgroundColor: '#FFFFFF', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  modalOuter: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(14,22,18,0.5)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 20,
  },
  grabber: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 14,
    marginTop: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text },
  sheetClose: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flHdr: {
    fontFamily: FontFamily.semibold,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 16,
    marginBottom: 8,
  },
  flWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  dateModeRow: { flexDirection: 'row', borderRadius: Radius.md, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border, backgroundColor: '#F5F6F4', marginBottom: 10 },
  dateModeBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  dateModeBtnOn: { backgroundColor: Colors.primary },
  dateModeTxt: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text },
  dateModeTxtOn: { color: '#FFFFFF' },
  sheetFoot: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 4 },
  input: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.text,
    backgroundColor: Colors.surface,
  },
  inputPressable: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputMulti: { minHeight: 72, textAlignVertical: 'top' },
  leadPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  leadPickRowOn: {
    backgroundColor: '#E8F5E9',
  },
  leadPickTxt: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.text,
    flex: 1,
  },
  leadPickTxtOn: {
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
});
