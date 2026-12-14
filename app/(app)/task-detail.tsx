import React, { useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMasterRecords } from '../../src/services/masters';
import { getTask, updateTaskStatus } from '../../src/services/tasks';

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
  const client = useQueryClient();
  const task = useQuery({ queryKey: ['task', user?.id, id], queryFn: ({ signal }) => getTask(id!, signal), enabled: !!id });
  const statuses = useQuery({ queryKey: ['master', user?.id, 'task-statuses'], queryFn: ({ signal }) => getMasterRecords('task-statuses', '', 1, signal) });
  const update = useMutation({ mutationFn: ({ statusId, version }: { statusId: string; version: number }) => updateTaskStatus(id!, statusId, version), onSuccess: async result => { client.setQueryData(['task', user?.id, id], result); await Promise.all([client.invalidateQueries({ queryKey: ['tasks', user?.id] }), client.invalidateQueries({ queryKey: ['today', user?.id] })]); } });
  const record = task.data?.data;
  return <View style={styles.root}><V101Header title="Task" showBack showBell={false} showAvatar={false} />
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
      {task.isPending ? <ActivityIndicator color={Colors.primary} /> : task.isError ? <Text onPress={() => void task.refetch()}>{task.error.message} · Tap to retry</Text> : record ? <>
        <V101Card><Text style={{ fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text }}>{record.title}</Text>{record.description ? <Text style={{ fontFamily: FontFamily.regular, color: Colors.textMuted, marginTop: 8 }}>{record.description}</Text> : null}<KvRow label="Due" value={record.dueDate || '—'} /><KvRow label="Status" value={statuses.data?.data.find(s => s.code === record.status || s.systemStateCode === record.status)?.name || record.status} last /></V101Card>
        <V101Card><Text style={{ fontFamily: FontFamily.bold, color: Colors.text, marginBottom: 8 }}>Change status</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{statuses.data?.data.filter(s => s.active !== false).map(s => <FilterChip key={s.id} label={s.name || s.code || s.id} active={s.code === record.status || s.systemStateCode === record.status} onPress={() => { if (!update.isPending) update.mutate({ statusId: s.id, version: record.version }); }} />)}</View>{statuses.isError ? <Text>{statuses.error.message}</Text> : null}{update.isPending ? <ActivityIndicator color={Colors.primary} /> : null}{update.isError ? <Text style={{ color: Colors.red }}>{update.error.message}</Text> : null}</V101Card>
      </> : null}
    </ScrollView></View>;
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

        {/* Status selector pills */}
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

        {/* Action row: Edit · Trash · Remind */}
        <View style={styles.actRow}>
          <PrimaryButton label="Edit" icon="edit-2" variant="outline" small onPress={openEdit} style={{ flex: 1 }} />
          {(isMgr || task.by === me.n) ? (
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

        {/* Reminders Card */}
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

        {/* Rich Comments Thread */}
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

      {/* Edit Task Modal */}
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
