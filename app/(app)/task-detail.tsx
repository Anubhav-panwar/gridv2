import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam, hasModuleAccess } from '../../src/auth/roles';
import { isValidIsoDate } from '../../src/utils/validation';
import { Colors, FontFamily, Radius, formatDM } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  FilterChip,
  KvRow,
  PrimaryButton,
  TagPill,
  V101Card,
  toneForBand,
} from '../../src/components/v101/V101UI';
import { ReminderComposerSheet } from '../../src/components/v101/V101Sheets';
import { V101CommentSection } from '../../src/components/v101/V101CommentSection';
import { personForRole, useV101Store, V101_PEOPLE, V101_TODAY } from '../../src/v101/store';
import type { TaskPriority, TaskStatusCol } from '../../src/v101/types';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { addDaysIso, segmentForLeadTypeId } from '../../src/services/leads';
import {
  addCommentReaction,
  cancelReminder,
  createComment,
  createNote,
  createReminder,
  formatDayLabel,
  listComments,
  listNotes,
  listReminders,
  mapServerCommentsToUi,
  removeCommentReaction,
} from '../../src/services/collaboration';
import {
  extractMentionedEmployees,
  notifyCommentMentions,
  notifyTaskAssigned,
} from '../../src/services/notificationEvents';
import {
  completeTask,
  deleteTask,
  getTask,
  getTaskReferenceLookups,
  markTaskRead,
  normalizePriorityName,
  normalizeTaskStatusCol,
  taskAgeDaysFrom,
  updateTask as updateServerTask,
  updateTaskStatus,
} from '../../src/services/tasks';

const STATUS_OPTS: Array<{ key: TaskStatusCol; label: string }> = [
  { key: 'todo', label: 'To-Do' },
  { key: 'week', label: 'This Week' },
  { key: 'prog', label: 'In Progress' },
  { key: 'done', label: 'Done' },
];

export default function TaskDetailScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewTaskDetailScreen /> : <ServerTaskDetailScreen />;
}

function ServerTaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const canDelete = roleKey === 'ADMIN' || hasModuleAccess(permissions, roleKey, 'tasks', 'delete');
  const canComments = hasModuleAccess(permissions, roleKey, 'comments');
  const canNotes = hasModuleAccess(permissions, roleKey, 'notes');
  const canReminders = hasModuleAccess(permissions, roleKey, 'reminders');
  const client = useQueryClient();

  const taskQuery = useQuery({
    queryKey: ['task', user?.id, id],
    queryFn: ({ signal }) => getTask(id!, signal),
    enabled: !!user?.id && !!id,
  });

  const lookupsQuery = useQuery({
    queryKey: ['task-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getTaskReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });

  const commentsQuery = useQuery({
    queryKey: ['task-comments', user?.id, id],
    queryFn: ({ signal }) => listComments('tasks', id!, 1, signal),
    enabled: !!user?.id && !!id && canComments,
  });

  const notesQuery = useQuery({
    queryKey: ['task-notes', user?.id, id],
    queryFn: ({ signal }) => listNotes('tasks', id!, 1, signal),
    enabled: !!user?.id && !!id && canNotes,
  });

  const remindersQuery = useQuery({
    queryKey: ['task-reminders', user?.id, id],
    queryFn: ({ signal }) => listReminders('tasks', id!, 1, signal),
    enabled: !!user?.id && !!id && canReminders,
  });

  const receiptSentRef = useRef<string | null>(null);
  useEffect(() => {
    if (taskQuery.data?.data && id && receiptSentRef.current !== id) {
      receiptSentRef.current = id;
      void markTaskRead(id).catch(() => undefined);
    }
  }, [taskQuery.data?.data, id]);

  const [remOpen, setRemOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDue, setEditDue] = useState('');
  const [editPriId, setEditPriId] = useState('');
  const [editAssigneeId, setEditAssigneeId] = useState('');
  const [noteComposerOpen, setNoteComposerOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);

  const task = taskQuery.data?.data;
  const lookups = lookupsQuery.data;
  const todayIso = lookups?.todayDate || new Date().toISOString().slice(0, 10);

  const empNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of lookups?.employees || []) map.set(e.id, e.fullName);
    if (user?.id && user?.displayName && !map.has(user.id)) map.set(user.id, user.displayName);
    if (user?.employeeId && user?.displayName && !map.has(user.employeeId)) map.set(user.employeeId, user.displayName);
    return map;
  }, [lookups?.employees, user]);

  const commentItems = useMemo(
    () => mapServerCommentsToUi(commentsQuery.data?.data || [], empNameById),
    [commentsQuery.data, empNameById],
  );

  const invalidateAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['task', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['task-comments', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['task-notes', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['task-reminders', user?.id, id] }),
      client.invalidateQueries({ queryKey: ['tasks-board'] }),
      client.invalidateQueries({ queryKey: ['task-comments-counts'] }),
      client.invalidateQueries({ queryKey: ['task-reminders-counts'] }),
      client.invalidateQueries({ queryKey: ['tasks'] }),
      client.invalidateQueries({ queryKey: ['today'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
  };

  if (taskQuery.isPending) {
    return (
      <View style={styles.root}>
        <V101Header title="Task" showBack showBell={false} />
        <View style={{ padding: 28, alignItems: 'center' }}>
          <ActivityIndicator color={Colors.primary} />
          <Text style={[styles.emptyMeta, { marginTop: 10 }]}>Loading task details…</Text>
        </View>
      </View>
    );
  }

  if (taskQuery.isError || !task) {
    return (
      <View style={styles.root}>
        <V101Header title="Task" showBack showBell={false} />
        <View style={{ padding: 20 }}>
          <Text style={[styles.cardHdr, { marginBottom: 4 }]}>Unable to load task</Text>
          <Text style={styles.emptyMeta}>
            {taskQuery.error instanceof Error ? taskQuery.error.message : 'Task not found.'}
          </Text>
          <View style={{ marginTop: 12 }}>
            <PrimaryButton label="Try again" small onPress={() => void taskQuery.refetch()} />
          </View>
        </View>
      </View>
    );
  }

  const col = normalizeTaskStatusCol(task.status);
  const over = col !== 'done' && !!task.dueDate && task.dueDate < todayIso;
  const priObj = lookups?.priorities.find(p => p.id === task.priorityId);
  const priLabel = normalizePriorityName(priObj?.name || priObj?.code || task.priorityBand);
  const ageDays = taskAgeDaysFrom(task.createdAt, todayIso);
  const assigneeNames = (task.assigneeIds || [])
    .map(eid => empNameById.get(eid))
    .filter((x): x is string => !!x);
  const creatorName =
    (task.createdBy ? empNameById.get(task.createdBy) : undefined) ||
    (task.ownerId ? empNameById.get(task.ownerId) : undefined) ||
    'Team';
  const linkedLead = task.leadId ? lookups?.leads.find(l => l.id === task.leadId) : undefined;
  const notesList = notesQuery.data?.data || [];
  const remindersList = remindersQuery.data?.data || [];

  function openEdit() {
    if (!task) return;
    setEditTitle(task.title);
    setEditDesc(task.description || '');
    setEditDue(task.dueDate || todayIso);
    setEditPriId(task.priorityId || lookups?.priorities?.[0]?.id || '');
    setEditAssigneeId(task.assigneeIds?.[0] || user?.employeeId || '');
    setEditOpen(true);
  }

  async function handleStatusPress(targetCol: TaskStatusCol) {
    if (!task || targetCol === col) return;
    setBusy(true);
    try {
      const matched = lookups?.statuses.find(
        s => normalizeTaskStatusCol(String(s.systemStateCode || s.code || s.name || '')) === targetCol,
      );
      if (matched) {
        await updateTaskStatus(task.id, matched.id, task.version);
      } else if (targetCol === 'done') {
        await completeTask(task.id, task.version);
      } else {
        Alert.alert('Status unavailable', 'Ask an Admin to enable task status lookups or mark the task complete.');
        setBusy(false);
        return;
      }
      await invalidateAll();
    } catch (err) {
      Alert.alert('Unable to update status', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit() {
    if (!task) return;
    if (editTitle.trim().length < 4) {
      Alert.alert('Title too short', 'Task title needs at least 4 characters.');
      return;
    }
    if (!isValidIsoDate(editDue.trim())) {
      Alert.alert('Invalid date', 'Enter a valid due date as YYYY-MM-DD.');
      return;
    }
    setBusy(true);
    try {
      const prevAssignees = task.assigneeIds || [];
      const nextAssignees = isMgr && editAssigneeId ? [editAssigneeId] : task.assigneeIds;
      await updateServerTask(task.id, {
        title: editTitle.trim(),
        description: editDesc.trim() || undefined,
        dueDate: editDue.trim(),
        priorityId: editPriId || task.priorityId,
        assigneeIds: nextAssignees,
        version: task.version,
      });
      void notifyTaskAssigned({
        taskId: task.id,
        taskTitle: editTitle.trim(),
        dueDate: editDue.trim(),
        assigneeIds: nextAssignees,
        previousAssigneeIds: prevAssignees,
        actorName: user?.displayName || 'Teammate',
        actorUserId: user?.id,
        actorEmployeeId: user?.employeeId,
      });
      setEditOpen(false);
      await invalidateAll();
    } catch (err) {
      Alert.alert('Unable to update task', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function confirmTrash() {
    if (!task) return;
    Alert.alert('Move task to Trash', `Move "${task.title}" to Trash? Restorable by Admin.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Move to Trash',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await deleteTask(task.id, task.version);
              await invalidateAll();
              router.back();
            } catch (err) {
              Alert.alert('Unable to delete task', err instanceof Error ? err.message : 'Please try again.');
            }
          })();
        },
      },
    ]);
  }

  async function handleAddNote() {
    if (!task) return;
    if (!noteText.trim()) {
      Alert.alert('Note required', 'Write a note before saving.');
      return;
    }
    setBusy(true);
    try {
      await createNote({
        entityType: 'tasks',
        entityId: task.id,
        text: noteText.trim(),
      });
      setNoteText('');
      setNoteComposerOpen(false);
      await invalidateAll();
    } catch (err) {
      Alert.alert('Unable to save note', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.root}>
      <V101Header title="Task" showBack showBell showAvatar />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={taskQuery.isRefetching}
            onRefresh={() => void invalidateAll()}
            tintColor={Colors.primary}
          />
        }
      >
        <Text style={styles.title}>{task.title}</Text>

        <View style={styles.metaRow}>
          <TagPill label={task.code || task.id} tone="gry" />
          <TagPill label={priLabel} tone={toneForBand(priLabel === 'Urgent' ? 'High' : priLabel)} />
          {col !== 'done' ? <TagPill label={`${ageDays} d old`} tone="gry" /> : null}
          <TagPill
            label={over ? `Late · ${formatDM(task.dueDate)}` : `Due ${formatDM(task.dueDate)}`}
            tone={over ? 'ter' : 'blue'}
          />
        </View>

        <Text style={styles.secLbl}>Status</Text>
        <View style={styles.statusRow}>
          {STATUS_OPTS.map(s => (
            <FilterChip
              key={s.key}
              label={s.label}
              active={col === s.key}
              onPress={() => {
                if (!busy) void handleStatusPress(s.key);
              }}
            />
          ))}
        </View>

        <View style={styles.actRow}>
          <PrimaryButton label="Edit" icon="edit-2" variant="outline" small onPress={openEdit} style={{ flex: 1 }} />
          {canDelete ? (
            <PrimaryButton label="Trash" icon="trash-2" variant="outline" small onPress={confirmTrash} style={{ flex: 1 }} />
          ) : null}
          {isMgr && canReminders && col !== 'done' ? (
            <PrimaryButton label="Remind" icon="bell" small onPress={() => setRemOpen(true)} style={{ flex: 1 }} />
          ) : null}
        </View>

        <V101Card>
          <KvRow label="Assigned to" value={assigneeNames.length ? assigneeNames.join(', ') : 'Unassigned'} />
          <KvRow
            label="Created by"
            value={`${creatorName}${task.createdAt ? ` · ${formatDM(task.createdAt.slice(0, 10))}` : ''}`}
          />
          <View style={styles.kvRow}>
            <Text style={styles.kvLbl}>Customer</Text>
            {linkedLead ? (
              <Pressable
                onPress={() => {
                  const seg = segmentForLeadTypeId(lookups?.leadOptions, linkedLead.leadTypeId);
                  const folder = seg === 'retail' ? 'retail' : seg === 'teaas' ? 'teaas' : 'industrial';
                  router.push({ pathname: `/(app)/leads/${folder}/[id]`, params: { id: linkedLead.id } } as never);
                }}
              >
                <Text style={styles.linkVal}>{linkedLead.companyName} ›</Text>
              </Pressable>
            ) : (
              <Text style={styles.kvVal}>—</Text>
            )}
          </View>
          <View style={{ paddingTop: 6 }}>
            <Text style={styles.kvLbl}>Description</Text>
            <Text style={styles.descText}>{task.description || '—'}</Text>
          </View>
        </V101Card>

        {canNotes ? (
          <V101Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Feather name="file-text" size={14} color={Colors.primary} />
                <Text style={styles.cardHdr}>Notes ({notesList.length})</Text>
              </View>
              <Pressable onPress={() => setNoteComposerOpen(v => !v)}>
                <Text style={styles.linkVal}>+ Add note</Text>
              </Pressable>
            </View>
            {noteComposerOpen ? (
              <View style={{ marginBottom: 8 }}>
                <TextInput
                  style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                  multiline
                  value={noteText}
                  onChangeText={setNoteText}
                  placeholder="Write an internal checklist or progress note…"
                />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                  <PrimaryButton label="Save note" small disabled={busy || !noteText.trim()} onPress={() => void handleAddNote()} style={{ flex: 1 }} />
                </View>
              </View>
            ) : null}
            {notesList.length === 0 ? (
              <Text style={styles.emptyMeta}>No notes yet.</Text>
            ) : (
              notesList.map(n => (
                <View key={n.id} style={styles.remRow}>
                  <Text style={styles.remTitle}>
                    {(n.ownerId ? empNameById.get(n.ownerId) : undefined) || 'Team'} · {formatDayLabel(n.createdAt?.slice(0, 10))}
                  </Text>
                  <Text style={[styles.descText, { marginTop: 2 }]}>{n.text}</Text>
                </View>
              ))
            )}
          </V101Card>
        ) : null}

        {canReminders ? (
          <V101Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Feather name="bell" size={14} color={Colors.primary} />
              <Text style={styles.cardHdr}>{isMgr ? 'Reminders sent' : 'Reminders received'}</Text>
            </View>
            {remindersList.length === 0 ? (
              <Text style={styles.emptyMeta}>No reminders sent yet.</Text>
            ) : (
              remindersList.map(r => (
                <View key={r.id} style={styles.remRow}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.remTitle, { flex: 1 }]}>
                      {(r.recipientIds || []).map(rid => empNameById.get(rid) || 'User').join(', ')}
                    </Text>
                    {r.status !== 'cancelled' && (isMgr || r.ownerId === user?.employeeId) ? (
                      <Pressable
                        onPress={() => {
                          void cancelReminder(r.id, r.version)
                            .then(() => invalidateAll())
                            .catch(err => Alert.alert('Unable to cancel', err instanceof Error ? err.message : 'Please try again.'));
                        }}
                      >
                        <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.red }}>Cancel</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text style={styles.remSub}>
                    {`${r.scheduleType} · ${(r.channels || []).join(', ')} · ${r.status || 'scheduled'}`}
                  </Text>
                  <Text style={styles.remMsg}>“{r.message}”</Text>
                </View>
              ))
            )}
          </V101Card>
        ) : null}

        {canComments ? (
          <V101CommentSection
            comments={commentItems}
            currentUser={user?.displayName || 'User'}
            canInternal={isMgr}
            mentionPeople={(lookups?.employees || []).map(e => ({ n: e.fullName, r: e.roleCode || 'Member' }))}
            onAddComment={(txt, opts) => {
              void (async () => {
                try {
                  const emps = lookups?.employees || [];
                  const mentioned = extractMentionedEmployees(txt, emps, user?.id, user?.employeeId);
                  const res = await createComment({
                    entityType: 'tasks',
                    entityId: task.id,
                    text: txt,
                    parentCommentId: opts?.parentId,
                    mentionedUserIds: mentioned.length ? mentioned.map(e => e.id) : undefined,
                    internal: opts?.internal,
                  });
                  void notifyCommentMentions({
                    entityType: 'tasks',
                    entityId: task.id,
                    recordTitle: task.title,
                    commentText: txt,
                    employees: emps,
                    actorName: user?.displayName || 'Teammate',
                    actorUserId: user?.id,
                    actorEmployeeId: user?.employeeId,
                    commentId: res?.data?.id,
                  });
                  await invalidateAll();
                } catch (err) {
                  Alert.alert('Unable to post comment', err instanceof Error ? err.message : 'Please try again.');
                }
              })();
            }}
            onToggleReaction={(cid, emoji) => {
              void (async () => {
                try {
                  const target = (commentsQuery.data?.data || []).find(c => c.id === cid);
                  const hasMine = target?.reactions?.some(r => r.code === emoji && r.createdBy === user?.id);
                  if (hasMine) await removeCommentReaction(cid, emoji);
                  else await addCommentReaction(cid, emoji);
                  await invalidateAll();
                } catch {
                  // Ignore optimistic conflict
                }
              })();
            }}
          />
        ) : null}
      </ScrollView>

      <ReminderComposerSheet
        visible={remOpen}
        subjectLabel={task.title}
        people={(lookups?.employees || []).slice(0, 8).map(e => e.fullName)}
        defaultTo={assigneeNames}
        defaultMsg={`Please close "${task.title}" — due ${formatDM(task.dueDate)}.`}
        onClose={() => setRemOpen(false)}
        onSend={rem => {
          void (async () => {
            try {
              const recipientIds = rem.to
                .map(name => lookups?.employees.find(e => e.fullName === name)?.id)
                .filter((x): x is string => !!x);
              if (!recipientIds.length && task.assigneeIds.length) recipientIds.push(...task.assigneeIds);
              if (!recipientIds.length && user?.employeeId) recipientIds.push(user.employeeId);
              const scheduleType = rem.when === 'sched' ? 'once' : rem.when === 'daily' ? 'daily' : 'now';
              await createReminder({
                entityType: 'tasks',
                entityId: task.id,
                recipientIds,
                channels: rem.ch,
                message: rem.msg,
                scheduleType,
                scheduledAt: scheduleType === 'once' ? `${addDaysIso(todayIso, 1)}T10:00:00+05:30` : undefined,
                repeatTime: scheduleType === 'daily' ? '10:00' : undefined,
                repeatUntil: scheduleType === 'daily' ? addDaysIso(todayIso, 30) : undefined,
              });
              await invalidateAll();
              Alert.alert('Reminder sent', `Reminder queued via ${rem.ch.join(', ')}.`);
            } catch (err) {
              Alert.alert('Unable to send reminder', err instanceof Error ? err.message : 'Please try again.');
            }
          })();
        }}
      />

      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setEditOpen(false)} />
        <ScrollView style={[styles.sheet, { maxHeight: '90%' }]} keyboardShouldPersistTaps="handled">
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Edit task</Text>
          <Text style={styles.secLbl}>Title *</Text>
          <TextInput style={styles.input} value={editTitle} onChangeText={setEditTitle} />
          <Text style={styles.secLbl}>Due date (YYYY-MM-DD) *</Text>
          <TextInput style={styles.input} value={editDue} onChangeText={setEditDue} />
          <Text style={styles.secLbl}>Priority *</Text>
          <View style={styles.statusRow}>
            {(lookups?.priorities || []).map(p => (
              <FilterChip
                key={p.id}
                label={p.name || p.code || p.id}
                active={editPriId === p.id}
                onPress={() => setEditPriId(p.id)}
              />
            ))}
          </View>
          {isMgr && lookups?.employees?.length ? (
            <>
              <Text style={styles.secLbl}>Assignee</Text>
              <View style={styles.statusRow}>
                {lookups.employees.slice(0, 8).map(e => (
                  <FilterChip
                    key={e.id}
                    label={e.fullName.split(' ')[0]}
                    active={editAssigneeId === e.id}
                    onPress={() => setEditAssigneeId(e.id)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <Text style={styles.secLbl}>Description</Text>
          <TextInput
            style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
            multiline
            value={editDesc}
            onChangeText={setEditDesc}
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 20 }}>
            <PrimaryButton label="Cancel" variant="outline" onPress={() => setEditOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={busy ? 'Saving…' : 'Save changes'}
              disabled={busy}
              onPress={() => void handleSaveEdit()}
              style={{ flex: 1 }}
            />
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

function PreviewTaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const me = personForRole(roleKey);

  const {
    tasks,
    leads,
    setTaskCol,
    updateTask,
    trashTask,
    addTaskComment,
    addTaskReminder,
    toggleCommentReaction,
  } = useV101Store();

  const task = tasks.find(t => t.id === id) || tasks[0];
  const [remOpen, setRemOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(task?.t || '');
  const [editDesc, setEditDesc] = useState(task?.d || '');
  const [editPri, setEditPri] = useState<TaskPriority>(task?.p || 'Medium');
  const [editAssignee, setEditAssignee] = useState(task?.a || me.n);

  if (!task) {
    return (
      <View style={styles.root}>
        <V101Header title="Task" showBack />
        <Text style={{ padding: 20 }}>Task not found.</Text>
      </View>
    );
  }

  const linkedLead = leads.find(l => l.n === task.lead);
  const over = task.col !== 'done' && task.due < V101_TODAY;

  function openEdit() {
    setEditTitle(task.t);
    setEditDesc(task.d);
    setEditPri(task.p);
    setEditAssignee(task.a);
    setEditOpen(true);
  }

  function confirmTrash() {
    Alert.alert('Move task to Trash', `Move "${task.t}" to Trash? Restorable for 30 days.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Move to Trash',
        style: 'destructive',
        onPress: () => {
          trashTask(task.id, me.n);
          router.back();
        },
      },
    ]);
  }

  return (
    <View style={styles.root}>
      <V101Header title="Task" showBack />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{task.t}</Text>

        <View style={styles.metaRow}>
          <TagPill label={task.id} tone="gry" />
          <TagPill label={task.p} tone={toneForBand(task.p)} />
          <TagPill label={over ? `Late · ${formatDM(task.due)}` : `Due ${formatDM(task.due)}`} tone={over ? 'ter' : 'blue'} />
        </View>

        <Text style={styles.secLbl}>Status</Text>
        <View style={styles.statusRow}>
          {STATUS_OPTS.map(s => (
            <FilterChip
              key={s.key}
              label={s.label}
              active={task.col === s.key}
              onPress={() => setTaskCol(task.id, s.key, me.n)}
            />
          ))}
        </View>

        <View style={styles.actRow}>
          <PrimaryButton label="Edit" icon="edit-2" variant="outline" small onPress={openEdit} style={{ flex: 1 }} />
          {isMgr || task.by === me.n ? (
            <PrimaryButton label="Trash" icon="trash-2" variant="outline" small onPress={confirmTrash} style={{ flex: 1 }} />
          ) : null}
          {isMgr && task.col !== 'done' ? (
            <PrimaryButton label="Remind" icon="bell" small onPress={() => setRemOpen(true)} style={{ flex: 1 }} />
          ) : null}
        </View>

        <V101Card>
          <KvRow label="Assigned to" value={(task.as?.length ? task.as : [task.a]).join(', ')} />
          <KvRow label="Created by" value={`${task.by} · ${formatDM(task.c)}`} />
          <View style={styles.kvRow}>
            <Text style={styles.kvLbl}>Customer</Text>
            {linkedLead ? (
              <Pressable onPress={() => router.push({ pathname: '/(app)/leads/industrial/[id]', params: { id: linkedLead.id } } as never)}>
                <Text style={styles.linkVal}>{linkedLead.n} ›</Text>
              </Pressable>
            ) : (
              <Text style={styles.kvVal}>{task.lead || '—'}</Text>
            )}
          </View>
          <View style={{ paddingTop: 6 }}>
            <Text style={styles.kvLbl}>Description</Text>
            <Text style={styles.descText}>{task.d || '—'}</Text>
          </View>
        </V101Card>

        <V101Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <Feather name="bell" size={14} color={Colors.primary} />
            <Text style={styles.cardHdr}>{isMgr ? 'Reminders sent' : 'Reminders received'}</Text>
          </View>
          {task.rm.length === 0 ? (
            <Text style={styles.emptyMeta}>No reminders sent yet.</Text>
          ) : (
            task.rm.map((r, i) => (
              <View key={i} style={styles.remRow}>
                <Text style={styles.remTitle}>{r.by} → {r.to.join(', ')}</Text>
                <Text style={styles.remSub}>{r.at} · {r.ch.join(', ')} · {r.st}</Text>
                <Text style={styles.remMsg}>“{r.msg}”</Text>
              </View>
            ))
          )}
        </V101Card>

        <V101CommentSection
          comments={task.cm}
          currentUser={me.n}
          canInternal={isMgr}
          onAddComment={(txt, opts) => addTaskComment(task.id, me.n, txt, opts)}
          onToggleReaction={(cid, emoji) => toggleCommentReaction('task', task.id, cid, emoji, me.n)}
        />
      </ScrollView>

      <ReminderComposerSheet
        visible={remOpen}
        subjectLabel={task.t}
        defaultTo={task.as?.length ? task.as : [task.a]}
        defaultMsg={`Please close "${task.t}" — due ${formatDM(task.due)}.`}
        onClose={() => setRemOpen(false)}
        onSend={rem => addTaskReminder(task.id, { ...rem, by: me.n })}
      />

      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setEditOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Edit task</Text>
          <Text style={styles.secLbl}>Title</Text>
          <TextInput style={styles.input} value={editTitle} onChangeText={setEditTitle} />
          <Text style={styles.secLbl}>Priority</Text>
          <View style={styles.statusRow}>
            {(['Urgent', 'High', 'Medium', 'Low'] as TaskPriority[]).map(p => (
              <FilterChip key={p} label={p} active={editPri === p} onPress={() => setEditPri(p)} />
            ))}
          </View>
          {isMgr ? (
            <>
              <Text style={styles.secLbl}>Assignee</Text>
              <View style={styles.statusRow}>
                {V101_PEOPLE.slice(2, 9).map(p => (
                  <FilterChip key={p.n} label={p.n.split(' ')[0]} active={editAssignee === p.n} onPress={() => setEditAssignee(p.n)} />
                ))}
              </View>
            </>
          ) : null}
          <Text style={styles.secLbl}>Description</Text>
          <TextInput
            style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
            multiline
            value={editDesc}
            onChangeText={setEditDesc}
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <PrimaryButton label="Cancel" variant="outline" onPress={() => setEditOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label="Save changes"
              onPress={() => {
                updateTask(task.id, { t: editTitle, d: editDesc, p: editPri, a: editAssignee, as: [editAssignee] }, me.n);
                setEditOpen(false);
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 14, paddingBottom: 40 },
  title: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text, lineHeight: 24 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, marginBottom: 12 },
  secLbl: { fontFamily: FontFamily.bold, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, color: Colors.textMuted, marginTop: 10, marginBottom: 6 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actRow: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  kvLbl: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  kvVal: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text },
  linkVal: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.primary },
  descText: { fontFamily: FontFamily.regular, fontSize: 13, color: Colors.textInk, marginTop: 4, lineHeight: 19 },
  cardHdr: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  emptyMeta: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  remRow: { paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  remTitle: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text },
  remSub: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  remMsg: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textInk, fontStyle: 'italic', marginTop: 3 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,27,0.45)' },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center', marginBottom: 10 },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10, fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.text },
});
