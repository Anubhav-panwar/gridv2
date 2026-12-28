/**
 * V101 Leaves, Appeals & Comp-Off Screen (`app/(app)/leaves.tsx`).
 * Live mode connects to `/leave/*`, `/comp-off/*`, `/files`, `/comments`, and `/reminders`
 * so requests flow end-to-end: Member -> Manager -> decision -> optional 1x Appeal -> decision,
 * with live balance tracking and notifications.
 * Preview mode uses `useV101Store` offline demo data.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { Colors, FontFamily, Radius, formatDM } from '../../src/components/theme';
import { isValidIsoDate, validateDateRange } from '../../src/utils/validation';
import { V101Header } from '../../src/components/v101/V101Header';
import { V101CommentSection } from '../../src/components/v101/V101CommentSection';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  KvRow,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  toneForStage,
} from '../../src/components/v101/V101UI';
import {
  LEAVE_LIMITS,
  addDaysISO,
  personForRole,
  useV101Store,
} from '../../src/v101/store';
import type { V101Leave } from '../../src/v101/types';
import { istTodayString } from '../../src/checkins/utils';
import { addCommentReaction, createComment, listComments, removeCommentReaction } from '../../src/services/collaboration';
import { extractMentionedEmployees, notifyCommentMentions } from '../../src/services/notificationEvents';
import {
  addIsoDays,
  appealLeaveRequest,
  approveCompOffClaim,
  approveLeaveRequest,
  buildApprovalJourney,
  cancelLeaveRequest,
  createCompOffClaim,
  createLeaveRequest,
  estimateWorkingDays,
  fetchLeaveFileMetadata,
  getFilePreviewSource,
  getLeaveAppealEligibility,
  getLeaveBalances,
  getLeaveLookups,
  getLeaveRequest,
  keepLeaveRejection,
  listCompOffClaims,
  listLeaveRequests,
  mapServerCommentsToV101,
  notifyLeaveWorkflowEvent,
  reapproveLeaveRequest,
  rejectCompOffClaim,
  rejectLeaveRequest,
  resolveApproverRecipients,
  resolveEmployeeName,
  updateLeaveRequest,
  uploadLeaveProofFile,
  type ServerLeaveRequest,
} from '../../src/services/leaves';

type LeaveFilter = 'All' | 'Pending' | 'Appealed' | 'Rejected' | 'Approved' | 'Re-approved' | 'Cancelled';
const PREVIEW_LEAVE_TYPES: Array<V101Leave['ty']> = ['Casual', 'Sick', 'Earned', 'WFH'];

const JOURNEY_META: Record<string, { label: string; color: string }> = {
  applied: { label: 'Applied', color: Colors.blue },
  approved: { label: 'Approved', color: Colors.primary },
  rejected: { label: 'Rejected', color: Colors.red },
  appeal: { label: 'Appeal submitted', color: Colors.violet },
  reapproved: { label: 'Re-approved after appeal', color: Colors.primary },
  kept: { label: 'Appeal reviewed · kept rejected', color: Colors.red },
  cancelled: { label: 'Cancelled', color: Colors.textMuted },
};

export default function LeavesScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && preview) return <PreviewLeavesScreen />;
  return <ServerLeavesScreen />;
}

// ─── Live Server Leaves Screen ────────────────────────────────────────────────

type DraftPhoto = { uri: string; name: string; mimeType?: string };

async function pickPhotoAsset(source: 'camera' | 'library'): Promise<DraftPhoto | null> {
  const ImagePicker = await import('expo-image-picker');
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Camera permission needed', 'Allow camera access to capture supporting proof.');
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (res.canceled || !res.assets?.[0]) return null;
    const a = res.assets[0];
    return {
      uri: a.uri,
      name: a.fileName || `leave_proof_${Date.now()}.jpg`,
      mimeType: a.mimeType || 'image/jpeg',
    };
  }
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (perm.status !== 'granted') {
    Alert.alert('Gallery permission needed', 'Allow photo library access to attach proof.');
    return null;
  }
  const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  return {
    uri: a.uri,
    name: a.fileName || `leave_proof_${Date.now()}.jpg`,
    mimeType: a.mimeType || 'image/jpeg',
  };
}

function ServerLeavesScreen() {
  const routeParams = useLocalSearchParams<{ leaveId?: string; tab?: string; apply?: string }>();
  const queryClient = useQueryClient();
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role?.key || 'MEMBER';
  const isManager = canManageTeam(roleKey);
  const todayIso = istTodayString();
  const myEmpId = user?.employeeId || '';

  const [sectionTab, setSectionTab] = useState<'leaves' | 'comp'>(
    routeParams.tab === 'comp' ? 'comp' : 'leaves',
  );
  const [statusFilter, setStatusFilter] = useState<LeaveFilter>('All');
  const [onlyMine, setOnlyMine] = useState(false);
  const [leaveQuery, setLeaveQuery] = useState('');
  const [openLeaveId, setOpenLeaveId] = useState<string | null>(
    typeof routeParams.leaveId === 'string' ? routeParams.leaveId : null,
  );
  const [showNewModal, setShowNewModal] = useState(routeParams.apply === '1');
  const [editingLeave, setEditingLeave] = useState<ServerLeaveRequest | null>(null);
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [showCompModal, setShowCompModal] = useState(false);
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const handledApplyRef = useRef(routeParams.apply === '1');

  // Sync URL params when navigating from Today, My profile, or Notifications
  useEffect(() => {
    if (typeof routeParams.leaveId === 'string' && routeParams.leaveId) {
      setOpenLeaveId(routeParams.leaveId);
      setSectionTab('leaves');
    } else if (routeParams.tab === 'comp') {
      setSectionTab('comp');
    } else if (routeParams.apply === '1' && !handledApplyRef.current) {
      handledApplyRef.current = true;
      setSectionTab('leaves');
      setShowNewModal(true);
    }
  }, [routeParams.leaveId, routeParams.tab, routeParams.apply]);

  const lookupsQuery = useQuery({
    queryKey: ['leaves-lookups', user?.id, myEmpId],
    queryFn: ({ signal }) => getLeaveLookups(signal, myEmpId),
    enabled: !!user?.id,
  });

  const leavesQuery = useQuery({
    queryKey: ['leaves-requests', user?.id],
    queryFn: ({ signal }) => listLeaveRequests({}, signal),
    enabled: !!user?.id,
  });

  const balancesQuery = useQuery({
    queryKey: ['leaves-balances', user?.id, myEmpId],
    queryFn: ({ signal }) => getLeaveBalances(myEmpId || undefined, todayIso, signal),
    enabled: !!user?.id,
  });

  const compOffQuery = useQuery({
    queryKey: ['leaves-comp-off', user?.id],
    queryFn: ({ signal }) => listCompOffClaims(signal),
    enabled: !!user?.id,
  });

  const lookups = lookupsQuery.data;
  const employees = lookups?.employees || [];
  const leaveTypes = useMemo(
    () => (lookups?.leaveTypes || []).filter(t => t.active !== false),
    [lookups?.leaveTypes],
  );
  const holidays = lookups?.holidays || [];
  const policies = lookups?.policies || [];

  const allLeaves = leavesQuery.data || [];
  const allCompOffs = compOffQuery.data || [];
  const myBalances = balancesQuery.data || [];

  // Fetch single detail record & comments when modal is open
  const openLeaveDetailQuery = useQuery({
    queryKey: ['leave-detail', openLeaveId],
    queryFn: ({ signal }) => getLeaveRequest(openLeaveId!, signal),
    enabled: !!openLeaveId,
  });

  const openLeave = useMemo(() => {
    if (!openLeaveId) return null;
    return openLeaveDetailQuery.data || allLeaves.find(l => l.id === openLeaveId) || null;
  }, [openLeaveId, openLeaveDetailQuery.data, allLeaves]);

  const commentsQuery = useQuery({
    queryKey: ['leave-comments', openLeaveId],
    queryFn: ({ signal }) => listComments('leave-requests', openLeaveId!, 1, signal),
    enabled: !!openLeaveId,
  });

  const attachmentsQuery = useQuery({
    queryKey: ['leave-attachments', openLeave?.id, ...(openLeave?.attachmentIds || [])],
    queryFn: ({ signal }) => fetchLeaveFileMetadata(openLeave?.attachmentIds || [], signal),
    enabled: Boolean(openLeave?.attachmentIds?.length),
  });

  // Form states
  const [decisionNote, setDecisionNote] = useState('');
  const [appealMsg, setAppealMsg] = useState('');
  const [appealDraftFile, setAppealDraftFile] = useState<DraftPhoto | null>(null);

  const [nlEmployeeId, setNlEmployeeId] = useState<string>(myEmpId);
  const [nlEmpPickerOpen, setNlEmpPickerOpen] = useState(false);
  const [nlTypeId, setNlTypeId] = useState<string>('');
  const [nlFrom, setNlFrom] = useState(addIsoDays(todayIso, 2));
  const [nlTo, setNlTo] = useState(addIsoDays(todayIso, 2));
  const [nlHalfDay, setNlHalfDay] = useState(false);
  const [nlHalfSession, setNlHalfSession] = useState<'Morning' | 'Afternoon'>('Morning');
  const [nlWhy, setNlWhy] = useState('');
  const [nlDraftFile, setNlDraftFile] = useState<DraftPhoto | null>(null);

  const [coDate, setCoDate] = useState(addIsoDays(todayIso, -2));
  const [coHrs, setCoHrs] = useState('8');
  const [coWhy, setCoWhy] = useState('');
  const [coDraftFile, setCoDraftFile] = useState<DraftPhoto | null>(null);
  const [compRejectClaimId, setCompRejectClaimId] = useState<{ id: string; version: number } | null>(null);
  const [compRejectReason, setCompRejectReason] = useState('');

  useEffect(() => {
    if (!nlTypeId && leaveTypes.length > 0) {
      setNlTypeId(leaveTypes[0].id);
    }
  }, [leaveTypes, nlTypeId]);

  async function invalidateLeaveWorkspace() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['leaves-lookups'] }),
      queryClient.invalidateQueries({ queryKey: ['leaves-requests'] }),
      queryClient.invalidateQueries({ queryKey: ['leaves-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['leaves-comp-off'] }),
      queryClient.invalidateQueries({ queryKey: ['leave-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['leave-comments'] }),
      queryClient.invalidateQueries({ queryKey: ['today'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications-leaves'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
  }

  const getTypeName = (typeId: string) =>
    leaveTypes.find(t => t.id === typeId)?.name || leaveTypes.find(t => t.id === typeId)?.code || 'Leave';

  const appealedCount = useMemo(
    () => allLeaves.filter(l => l.status === 'Appealed' && l.employeeId !== myEmpId).length,
    [allLeaves, myEmpId],
  );
  const pendingCount = useMemo(
    () => allLeaves.filter(l => l.status === 'Pending' && l.employeeId !== myEmpId).length,
    [allLeaves, myEmpId],
  );

  const visibleLeaves = useMemo(() => {
    const q = leaveQuery.trim().toLowerCase();
    const scoped = isManager && !onlyMine ? allLeaves : allLeaves.filter(l => !myEmpId || l.employeeId === myEmpId);
    const byStatus = statusFilter === 'All' ? scoped : scoped.filter(l => l.status === statusFilter);
    if (!q) return byStatus;
    return byStatus.filter(l => {
      const who = resolveEmployeeName(l.employeeId, employees, 'Team member');
      const ty = getTypeName(l.leaveTypeId);
      return `${who} ${ty} ${l.reason || ''} ${l.status}`.toLowerCase().includes(q);
    });
  }, [allLeaves, isManager, onlyMine, myEmpId, statusFilter, leaveQuery, employees, leaveTypes]);

  const targetEmpOffice = useMemo(() => {
    const emp = employees.find(e => e.id === (nlEmployeeId || myEmpId));
    return emp?.officeId || undefined;
  }, [employees, nlEmployeeId, myEmpId]);

  const estimatedDays = useMemo(
    () => estimateWorkingDays(nlFrom, nlTo, nlHalfDay, holidays, targetEmpOffice),
    [nlFrom, nlTo, nlHalfDay, holidays, targetEmpOffice],
  );

  function openApplyModal(leaveToEdit?: ServerLeaveRequest) {
    if (leaveToEdit) {
      setEditingLeave(leaveToEdit);
      setNlEmployeeId(leaveToEdit.employeeId);
      setNlTypeId(leaveToEdit.leaveTypeId);
      setNlFrom(leaveToEdit.fromDate.slice(0, 10));
      setNlTo(leaveToEdit.toDate.slice(0, 10));
      setNlHalfDay(Boolean(leaveToEdit.halfDay));
      setNlHalfSession(leaveToEdit.halfDaySession === 'Afternoon' ? 'Afternoon' : 'Morning');
      setNlWhy(leaveToEdit.reason);
      setNlDraftFile(null);
    } else {
      setEditingLeave(null);
      setNlEmployeeId(myEmpId);
      if (leaveTypes.length) setNlTypeId(leaveTypes[0].id);
      const defDate = addIsoDays(todayIso, 2);
      setNlFrom(defDate);
      setNlTo(defDate);
      setNlHalfDay(false);
      setNlHalfSession('Morning');
      setNlWhy('');
      setNlDraftFile(null);
    }
    setShowNewModal(true);
  }

  async function handleSaveLeave() {
    if (!nlTypeId) {
      Alert.alert('Select type', 'Choose a leave type first.');
      return;
    }
    const dateErr = validateDateRange(nlFrom, nlTo);
    if (dateErr) {
      Alert.alert('Invalid dates', dateErr);
      return;
    }
    if (nlHalfDay && nlFrom !== nlTo) {
      Alert.alert('Half day rule', 'Half day leave applies to a single date (From = To).');
      return;
    }
    if (!nlWhy.trim()) {
      Alert.alert('Reason needed', 'Please write a short reason for your approver.');
      return;
    }

    setBusyAction(true);
    try {
      if (editingLeave) {
        const updated = await updateLeaveRequest(editingLeave.id, {
          leaveTypeId: nlTypeId,
          fromDate: nlFrom,
          toDate: nlTo,
          halfDay: nlHalfDay,
          halfDaySession: nlHalfDay ? nlHalfSession : undefined,
          reason: nlWhy.trim(),
          version: editingLeave.version,
        });
        await invalidateLeaveWorkspace();
        setShowNewModal(false);
        setOpenLeaveId(updated.id);
        Alert.alert('Updated', 'Pending leave request updated.');
      } else {
        const attachmentIds: string[] = [];
        if (nlDraftFile) {
          const uploaded = await uploadLeaveProofFile({
            ...nlDraftFile,
            purpose: 'leave-request',
          });
          attachmentIds.push(uploaded.id);
        }
        const created = await createLeaveRequest({
          ...(isManager && nlEmployeeId && nlEmployeeId !== myEmpId ? { employeeId: nlEmployeeId } : {}),
          leaveTypeId: nlTypeId,
          fromDate: nlFrom,
          toDate: nlTo,
          halfDay: nlHalfDay,
          halfDaySession: nlHalfDay ? nlHalfSession : undefined,
          reason: nlWhy.trim(),
          ...(attachmentIds.length ? { attachmentIds } : {}),
        });
        const notified = await notifyLeaveWorkflowEvent({
          leave: created,
          event: 'applied',
          actorName: user?.displayName || 'Applicant',
          leaveTypeName: getTypeName(created.leaveTypeId),
          employees,
        });
        await invalidateLeaveWorkspace();
        setShowNewModal(false);
        setOpenLeaveId(created.id);
        const approverNames = resolveApproverRecipients(created.employeeId, employees)
          .slice(0, 2)
          .map(id => resolveEmployeeName(id, employees, 'Manager'))
          .join(', ');
        Alert.alert(
          'Submitted',
          `Leave sent to ${approverNames || 'your Manager'} for approval.${notified ? ' Notification queued.' : ''}`,
        );
      }
    } catch (e) {
      Alert.alert('Could not submit leave', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleManagerDecision(
    leave: ServerLeaveRequest,
    kind: 'approve' | 'reject' | 'reapprove' | 'keep-rejection',
  ) {
    if (kind === 'reject' && !decisionNote.trim()) {
      Alert.alert('Reason required', 'Add a rejection reason for the employee.');
      return;
    }
    setBusyAction(true);
    try {
      let updated: ServerLeaveRequest;
      if (kind === 'approve') {
        updated = await approveLeaveRequest(leave.id, leave.version, decisionNote);
      } else if (kind === 'reject') {
        updated = await rejectLeaveRequest(leave.id, leave.version, decisionNote.trim());
      } else if (kind === 'reapprove') {
        updated = await reapproveLeaveRequest(leave.id, leave.version, decisionNote);
      } else {
        updated = await keepLeaveRejection(
          leave.id,
          leave.version,
          decisionNote.trim() || 'Appeal reviewed · decision kept.',
        );
      }
      const eventMap = {
        approve: 'approved',
        reject: 'rejected',
        reapprove: 'reapproved',
        'keep-rejection': 'kept',
      } as const;
      await notifyLeaveWorkflowEvent({
        leave: updated,
        event: eventMap[kind],
        actorName: user?.displayName || 'Manager',
        leaveTypeName: getTypeName(updated.leaveTypeId),
        employees,
        note: decisionNote.trim(),
      });
      await invalidateLeaveWorkspace();
      setDecisionNote('');
      Alert.alert(
        'Decision saved',
        `Leave marked ${updated.status} and ${resolveEmployeeName(updated.employeeId, employees)} has been notified.`,
      );
    } catch (e) {
      Alert.alert('Unable to save decision', e instanceof Error ? e.message : 'Please reload and try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSubmitAppeal() {
    if (!openLeave || !appealMsg.trim()) {
      Alert.alert('Appeal reason needed', 'Explain why the request should be reconsidered.');
      return;
    }
    setBusyAction(true);
    try {
      const attachmentIds = [...(openLeave.attachmentIds || [])];
      if (appealDraftFile) {
        const uploaded = await uploadLeaveProofFile({
          ...appealDraftFile,
          purpose: 'leave-appeal',
          entityId: openLeave.id,
        });
        attachmentIds.push(uploaded.id);
      }
      const appealed = await appealLeaveRequest(
        openLeave.id,
        openLeave.version,
        appealMsg.trim(),
        attachmentIds,
      );
      await notifyLeaveWorkflowEvent({
        leave: appealed,
        event: 'appealed',
        actorName: user?.displayName || 'Applicant',
        leaveTypeName: getTypeName(appealed.leaveTypeId),
        employees,
        note: appealMsg.trim(),
      });
      await invalidateLeaveWorkspace();
      setShowAppealModal(false);
      setAppealMsg('');
      setAppealDraftFile(null);
      Alert.alert('Appeal submitted', 'Your manager and admins have been notified.');
    } catch (e) {
      Alert.alert('Could not submit appeal', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCancelLeave(leave: ServerLeaveRequest) {
    setBusyAction(true);
    try {
      const cancelled = await cancelLeaveRequest(leave.id, leave.version, 'Cancelled by user');
      await notifyLeaveWorkflowEvent({
        leave: cancelled,
        event: 'cancelled',
        actorName: user?.displayName || 'User',
        leaveTypeName: getTypeName(cancelled.leaveTypeId),
        employees,
      });
      await invalidateLeaveWorkspace();
      Alert.alert('Cancelled', 'Leave request cancelled.');
    } catch (e) {
      Alert.alert('Cannot cancel leave', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRequestComp() {
    if (!isValidIsoDate(coDate)) {
      Alert.alert('Invalid date', 'Enter worked date as YYYY-MM-DD.');
      return;
    }
    const hrs = Number(coHrs);
    if (!Number.isFinite(hrs) || hrs <= 0 || hrs > 24) {
      Alert.alert('Invalid hours', 'Hours worked must be between 1 and 24.');
      return;
    }
    if (!coWhy.trim()) {
      Alert.alert('Reason needed', 'Describe the work done.');
      return;
    }
    setBusyAction(true);
    try {
      const attachmentIds: string[] = [];
      if (coDraftFile) {
        const uploaded = await uploadLeaveProofFile({
          ...coDraftFile,
          purpose: 'comp-off',
        });
        attachmentIds.push(uploaded.id);
      }
      await createCompOffClaim({
        workedDate: coDate,
        hoursWorked: Number(coHrs) || 8,
        reason: coWhy.trim(),
        ...(attachmentIds.length ? { attachmentIds } : {}),
      });
      await invalidateLeaveWorkspace();
      setShowCompModal(false);
      setCoWhy('');
      setCoDraftFile(null);
      Alert.alert('Comp-off requested', 'Claim submitted for Manager approval.');
    } catch (e) {
      Alert.alert('Could not submit claim', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyAction(false);
    }
  }

  const openLeavePolicy = openLeave
    ? policies.find(p => p.leaveTypeId === openLeave.leaveTypeId)
    : undefined;
  const appealEligibility = openLeave
    ? getLeaveAppealEligibility(openLeave, myEmpId, todayIso, openLeavePolicy)
    : { canAppeal: false };
  const openJourney = useMemo(
    () => (openLeave ? buildApprovalJourney(openLeave, employees) : []),
    [openLeave, employees],
  );
  const openCommentItems = useMemo(
    () => mapServerCommentsToV101(commentsQuery.data?.data || [], employees),
    [commentsQuery.data, employees],
  );

  const trackedBalanceCards = useMemo(() => {
    return leaveTypes
      .map(t => {
        const bal = myBalances.find(b => b.leaveTypeId === t.id);
        return {
          id: t.id,
          label: t.name || t.code || 'Leave',
          tracked: t.balanceTracked !== false,
          remaining: bal ? bal.remaining : 0,
          used: bal ? bal.used : 0,
          credit: bal ? bal.credit : 0,
        };
      })
      .filter(b => b.tracked || b.credit > 0 || /compoff/i.test(b.label))
      .slice(0, 4);
  }, [leaveTypes, myBalances]);

  const approverNamesFor = (employeeId: string) => {
    const ids = resolveApproverRecipients(employeeId, employees);
    return ids.length ? ids.slice(0, 2).map(id => resolveEmployeeName(id, employees)).join(', ') : 'Manager / Admin';
  };

  return (
    <View style={styles.screen}>
      <V101Header title={isManager ? 'Leave requests' : 'My leaves'} showBack onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={leavesQuery.isRefetching || balancesQuery.isRefetching || compOffQuery.isRefetching}
            onRefresh={() => void invalidateLeaveWorkspace()}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={['More', isManager ? 'Leave requests' : 'My leaves']} />
        <Text style={[styles.sub, { marginBottom: 8 }]}>
          {sectionTab === 'comp'
            ? 'Work a week-off or holiday and claim comp-off here · 4.5 h or more = 1 day, less = half a day.'
            : isManager
            ? 'Review team leave requests & appeals, or apply for leave.'
            : 'Apply for leave, track manager decisions & appeal rejected requests.'}
        </Text>

        <SegmentedTabs<'leaves' | 'comp'>
          value={sectionTab}
          onChange={setSectionTab}
          options={[
            { key: 'leaves', label: 'Leave requests' },
            {
              key: 'comp',
              label: 'Comp-off',
              badge: allCompOffs.filter(c => c.status === 'Pending').length,
            },
          ]}
        />

        {leavesQuery.isPending ? (
          <V101Card style={{ marginTop: 12, alignItems: 'center' }}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={[styles.sub, { marginTop: 8 }]}>Loading live leave requests & balances…</Text>
          </V101Card>
        ) : sectionTab === 'leaves' ? (
          <View style={{ marginTop: 10 }}>
            {/* Balance Tiles (own entitlement/remaining) */}
            {trackedBalanceCards.length > 0 ? (
              <View style={styles.balRow}>
                {trackedBalanceCards.map(b => (
                  <View key={b.id} style={styles.balTile}>
                    <Text style={styles.balNum}>{b.remaining}</Text>
                    <Text style={styles.balLab} numberOfLines={1}>{`${b.label} left`}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {!isManager ? (
              <PrimaryButton
                icon="plus"
                label="Apply leave"
                onPress={() => openApplyModal()}
                style={{ marginBottom: 12 }}
              />
            ) : (
              <>
                {appealedCount > 0 ? (
                  <Pressable onPress={() => { setOnlyMine(false); setStatusFilter('Appealed'); }}>
                    <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                      <Text style={[styles.name, { color: Colors.violet }]}>
                        {`${appealedCount} appeal${appealedCount > 1 ? 's' : ''} waiting for your review ›`}
                      </Text>
                    </V101Card>
                  </Pressable>
                ) : null}
                {pendingCount > 0 ? (
                  <Pressable onPress={() => { setOnlyMine(false); setStatusFilter('Pending'); }}>
                    <V101Card accentLeft={Colors.amber} style={{ backgroundColor: Colors.goldSoft }}>
                      <Text style={[styles.name, { color: Colors.amber }]}>
                        {`${pendingCount} leave request${pendingCount > 1 ? 's' : ''} waiting for decision ›`}
                      </Text>
                    </V101Card>
                  </Pressable>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                  <FilterChip label="Team & own" active={!onlyMine} onPress={() => setOnlyMine(false)} />
                  <FilterChip label="My leaves" active={onlyMine} onPress={() => setOnlyMine(true)} />
                </View>
              </>
            )}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {(['All', 'Pending', 'Appealed', 'Rejected', 'Approved', 'Re-approved', 'Cancelled'] as LeaveFilter[]).map(st => (
                <FilterChip
                  key={st}
                  label={st}
                  active={statusFilter === st}
                  onPress={() => setStatusFilter(st)}
                />
              ))}
            </ScrollView>

            <View style={{ marginBottom: 6 }}>
              <SearchBar value={leaveQuery} onChangeText={setLeaveQuery} placeholder="Search member, leave type or reason…" />
            </View>

            <SectionLabel>{`${visibleLeaves.length} request${visibleLeaves.length === 1 ? '' : 's'}`}</SectionLabel>

            {!visibleLeaves.length ? (
              <V101Card>
                <Text style={styles.sub}>No leave requests match this filter.</Text>
              </V101Card>
            ) : (
              visibleLeaves.map(l => {
                const who = resolveEmployeeName(l.employeeId, employees, 'Team member');
                const ty = getTypeName(l.leaveTypeId);
                const isMine = l.employeeId === myEmpId;
                const elig = getLeaveAppealEligibility(l, myEmpId, todayIso);
                return (
                  <Pressable
                    key={l.id}
                    onPress={() => {
                      setDecisionNote('');
                      setOpenLeaveId(l.id);
                    }}
                  >
                    <V101Card>
                      <View style={styles.rowBetween}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <AvatarCircle name={who} size={32} color={Colors.primary} />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.name}>{isManager ? who : `${ty} Leave`}</Text>
                            <Text style={styles.sub}>
                              {`${isManager ? `${ty} · ` : ''}${formatDM(l.fromDate)}${l.toDate !== l.fromDate ? ` – ${formatDM(l.toDate)}` : ''} · ${l.days} d${l.halfDay ? ` (${l.halfDaySession || 'Half day'})` : ''}`}
                            </Text>
                          </View>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 4 }}>
                          <TagPill label={l.status} tone={toneForStage(l.status)} />
                          {elig.canAppeal && isMine ? (
                            <Text style={{ fontFamily: FontFamily.bold, fontSize: 10.5, color: Colors.violet }}>Appeal ›</Text>
                          ) : l.status === 'Appealed' && isManager && !isMine ? (
                            <Text style={{ fontFamily: FontFamily.bold, fontSize: 10.5, color: Colors.violet }}>Review ›</Text>
                          ) : null}
                        </View>
                      </View>
                      <Text style={styles.reasonItalic}>{l.reason}</Text>
                    </V101Card>
                  </Pressable>
                );
              })
            )}
          </View>
        ) : (
          /* ── COMP-OFF TAB ────────────────────────────────────────────────── */
          <View style={{ marginTop: 10 }}>
            <PrimaryButton
              icon="plus"
              variant="outline"
              label="Request comp-off"
              onPress={() => setShowCompModal(true)}
              style={{ marginBottom: 10 }}
            />
            {!allCompOffs.length ? (
              <V101Card>
                <Text style={styles.sub}>No comp-off claims yet.</Text>
              </V101Card>
            ) : (
              allCompOffs.map(c => {
                const who = resolveEmployeeName(c.employeeId, employees, 'Team member');
                const isMine = c.employeeId === myEmpId;
                const defaultCredits = Number(c.hoursWorked || 8) >= 4.5 ? 1 : 0.5;
                return (
                  <V101Card key={c.id}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.name}>
                        {`${who} · ${formatDM(c.workedDate)}${c.hoursWorked ? ` (${c.hoursWorked}h)` : ''}`}
                      </Text>
                      <TagPill label={c.status} tone={toneForStage(c.status)} />
                    </View>
                    <Text style={styles.sub}>{c.reason}</Text>
                    {c.creditDays ? (
                      <Text style={[styles.sub, { color: Colors.primary }]}>{`Credited: ${c.creditDays} day`}</Text>
                    ) : null}
                    {isManager && !isMine && c.status === 'Pending' ? (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                        <PrimaryButton
                          small
                          label={`Approve (${defaultCredits}d)`}
                          disabled={busyAction}
                          onPress={() => {
                            void (async () => {
                              setBusyAction(true);
                              try {
                                await approveCompOffClaim(c.id, c.version, defaultCredits, 'Approved');
                                await invalidateLeaveWorkspace();
                                Alert.alert('Approved', `Credited ${defaultCredits} day comp-off.`);
                              } catch (e) {
                                Alert.alert('Error', e instanceof Error ? e.message : 'Unable to approve.');
                              } finally {
                                setBusyAction(false);
                              }
                            })();
                          }}
                          style={{ flex: 1 }}
                        />
                        <PrimaryButton
                          small
                          variant="danger"
                          label="Reject"
                          disabled={busyAction}
                          onPress={() => {
                            setCompRejectClaimId({ id: c.id, version: c.version });
                            setCompRejectReason('');
                          }}
                          style={{ flex: 1 }}
                        />
                      </View>
                    ) : null}
                  </V101Card>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {isManager && sectionTab === 'leaves' ? (
        <FloatingFab label="Apply" onPress={() => openApplyModal()} />
      ) : null}

      {/* Leave Detail Modal */}
      <Modal visible={!!openLeave} animationType="slide" onRequestClose={() => setOpenLeaveId(null)}>
        {openLeave ? (
          <View style={styles.screen}>
            <V101Header title="Leave" showBack onBack={() => setOpenLeaveId(null)} />
            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
              {(() => {
                const who = resolveEmployeeName(openLeave.employeeId, employees, 'Team member');
                const ty = getTypeName(openLeave.leaveTypeId);
                const isMine = openLeave.employeeId === myEmpId;
                const canDecide = isManager && (!isMine || roleKey === 'ADMIN');
                const canEditPending = isMine && openLeave.status === 'Pending';
                const canCancel =
                  (isMine || isManager) &&
                  (['Pending', 'Appealed'].includes(openLeave.status) ||
                    (['Approved', 'Re-approved'].includes(openLeave.status) && openLeave.fromDate > todayIso));

                return (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                      <AvatarCircle name={who} size={44} color={Colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.modalTitle}>{who}</Text>
                        <Text style={styles.sub}>
                          {`${ty} Leave · ${formatDM(openLeave.fromDate)}${openLeave.toDate !== openLeave.fromDate ? ` – ${formatDM(openLeave.toDate)}` : ''} · ${openLeave.days} d`}
                        </Text>
                      </View>
                      <TagPill label={openLeave.status} tone={toneForStage(openLeave.status)} />
                    </View>

                    {/* Manager Pending Decision */}
                    {openLeave.status === 'Pending' && canDecide ? (
                      <V101Card highlight>
                        <Text style={styles.name}>Waiting for your decision</Text>
                        <TextInput
                          style={[styles.input, { marginTop: 8 }]}
                          value={decisionNote}
                          onChangeText={setDecisionNote}
                          placeholder="Note (required if rejecting)"
                          placeholderTextColor={Colors.textLight}
                        />
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                          <PrimaryButton
                            small
                            icon="check"
                            label={busyAction ? 'Saving…' : 'Approve'}
                            disabled={busyAction}
                            onPress={() => void handleManagerDecision(openLeave, 'approve')}
                            style={{ flex: 1 }}
                          />
                          <PrimaryButton
                            small
                            variant="danger"
                            icon="x"
                            label="Reject"
                            disabled={busyAction}
                            onPress={() => void handleManagerDecision(openLeave, 'reject')}
                            style={{ flex: 1 }}
                          />
                        </View>
                      </V101Card>
                    ) : null}

                    {/* Manager Appealed Decision */}
                    {openLeave.status === 'Appealed' && canDecide ? (
                      <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                        <Text style={[styles.name, { color: Colors.violet }]}>{`${who} has appealed`}</Text>
                        {openLeave.appealReason ? (
                          <Text style={[styles.reasonItalic, { marginTop: 4 }]}>{`“${openLeave.appealReason}”`}</Text>
                        ) : null}
                        <TextInput
                          style={[styles.input, { marginTop: 8, backgroundColor: '#FFF' }]}
                          value={decisionNote}
                          onChangeText={setDecisionNote}
                          placeholder={`Decision note for ${who} (optional)`}
                          placeholderTextColor={Colors.textLight}
                        />
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                          <PrimaryButton
                            small
                            icon="check"
                            label={busyAction ? 'Saving…' : 'Re-approve leave'}
                            disabled={busyAction}
                            onPress={() => void handleManagerDecision(openLeave, 'reapprove')}
                            style={{ flex: 1 }}
                          />
                          <PrimaryButton
                            small
                            variant="outline"
                            label="Keep rejected"
                            disabled={busyAction}
                            onPress={() => void handleManagerDecision(openLeave, 'keep-rejection')}
                            style={{ flex: 1 }}
                          />
                        </View>
                      </V101Card>
                    ) : null}

                    {/* Member Appeal CTA (or window notice) */}
                    {openLeave.status === 'Rejected' && isMine ? (
                      appealEligibility.canAppeal ? (
                        <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                          <Text style={[styles.name, { color: Colors.violet }]}>Not happy with this decision?</Text>
                          <Text style={styles.sub}>
                            {`You can appeal once with proof or handover details${appealEligibility.deadline ? ` before ${formatDM(appealEligibility.deadline)}` : ''}.`}
                          </Text>
                          <PrimaryButton
                            small
                            label="Appeal this decision"
                            onPress={() => {
                              setAppealMsg('');
                              setAppealDraftFile(null);
                              setShowAppealModal(true);
                            }}
                            style={{ marginTop: 8 }}
                          />
                        </V101Card>
                      ) : appealEligibility.reason ? (
                        <V101Card>
                          <Text style={styles.sub}>{appealEligibility.reason}</Text>
                        </V101Card>
                      ) : null
                    ) : null}

                    {/* Edit / Cancel controls */}
                    {canEditPending || canCancel ? (
                      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                        {canEditPending ? (
                          <PrimaryButton
                            small
                            variant="outline"
                            icon="edit-2"
                            label="Edit request"
                            onPress={() => openApplyModal(openLeave)}
                            style={{ flex: 1 }}
                          />
                        ) : null}
                        {canCancel ? (
                          <PrimaryButton
                            small
                            variant="danger"
                            icon="x-circle"
                            label="Cancel request"
                            disabled={busyAction}
                            onPress={() =>
                              Alert.alert('Cancel leave?', 'This withdraws the leave request.', [
                                { text: 'Keep', style: 'cancel' },
                                { text: 'Cancel leave', style: 'destructive', onPress: () => void handleCancelLeave(openLeave) },
                              ])
                            }
                            style={{ flex: 1 }}
                          />
                        ) : null}
                      </View>
                    ) : null}

                    {/* Supporting Attachments */}
                    {openLeave.attachmentIds?.length ? (
                      <V101Card>
                        <SectionLabel>Supporting proof & attachments</SectionLabel>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                          {(attachmentsQuery.data || openLeave.attachmentIds.map(id => ({ id, originalName: 'Attachment' }))).map(f => {
                            const src = getFilePreviewSource(f.id);
                            return (
                              <Pressable key={f.id} style={styles.attCard} onPress={() => setPreviewImageId(f.id)}>
                                <Image source={src} style={styles.attThumb} resizeMode="cover" />
                                <Text style={styles.attCap} numberOfLines={1}>
                                  {f.originalName || 'Proof'}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      </V101Card>
                    ) : null}

                    {/* Approval Journey */}
                    <V101Card>
                      <SectionLabel>Approval journey</SectionLabel>
                      {openJourney.map(j => {
                        const jm = JOURNEY_META[j.action] || { label: j.label, color: Colors.textMuted };
                        return (
                          <View key={j.key} style={styles.jrRow}>
                            <View style={[styles.jrDot, { backgroundColor: jm.color }]} />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.name}>{j.label}</Text>
                              <Text style={styles.sub}>{`${j.byName}${j.at ? ` · ${j.at}` : ''}`}</Text>
                              {j.note ? <Text style={styles.reasonItalic}>{`“${j.note}”`}</Text> : null}
                              {j.attachmentIds?.length ? (
                                <TagPill label={`📎 ${j.attachmentIds.length} proof file(s)`} tone="gry" style={{ marginTop: 4 }} />
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </V101Card>

                    <V101Card>
                      <KvRow label="Reason" value={openLeave.reason} />
                      <KvRow label="Dates" value={`${formatDM(openLeave.fromDate)} – ${formatDM(openLeave.toDate)} (${openLeave.days} d)`} />
                      {openLeave.halfDay ? (
                        <KvRow label="Half day session" value={openLeave.halfDaySession || 'Half day'} />
                      ) : null}
                      <KvRow label="Approvers" value={approverNamesFor(openLeave.employeeId)} last />
                    </V101Card>

                    {/* Live Comments synced via /comments */}
                    <V101CommentSection
                      comments={openCommentItems}
                      currentUser={user?.displayName || 'You'}
                      canInternal={isManager}
                      mentionPeople={employees.slice(0, 20).map(e => ({ n: e.fullName, r: e.roleCode || 'Member' }))}
                      onAddComment={(txt, opts) => {
                        void (async () => {
                          try {
                            const mentioned = extractMentionedEmployees(txt, employees, user?.id, user?.employeeId);
                            const cRes = await createComment({
                              entityType: 'leave-requests',
                              entityId: openLeave.id,
                              text: txt,
                              parentCommentId: opts?.parentId,
                              mentionedUserIds: mentioned.length ? mentioned.map(e => e.id) : undefined,
                              internal: opts?.internal,
                            });
                            void notifyCommentMentions({
                              entityType: 'leave-requests',
                              entityId: openLeave.id,
                              recordTitle: `Leave · ${resolveEmployeeName(openLeave.employeeId, employees)}`,
                              commentText: txt,
                              employees,
                              actorName: user?.displayName || 'Teammate',
                              actorUserId: user?.id,
                              actorEmployeeId: user?.employeeId,
                              commentId: cRes?.data?.id,
                            });
                            await queryClient.invalidateQueries({ queryKey: ['leave-comments', openLeave.id] });
                          } catch (err) {
                            Alert.alert('Unable to post comment', err instanceof Error ? err.message : 'Please try again.');
                          }
                        })();
                      }}
                      onToggleReaction={(commentId, emoji) => {
                        void (async () => {
                          try {
                            const raw = (commentsQuery.data?.data || []).find(c => c.id === commentId);
                            const hasMine = raw?.reactions?.some(r => r.code === emoji && r.createdBy === user?.id);
                            if (hasMine) await removeCommentReaction(commentId, emoji);
                            else await addCommentReaction(commentId, emoji);
                            await queryClient.invalidateQueries({ queryKey: ['leave-comments', openLeave.id] });
                          } catch {}
                        })();
                      }}
                    />
                  </>
                );
              })()}
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Apply / Edit Leave Modal */}
      <Modal visible={showNewModal} animationType="slide" onRequestClose={() => setShowNewModal(false)}>
        <View style={styles.screen}>
          <V101Header
            title={editingLeave ? 'Edit leave request' : 'Apply leave'}
            showBack
            showBell
            showAvatar
            onBack={() => setShowNewModal(false)}
          />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <BreadcrumbBar parts={['leaves', editingLeave ? 'Edit leave' : 'Apply leave']} />

            {isManager && !editingLeave ? (
              <>
                <Text style={styles.label}>Applicant</Text>
                <Pressable style={styles.pickerBtn} onPress={() => setNlEmpPickerOpen(true)}>
                  <Text style={styles.name}>{resolveEmployeeName(nlEmployeeId || myEmpId, employees, user?.displayName || 'Self')}</Text>
                  <Feather name="chevron-down" size={16} color={Colors.textMuted} />
                </Pressable>
              </>
            ) : null}

            {lookupsQuery.isLoading && leaveTypes.length === 0 ? (
              <Text style={[styles.sub, { marginBottom: 10 }]}>Loading leave types…</Text>
            ) : leaveTypes.length === 0 ? (
              <Pressable
                style={[styles.pickerBtn, { marginBottom: 10 }]}
                onPress={() => void lookupsQuery.refetch()}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.sub}>No leave types loaded — tap to retry</Text>
                  {lookups?.leaveTypesDiagnostic ? (
                    <Text style={[styles.sub, { fontSize: 10.5, marginTop: 2 }]} numberOfLines={2}>
                      {lookups.leaveTypesDiagnostic}
                    </Text>
                  ) : null}
                </View>
                <Feather name="refresh-cw" size={14} color={Colors.primary} />
              </Pressable>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.chipRow, { marginTop: 2, marginBottom: 12 }]}
              >
                {leaveTypes.map(ty => {
                  const active = nlTypeId === ty.id;
                  return (
                    <Pressable
                      key={ty.id}
                      style={[styles.applyTypePill, active && styles.applyTypePillActive]}
                      onPress={() => setNlTypeId(ty.id)}
                    >
                      <Text style={[styles.applyTypeTxt, active && styles.applyTypeTxtActive]}>
                        {ty.name || ty.code || 'Leave'}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.applyFieldLbl}>FROM</Text>
                <View style={styles.dateFieldBox}>
                  <TextInput
                    style={styles.dateFieldInput}
                    value={nlFrom}
                    onChangeText={val => {
                      setNlFrom(val);
                      if (nlHalfDay) setNlTo(val);
                    }}
                    placeholder="YYYY-MM-DD"
                  />
                  <Feather name="calendar" size={14} color={Colors.textMuted} />
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.applyFieldLbl}>TO</Text>
                <View style={styles.dateFieldBox}>
                  <TextInput
                    style={styles.dateFieldInput}
                    value={nlTo}
                    onChangeText={setNlTo}
                    editable={!nlHalfDay}
                    placeholder="YYYY-MM-DD"
                  />
                  <Feather name="calendar" size={14} color={Colors.textMuted} />
                </View>
              </View>
            </View>

            {(() => {
              const selectedType = leaveTypes.find(t => t.id === nlTypeId);
              const selectedBal = myBalances.find(b => b.leaveTypeId === nlTypeId);
              const approverLabel =
                resolveApproverRecipients(nlEmployeeId || myEmpId, employees)
                  .slice(0, 2)
                  .map(id => resolveEmployeeName(id, employees, 'Manager'))
                  .join(', ') || 'Manager';
              const balanceText =
                selectedType?.balanceTracked === false
                  ? 'Not tracked'
                  : selectedBal
                  ? `${selectedBal.remaining} left`
                  : '—';
              return (
                <V101Card style={{ marginTop: 12 }}>
                  <KvRow label="Working days" value={estimatedDays} mono />
                  <KvRow label="Balance" value={balanceText} />
                  <KvRow label="Approver" value={approverLabel} last />
                </V101Card>
              );
            })()}

            <View style={[styles.rowBetween, { marginTop: 4, marginBottom: 4 }]}>
              <Text style={styles.label}>Half day (0.5 d)</Text>
              <Switch
                value={nlHalfDay}
                onValueChange={val => {
                  setNlHalfDay(val);
                  if (val) setNlTo(nlFrom);
                }}
                trackColor={{ false: Colors.border, true: Colors.primarySoft }}
                thumbColor={nlHalfDay ? Colors.primary : '#FFF'}
              />
            </View>

            {nlHalfDay ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, marginBottom: 6 }}>
                {(['Morning', 'Afternoon'] as const).map(ses => (
                  <FilterChip key={ses} label={ses} active={nlHalfSession === ses} onPress={() => setNlHalfSession(ses)} />
                ))}
              </View>
            ) : null}

            <Text style={styles.applyFieldLbl}>REASON</Text>
            <TextInput
              style={styles.applyReasonInput}
              value={nlWhy}
              onChangeText={setNlWhy}
              placeholder="Your approver sees this"
              placeholderTextColor={Colors.textLight}
              multiline
            />

            {!editingLeave ? (
              <>
                <Text style={styles.applyFieldLbl}>DOCUMENT (OPTIONAL)</Text>
                <Pressable
                  style={styles.attachOutlineBtn}
                  onPress={() =>
                    Alert.alert('Attach supporting proof', 'Choose a source', [
                      {
                        text: 'Camera',
                        onPress: () => void pickPhotoAsset('camera').then(a => { if (a) setNlDraftFile(a); }),
                      },
                      {
                        text: 'Photo library',
                        onPress: () => void pickPhotoAsset('library').then(a => { if (a) setNlDraftFile(a); }),
                      },
                      ...(nlDraftFile ? [{ text: 'Remove file', style: 'destructive' as const, onPress: () => setNlDraftFile(null) }] : []),
                      { text: 'Cancel', style: 'cancel' },
                    ])
                  }
                >
                  <Feather name="paperclip" size={14} color={Colors.primaryDark} />
                  <Text style={styles.attachOutlineTxt} numberOfLines={1}>
                    {nlDraftFile ? `Attached: ${nlDraftFile.name}` : 'Attach a photo or PDF'}
                  </Text>
                </Pressable>
              </>
            ) : null}

            <PrimaryButton
              icon="send"
              label={busyAction ? 'Saving…' : editingLeave ? 'Save changes' : 'Send for approval'}
              disabled={busyAction}
              onPress={() => void handleSaveLeave()}
              style={{ marginTop: 12 }}
            />
          </ScrollView>
        </View>
      </Modal>

      <PickerSheet
        visible={nlEmpPickerOpen}
        title="Select employee"
        selected={nlEmployeeId}
        options={employees.filter(e => e.active !== false).map(e => ({ value: e.id, label: e.fullName }))}
        onSelect={setNlEmployeeId}
        onClose={() => setNlEmpPickerOpen(false)}
      />

      {/* Appeal Modal */}
      <Modal visible={showAppealModal} animationType="slide" onRequestClose={() => setShowAppealModal(false)}>
        <View style={styles.screen}>
          <V101Header title="Appeal" showBack onBack={() => setShowAppealModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalTitle}>Appeal the rejection</Text>
            <Text style={styles.sub}>
              {openLeave ? `${getTypeName(openLeave.leaveTypeId)} · ${formatDM(openLeave.fromDate)}` : ''}
            </Text>
            <Text style={styles.label}>Why should it be approved? *</Text>
            <TextInput
              style={[styles.input, { minHeight: 100, textAlignVertical: 'top' }]}
              value={appealMsg}
              onChangeText={setAppealMsg}
              placeholder="e.g. Swapped site visit with teammate; handover confirmed."
              multiline
            />

            <Text style={styles.label}>Supporting proof (optional photo)</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton
                small
                variant="outline"
                icon="camera"
                label="Camera"
                onPress={() => void pickPhotoAsset('camera').then(a => { if (a) setAppealDraftFile(a); })}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                small
                variant="outline"
                icon="image"
                label="Gallery"
                onPress={() => void pickPhotoAsset('library').then(a => { if (a) setAppealDraftFile(a); })}
                style={{ flex: 1 }}
              />
            </View>
            {appealDraftFile ? (
              <V101Card style={{ marginTop: 8 }}>
                <Text style={styles.name}>{`Selected: ${appealDraftFile.name}`}</Text>
                <Image source={{ uri: appealDraftFile.uri }} style={styles.proofPreview} resizeMode="cover" />
              </V101Card>
            ) : null}

            <PrimaryButton
              icon="send"
              label={busyAction ? 'Submitting…' : 'Submit appeal'}
              disabled={busyAction}
              onPress={() => void handleSubmitAppeal()}
              style={{ marginTop: 14 }}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* Comp-Off Modal */}
      <Modal visible={showCompModal} animationType="slide" onRequestClose={() => setShowCompModal(false)}>
        <View style={styles.screen}>
          <V101Header title="Request comp-off" showBack onBack={() => setShowCompModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Worked date (Sunday / Holiday · YYYY-MM-DD) *</Text>
            <TextInput style={styles.input} value={coDate} onChangeText={setCoDate} />
            <Text style={styles.label}>Hours worked *</Text>
            <TextInput style={styles.input} value={coHrs} onChangeText={setCoHrs} keyboardType="numeric" />
            <Text style={styles.label}>Work details *</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              value={coWhy}
              onChangeText={setCoWhy}
              placeholder="Site commissioning / emergency customer support"
              multiline
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <PrimaryButton
                small
                variant="outline"
                icon="camera"
                label={coDraftFile ? `Photo: ${coDraftFile.name}` : 'Add proof photo'}
                onPress={() => void pickPhotoAsset('library').then(a => { if (a) setCoDraftFile(a); })}
                style={{ flex: 1 }}
              />
            </View>
            <PrimaryButton
              icon="send"
              label={busyAction ? 'Submitting…' : 'Submit request'}
              disabled={busyAction}
              onPress={() => void handleRequestComp()}
              style={{ marginTop: 12 }}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* Comp-off Reject Reason Modal */}
      <Modal visible={!!compRejectClaimId} transparent animationType="slide" onRequestClose={() => setCompRejectClaimId(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setCompRejectClaimId(null)}>
          <Pressable style={styles.modalSheet} onPress={e => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Reject comp-off claim</Text>
            <Text style={styles.label}>Reason *</Text>
            <TextInput
              style={styles.input}
              value={compRejectReason}
              onChangeText={setCompRejectReason}
              placeholder="Enter rejection reason"
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <PrimaryButton label="Cancel" variant="outline" onPress={() => setCompRejectClaimId(null)} style={{ flex: 1 }} />
              <PrimaryButton
                variant="danger"
                label={busyAction ? 'Rejecting…' : 'Reject'}
                disabled={busyAction}
                onPress={() => {
                  if (!compRejectClaimId || !compRejectReason.trim()) {
                    Alert.alert('Reason required', 'Enter a rejection reason.');
                    return;
                  }
                  void (async () => {
                    setBusyAction(true);
                    try {
                      await rejectCompOffClaim(compRejectClaimId.id, compRejectClaimId.version, compRejectReason.trim());
                      await invalidateLeaveWorkspace();
                      setCompRejectClaimId(null);
                    } catch (e) {
                      Alert.alert('Error', e instanceof Error ? e.message : 'Unable to reject.');
                    } finally {
                      setBusyAction(false);
                    }
                  })();
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Image Proof Lightbox */}
      <Modal visible={!!previewImageId} transparent animationType="fade" onRequestClose={() => setPreviewImageId(null)}>
        <Pressable style={styles.lightbox} onPress={() => setPreviewImageId(null)}>
          {previewImageId ? (
            <Image source={getFilePreviewSource(previewImageId)} style={styles.lightboxImg} resizeMode="contain" />
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

// ─── Preview Leaves Screen (`__DEV__ && isPreview`) ───────────────────────────

function PreviewLeavesScreen() {
  const routeParams = useLocalSearchParams<{ apply?: string }>();
  const user = useAuthStore(s => s.user);
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');
  const me = personForRole(user?.role.key);

  const {
    today,
    leaves,
    compOffs,
    applyLeave,
    decideLeave,
    appealLeave,
    requestCompOff,
    decideCompOff,
    addLeaveComment,
    toggleCommentReaction,
  } = useV101Store();

  const [sectionTab, setSectionTab] = useState<'leaves' | 'comp'>('leaves');
  const [statusFilter, setStatusFilter] = useState<LeaveFilter>('All');
  const [openLeaveId, setOpenLeaveId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(routeParams.apply === '1');
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [showCompModal, setShowCompModal] = useState(false);

  const [decisionNote, setDecisionNote] = useState('');
  const [appealMsg, setAppealMsg] = useState('');
  const [appealFile, setAppealFile] = useState<string | undefined>(undefined);

  const [nlType, setNlType] = useState<V101Leave['ty']>('Casual');
  const [nlFrom, setNlFrom] = useState(addDaysISO(today, 4));
  const [nlTo, setNlTo] = useState(addDaysISO(today, 4));
  const [nlDays, setNlDays] = useState('1');
  const [nlWhy, setNlWhy] = useState('');

  const [coDate, setCoDate] = useState('2026-11-29');
  const [coHrs, setCoHrs] = useState('8');
  const [coWhy, setCoWhy] = useState('');

  const openLeave = useMemo(() => leaves.find(l => l.id === openLeaveId) || null, [leaves, openLeaveId]);

  const myBalances = useMemo(() => {
    const used = (ty: V101Leave['ty']) =>
      leaves
        .filter(l => l.who === me.n && l.ty === ty && (l.st === 'Approved' || l.st === 'Re-approved'))
        .reduce((s, l) => s + l.days, 0);
    return [
      { ty: 'Casual', left: Math.max(0, LEAVE_LIMITS.Casual - used('Casual')) },
      { ty: 'Sick', left: Math.max(0, LEAVE_LIMITS.Sick - used('Sick')) },
      { ty: 'Earned', left: Math.max(0, LEAVE_LIMITS.Earned - used('Earned')) },
      { ty: 'WFH', left: Math.max(0, LEAVE_LIMITS.WFH - used('WFH')) },
    ];
  }, [leaves, me.n]);

  const appealedCount = useMemo(() => leaves.filter(l => l.st === 'Appealed').length, [leaves]);

  const visibleLeaves = useMemo(() => {
    const base = isManager ? leaves : leaves.filter(l => l.who === me.n);
    return statusFilter === 'All' ? base : base.filter(l => l.st === statusFilter);
  }, [isManager, leaves, me.n, statusFilter]);

  const handleApplyLeave = () => {
    const dateErr = validateDateRange(nlFrom, nlTo);
    if (dateErr) {
      Alert.alert('Invalid dates', dateErr);
      return;
    }
    const days = parseInt(nlDays, 10);
    if (!Number.isFinite(days) || days <= 0) {
      Alert.alert('Invalid days', 'Working days must be at least 1.');
      return;
    }
    if (!nlWhy.trim()) {
      Alert.alert('Reason needed', 'Please write a short reason for your approver.');
      return;
    }
    const created = applyLeave({ who: me.n, ty: nlType, a: nlFrom, b: nlTo, days, why: nlWhy.trim() });
    setShowNewModal(false);
    setNlWhy('');
    setOpenLeaveId(created.id);
    Alert.alert('Submitted', `Leave ${created.id} sent to ${created.ap} for approval.`);
  };

  const handleSubmitAppeal = () => {
    if (!openLeave || !appealMsg.trim()) {
      Alert.alert('Appeal reason needed', 'Explain why the request should be reconsidered.');
      return;
    }
    appealLeave(openLeave.id, me.n, appealMsg.trim(), appealFile);
    setShowAppealModal(false);
    setAppealMsg('');
    setAppealFile(undefined);
    Alert.alert('Appeal submitted', `${openLeave.ap} and admins have been notified.`);
  };

  const handleRequestComp = () => {
    if (!isValidIsoDate(coDate)) {
      Alert.alert('Invalid date', 'Enter worked date as YYYY-MM-DD.');
      return;
    }
    const hrs = Number(coHrs);
    if (!Number.isFinite(hrs) || hrs <= 0 || hrs > 24) {
      Alert.alert('Invalid hours', 'Hours worked must be between 1 and 24.');
      return;
    }
    if (!coWhy.trim()) {
      Alert.alert('Reason needed', 'Describe the Sunday/holiday work done.');
      return;
    }
    const c = requestCompOff({ who: me.n, date: coDate, hrs, why: coWhy.trim() });
    setShowCompModal(false);
    setCoWhy('');
    Alert.alert('Comp-off requested', `${c.id} sent for approval.`);
  };

  return (
    <View style={styles.screen}>
      <V101Header title={isManager ? 'Leave requests' : 'My leaves'} showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', isManager ? 'Leave requests (Preview)' : 'My leaves (Preview)']} />

        <SegmentedTabs<'leaves' | 'comp'>
          value={sectionTab}
          onChange={setSectionTab}
          options={[
            { key: 'leaves', label: 'Leave requests' },
            { key: 'comp', label: 'Comp-off', badge: compOffs.filter(c => c.st === 'Pending').length },
          ]}
        />

        {sectionTab === 'leaves' ? (
          <View style={{ marginTop: 10 }}>
            {!isManager ? (
              <>
                <View style={styles.balRow}>
                  {myBalances.map(b => (
                    <View key={b.ty} style={styles.balTile}>
                      <Text style={styles.balNum}>{b.left}</Text>
                      <Text style={styles.balLab}>{`${b.ty} left`}</Text>
                    </View>
                  ))}
                </View>
                <PrimaryButton icon="plus" label="Apply leave" onPress={() => setShowNewModal(true)} style={{ marginBottom: 12 }} />
              </>
            ) : (
              <>
                {appealedCount > 0 ? (
                  <Pressable onPress={() => setStatusFilter('Appealed')}>
                    <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                      <Text style={[styles.name, { color: Colors.violet }]}>
                        {`${appealedCount} appeal${appealedCount > 1 ? 's' : ''} waiting for your review ›`}
                      </Text>
                    </V101Card>
                  </Pressable>
                ) : null}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {(['All', 'Pending', 'Appealed', 'Rejected', 'Approved', 'Re-approved'] as LeaveFilter[]).map(st => (
                    <FilterChip key={st} label={st} active={statusFilter === st} onPress={() => setStatusFilter(st)} />
                  ))}
                </ScrollView>
              </>
            )}

            <SectionLabel>{isManager ? `${visibleLeaves.length} requests` : 'My requests'}</SectionLabel>

            {visibleLeaves.map(l => (
              <Pressable key={l.id} onPress={() => { setDecisionNote(''); setOpenLeaveId(l.id); }}>
                <V101Card>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <AvatarCircle name={l.who} size={32} color={Colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{isManager ? l.who : `${l.ty} Leave`}</Text>
                        <Text style={styles.sub}>
                          {`${isManager ? `${l.ty} · ` : ''}${formatDM(l.a)}${l.b !== l.a ? ` – ${formatDM(l.b)}` : ''} · ${l.days} d`}
                        </Text>
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <TagPill label={l.st} tone={toneForStage(l.st)} />
                      {l.st === 'Rejected' && !l.appeal && l.who === me.n ? (
                        <Text style={{ fontFamily: FontFamily.bold, fontSize: 10.5, color: Colors.violet }}>Appeal ›</Text>
                      ) : l.st === 'Appealed' && isManager ? (
                        <Text style={{ fontFamily: FontFamily.bold, fontSize: 10.5, color: Colors.violet }}>Review ›</Text>
                      ) : null}
                    </View>
                  </View>
                  <Text style={styles.reasonItalic}>{l.why}</Text>
                </V101Card>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={{ marginTop: 10 }}>
            <PrimaryButton icon="plus" variant="outline" label="Request comp-off" onPress={() => setShowCompModal(true)} style={{ marginBottom: 10 }} />
            {compOffs.map(c => (
              <V101Card key={c.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.name}>{`${c.who} · ${formatDM(c.date)} (${c.hrs}h)`}</Text>
                  <TagPill label={c.st} tone={toneForStage(c.st)} />
                </View>
                <Text style={styles.sub}>{c.why}</Text>
                {isManager && c.st === 'Pending' ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <PrimaryButton small label="Approve" onPress={() => decideCompOff(c.id, 'Approved', me.n)} style={{ flex: 1 }} />
                    <PrimaryButton small variant="danger" label="Reject" onPress={() => decideCompOff(c.id, 'Rejected', me.n)} style={{ flex: 1 }} />
                  </View>
                ) : null}
              </V101Card>
            ))}
          </View>
        )}
      </ScrollView>

      {isManager && sectionTab === 'leaves' ? <FloatingFab label="Apply" onPress={() => setShowNewModal(true)} /> : null}

      <Modal visible={!!openLeave} animationType="slide" onRequestClose={() => setOpenLeaveId(null)}>
        {openLeave ? (
          <View style={styles.screen}>
            <V101Header title="Leave" showBack onBack={() => setOpenLeaveId(null)} />
            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <AvatarCircle name={openLeave.who} size={44} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>{openLeave.who}</Text>
                  <Text style={styles.sub}>
                    {`${openLeave.ty} Leave · ${formatDM(openLeave.a)}${openLeave.b !== openLeave.a ? ` – ${formatDM(openLeave.b)}` : ''} · ${openLeave.days} d`}
                  </Text>
                </View>
                <TagPill label={openLeave.st} tone={toneForStage(openLeave.st)} />
              </View>

              {openLeave.st === 'Pending' && isManager ? (
                <V101Card highlight>
                  <Text style={styles.name}>Waiting for your decision</Text>
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    value={decisionNote}
                    onChangeText={setDecisionNote}
                    placeholder="Note (needed if you reject)"
                    placeholderTextColor={Colors.textLight}
                  />
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <PrimaryButton
                      small
                      icon="check"
                      label="Approve"
                      onPress={() => {
                        decideLeave(openLeave.id, 'Approved', me.n, decisionNote);
                        Alert.alert('Approved', `Approved ${openLeave.who}'s leave.`);
                      }}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      small
                      variant="danger"
                      icon="x"
                      label="Reject"
                      onPress={() => {
                        if (!decisionNote.trim()) {
                          Alert.alert('Note required', 'Add a rejection reason for the employee.');
                          return;
                        }
                        decideLeave(openLeave.id, 'Rejected', me.n, decisionNote.trim());
                      }}
                      style={{ flex: 1 }}
                    />
                  </View>
                </V101Card>
              ) : null}

              {openLeave.st === 'Appealed' && isManager ? (
                <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                  <Text style={[styles.name, { color: Colors.violet }]}>{`${openLeave.who} has appealed`}</Text>
                  <TextInput
                    style={[styles.input, { marginTop: 8, backgroundColor: '#FFF' }]}
                    value={decisionNote}
                    onChangeText={setDecisionNote}
                    placeholder={`Note to ${openLeave.who} (optional)`}
                    placeholderTextColor={Colors.textLight}
                  />
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <PrimaryButton small icon="check" label="Re-approve leave" onPress={() => decideLeave(openLeave.id, 'Re-approved', me.n, decisionNote)} style={{ flex: 1 }} />
                    <PrimaryButton small variant="outline" label="Keep rejected" onPress={() => decideLeave(openLeave.id, 'Rejected', me.n, decisionNote || 'Appeal reviewed · decision kept.')} style={{ flex: 1 }} />
                  </View>
                </V101Card>
              ) : null}

              {openLeave.st === 'Rejected' && !openLeave.appeal && openLeave.who === me.n ? (
                <V101Card accentLeft={Colors.violet} style={{ backgroundColor: Colors.violetSoft }}>
                  <Text style={[styles.name, { color: Colors.violet }]}>Not happy with this?</Text>
                  <Text style={styles.sub}>You can appeal once with supporting proof or handover details.</Text>
                  <PrimaryButton small label="Appeal this decision" onPress={() => setShowAppealModal(true)} style={{ marginTop: 8 }} />
                </V101Card>
              ) : null}

              <V101Card>
                <SectionLabel>Approval journey</SectionLabel>
                {openLeave.jr.map((j, idx) => {
                  const jm = JOURNEY_META[j.k] || { label: j.k, color: Colors.textMuted };
                  return (
                    <View key={idx} style={styles.jrRow}>
                      <View style={[styles.jrDot, { backgroundColor: jm.color }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{jm.label}</Text>
                        <Text style={styles.sub}>{`${j.by} · ${j.at}`}</Text>
                        {j.txt ? <Text style={styles.reasonItalic}>{`“${j.txt}”`}</Text> : null}
                        {j.file ? <TagPill label={`📎 ${j.file}`} tone="gry" style={{ marginTop: 4 }} /> : null}
                      </View>
                    </View>
                  );
                })}
              </V101Card>

              <V101Card>
                <KvRow label="Reason" value={openLeave.why} />
                <KvRow label="Applied" value={formatDM(openLeave.applied)} />
                <KvRow label="Approver" value={openLeave.ap} last />
              </V101Card>

              <V101CommentSection
                comments={openLeave.cm || []}
                currentUser={me.n}
                canInternal={isManager}
                onAddComment={(text, opts) => addLeaveComment(openLeave.id, me.n, text, opts)}
                onToggleReaction={(commentId, emoji) =>
                  toggleCommentReaction('leave', openLeave.id, commentId, emoji, me.n)
                }
              />
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      <Modal visible={showNewModal} animationType="slide" onRequestClose={() => setShowNewModal(false)}>
        <View style={styles.screen}>
          <V101Header title="Apply leave" showBack showBell showAvatar onBack={() => setShowNewModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <BreadcrumbBar parts={['leaves', 'Apply leave']} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chipRow, { marginBottom: 12 }]}>
              {PREVIEW_LEAVE_TYPES.map(ty => {
                const active = nlType === ty;
                return (
                  <Pressable
                    key={ty}
                    style={[styles.applyTypePill, active && styles.applyTypePillActive]}
                    onPress={() => setNlType(ty)}
                  >
                    <Text style={[styles.applyTypeTxt, active && styles.applyTypeTxtActive]}>
                      {ty === 'WFH' ? 'Work From Home' : ty}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.applyFieldLbl}>FROM</Text>
                <View style={styles.dateFieldBox}>
                  <TextInput style={styles.dateFieldInput} value={nlFrom} onChangeText={setNlFrom} />
                  <Feather name="calendar" size={14} color={Colors.textMuted} />
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.applyFieldLbl}>TO</Text>
                <View style={styles.dateFieldBox}>
                  <TextInput style={styles.dateFieldInput} value={nlTo} onChangeText={setNlTo} />
                  <Feather name="calendar" size={14} color={Colors.textMuted} />
                </View>
              </View>
            </View>
            <V101Card style={{ marginTop: 12 }}>
              <KvRow label="Working days" value={nlDays} mono />
              <KvRow
                label="Balance"
                value={`${myBalances.find(b => b.ty === nlType)?.left ?? 0} left`}
              />
              <KvRow label="Approver" value={me.to || 'Rajender Reddy'} last />
            </V101Card>
            <Text style={styles.applyFieldLbl}>REASON</Text>
            <TextInput
              style={styles.applyReasonInput}
              value={nlWhy}
              onChangeText={setNlWhy}
              placeholder="Your approver sees this"
              placeholderTextColor={Colors.textLight}
              multiline
            />
            <PrimaryButton icon="send" label="Send for approval" onPress={handleApplyLeave} style={{ marginTop: 12 }} />
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showAppealModal} animationType="slide" onRequestClose={() => setShowAppealModal(false)}>
        <View style={styles.screen}>
          <V101Header title="Appeal" showBack onBack={() => setShowAppealModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalTitle}>Appeal the rejection</Text>
            <Text style={styles.sub}>{openLeave ? `${openLeave.ty} Leave · ${formatDM(openLeave.a)}` : ''}</Text>
            <Text style={styles.label}>Why should it be approved? *</Text>
            <TextInput style={[styles.input, { minHeight: 100, textAlignVertical: 'top' }]} value={appealMsg} onChangeText={setAppealMsg} placeholder="e.g. Swapped site visit with Akshay; he confirmed." multiline />
            <PrimaryButton small variant="outline" icon="paperclip" label={appealFile ? `Attached: ${appealFile}` : 'Attach proof photo / PDF'} onPress={() => setAppealFile('handover_confirmation.jpg')} style={{ marginTop: 10 }} />
            <PrimaryButton icon="send" label="Submit appeal" onPress={handleSubmitAppeal} style={{ marginTop: 12 }} />
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showCompModal} animationType="slide" onRequestClose={() => setShowCompModal(false)}>
        <View style={styles.screen}>
          <V101Header title="Request comp-off" showBack onBack={() => setShowCompModal(false)} />
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Worked date (Sunday / Holiday)</Text>
            <TextInput style={styles.input} value={coDate} onChangeText={setCoDate} />
            <Text style={styles.label}>Hours worked</Text>
            <TextInput style={styles.input} value={coHrs} onChangeText={setCoHrs} keyboardType="numeric" />
            <Text style={styles.label}>Work details</Text>
            <TextInput style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]} value={coWhy} onChangeText={setCoWhy} placeholder="Site commissioning / emergency customer support" multiline />
            <PrimaryButton icon="send" label="Submit request" onPress={handleRequestComp} style={{ marginTop: 12 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 40 },
  balRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  balTile: {
    flex: 1,
    backgroundColor: Colors.creamWarm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderWarm,
    padding: 8,
    alignItems: 'center',
  },
  balNum: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.primary },
  balLab: { fontFamily: FontFamily.semibold, fontSize: 10, color: Colors.textMuted },
  chipRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  reasonItalic: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.text, fontStyle: 'italic', marginTop: 6 },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text },
  label: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.textMuted, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.text,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  jrRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: 10 },
  jrDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  attCard: {
    width: 96,
    backgroundColor: Colors.cream,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  attThumb: { width: 96, height: 72 },
  attCap: { fontFamily: FontFamily.semibold, fontSize: 10, color: Colors.textMuted, padding: 5 },
  proofPreview: { width: '100%', height: 140, borderRadius: Radius.md, marginTop: 8 },
  modalBackdrop: { flex: 1, backgroundColor: '#14201B66', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#FFF', padding: 20, paddingBottom: 34, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  lightbox: { flex: 1, backgroundColor: '#000000DD', justifyContent: 'center', alignItems: 'center', padding: 16 },
  lightboxImg: { width: '100%', height: '80%' },
  applyTypePill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9E2DC',
  },
  applyTypePillActive: {
    backgroundColor: '#E8F3ED',
    borderColor: Colors.primaryDark,
  },
  applyTypeTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 12,
    color: '#33413A',
  },
  applyTypeTxtActive: {
    color: Colors.primaryDark,
  },
  applyFieldLbl: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
    marginTop: 10,
    marginBottom: 5,
  },
  dateFieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9E2DC',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  dateFieldInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: 12.5,
    color: Colors.text,
    padding: 0,
  },
  applyReasonInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9E2DC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 74,
    textAlignVertical: 'top',
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.text,
  },
  attachOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 40,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9E2DC',
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  attachOutlineTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 12.5,
    color: Colors.primaryDark,
  },
});
