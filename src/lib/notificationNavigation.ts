import { router } from 'expo-router';
import type { PushNotificationTapPayload } from './notificationsBridge';
import { listAnnouncements } from '../services/announcements';
import { getLead, getLeadOptions, segmentForLeadTypeId } from '../services/leads';

export type NotificationNavigationTarget = PushNotificationTapPayload & {
  message?: string;
};

async function pushLeadDetailRoute(leadId: string, segmentHint?: string) {
  let seg = segmentHint;
  if (!seg) {
    try {
      const [leadRes, optionsRes] = await Promise.all([
        getLead(leadId).catch(() => null),
        getLeadOptions().catch(() => null),
      ]);
      if (leadRes?.data && optionsRes?.data) {
        seg = segmentForLeadTypeId(optionsRes.data, leadRes.data.leadTypeId);
      }
    } catch {
      // Fallback safely to industrial detail view which loads any lead by id
    }
  }
  const pathname =
    seg === 'retail'
      ? '/(app)/leads/retail/[id]'
      : seg === 'teaas'
        ? '/(app)/leads/teaas/[id]'
        : '/(app)/leads/industrial/[id]';
  router.push({ pathname, params: { id: leadId } } as never);
}

/**
 * Shared destination router used by BOTH OS push notification taps (`_layout.tsx`)
 * and in-app notification inbox cards (`notifications.tsx`).
 */
export async function openNotificationDestination(target: NotificationNavigationTarget): Promise<void> {
  const et = String(target.entityType || '').toLowerCase();
  const ei = target.entityId ? String(target.entityId) : '';
  const typeAndTitle = `${target.type ?? ''} ${target.title ?? ''} ${target.message ?? ''}`;

  if (et === 'tasks' && ei) {
    router.push({ pathname: '/(app)/task-detail', params: { id: ei } } as never);
    return;
  }

  if (et === 'leads' && ei) {
    await pushLeadDetailRoute(ei, target.segment);
    return;
  }

  if ((et === 'leave-requests' || et === 'leave') && ei) {
    router.push({ pathname: '/(app)/leaves', params: { leaveId: ei } } as never);
    return;
  }

  if (et === 'comp-off-claims') {
    router.push({ pathname: '/(app)/leaves', params: { tab: 'comp' } } as never);
    return;
  }

  if (et === 'field' || et === 'visits' || et === 'attendance') {
    router.push('/(app)/checkins' as never);
    return;
  }

  if (et === 'employees') {
    if (
      target.eventKey === 'a_late' ||
      target.eventKey === 'a_sig' ||
      target.eventKey === 'a_stop' ||
      /\b(late check-?in|no location|unplanned stop|check-?in)\b/i.test(typeAndTitle)
    ) {
      router.push('/(app)/checkins' as never);
      return;
    }
    if (/\b(reporting (timing|schedule))\b/i.test(typeAndTitle)) {
      router.push('/(app)/timings' as never);
      return;
    }
    if (ei) {
      router.push({ pathname: '/(app)/profile', params: { id: ei } } as never);
      return;
    }
  }

  if (et === 'announcements' || target.type === 'announcement') {
    router.push(
      ei
        ? ({ pathname: '/(app)/announcements', params: { announcementId: ei } } as never)
        : ('/(app)/announcements' as never),
    );
    return;
  }

  if (!ei && !et) {
    const looksNonAnnouncement = /^(leave|task|lead|attendance|comp-off|field)/i.test(
      String(target.type ?? ''),
    );
    if (!looksNonAnnouncement) {
      const targetTitle = (target.title ?? '').trim().toLowerCase();
      if (targetTitle) {
        try {
          const anns = await listAnnouncements();
          const matched = anns.find(a => a.title.trim().toLowerCase() === targetTitle);
          if (matched) {
            router.push({ pathname: '/(app)/announcements', params: { announcementId: matched.id } } as never);
            return;
          }
        } catch {
          // Non-fatal fallback
        }
      }
      if (/\bannounce(ment)?\b/i.test(typeAndTitle)) {
        router.push('/(app)/announcements' as never);
        return;
      }
    }
    if (/\b(reporting (timing|schedule))\b/i.test(typeAndTitle)) {
      router.push('/(app)/timings' as never);
      return;
    }
  }

  router.push('/(app)/notifications' as never);
}
