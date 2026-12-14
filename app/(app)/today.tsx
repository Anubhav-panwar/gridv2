import React, { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, Radius, formatDM, formatTime12 } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import { SegmentedTabs } from '../../src/components/v101/V101UI';
import { personForRole, useV101Store, V101_PEOPLE, V101_TODAY } from '../../src/v101/store';
import { PX_META, getTodayAtt } from './people';

const WEEK_DAYS = [
  { dow: 'M', num: 30, iso: '2026-11-30', label: 'Monday, 30 Nov', dot: false },
  { dow: 'T', num: 1, iso: '2026-12-01', label: 'Tuesday, 1 Dec', dot: true },
  { dow: 'W', num: 2, iso: '2026-12-02', label: 'Wednesday, 2 Dec', dot: true },
  { dow: 'T', num: 3, iso: '2026-12-03', label: 'Thursday, 3 Dec', dot: true },
  { dow: 'F', num: 4, iso: '2026-12-04', label: 'Friday, 4 Dec', dot: false },
  { dow: 'S', num: 5, iso: '2026-12-05', label: 'Saturday, 5 Dec', dot: false },
  { dow: 'S', num: 6, iso: '2026-12-06', label: 'Sunday, 6 Dec', dot: false },
];

const V101_NOW_TIME = '20:05';
const V101_TOMORROW = '2026-12-04';

interface InboxItem {
  id: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  actor?: string;
  title: string;
  sub?: string;
  onPress: () => void;
}

function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function whereLabel(name: string, office: string): string {
  const meta = PX_META[name];
  if (meta && /Field|Site/.test(meta.title)) {
    return `Field · ${meta.base.split(',')[0]}`;
  }
  return office;
}

function SectionHeading({
  title,
  expanded,
  onToggle,
  onLayoutY,
}: {
  title: string;
  expanded: boolean;
  onToggle: () => void;
  onLayoutY?: (y: number) => void;
}) {
  return (
    <Pressable
      style={styles.secHdrRow}
      onPress={onToggle}
      onLayout={onLayoutY ? e => onLayoutY(e.nativeEvent.layout.y) : undefined}
    >
      <Text style={styles.secHdrTxt}>{title}</Text>
      <Feather
        name={expanded ? 'chevron-down' : 'chevron-right'}
        size={15}
        color={Colors.textMuted}
      />
    </Pressable>
  );
}

export default function TodayScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const person = personForRole(roleKey);
  const isAdmin = roleKey === 'ADMIN';
  const isMgr = canManageTeam(roleKey);

  const {
    leads,
    tasks,
    leaves,
    anns,
    timings,
    invMoves,
    newItemRequests,
    absentUsers,
    setTaskCol,
  } = useV101Store();

  const [mode, setMode] = useState<'summary' | 'hour'>('summary');
  const [selectedDay, setSelectedDay] = useState(V101_TODAY);
  const [refreshing, setRefreshing] = useState(false);

  const [openSec, setOpenSec] = useState({
    need: true,
    tasks: true,
    teamOver: true,
    fu: true,
    team: true,
  });

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const secY = useRef<Record<'need' | 'tasks' | 'fu' | 'team', number>>({
    need: 0,
    tasks: 0,
    fu: 0,
    team: 0,
  });

  const jumpTo = (key: 'need' | 'tasks' | 'fu' | 'team') => {
    setOpenSec(prev => ({ ...prev, [key]: true }));
    scrollRef.current?.scrollTo({ y: Math.max(0, secY.current[key] - 8), animated: true });
  };

  const toggleSec = (key: keyof typeof openSec) => {
    setOpenSec(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const openLeadRoute = (id: string, seg: string) => {
    const folder = seg === 'retail' ? 'retail' : seg === 'teaas' ? 'teaas' : 'industrial';
    router.push({ pathname: `/leads/${folder}/[id]`, params: { id } } as never);
  };

  // Team roster for current user (matches tdTeam in mu-src.html)
  const teamNames = useMemo(() => {
    if (isAdmin) return V101_PEOPLE.map(p => p.n);
    if (isMgr) {
      return Array.from(
        new Set([
          ...V101_PEOPLE.filter(p => (p.to || (p.o === 'Jeedimetla branch' ? 'Dhiraj' : 'Priya')) === person.n).map(
            p => p.n,
          ),
          person.n,
        ]),
      );
    }
    return [person.n];
  }, [isAdmin, isMgr, person.n]);

  // Own attendance & hero status line (matches mu-src.html line 2157 & 2163)
  const heroSubtitle = useMemo(() => {
    const att = getTodayAtt(person.n, timings, absentUsers);
    const u = timings[person.n] || { s: '09:30', e: '18:30', g: 15 };
    const place = whereLabel(person.n, person.o);
    let statusLine = '';
    if (att.st === 'leave') {
      statusLine = 'You are on leave today';
    } else if (att.st === 'absent') {
      statusLine = 'You have not checked in today';
    } else {
      statusLine = `Checked in ${formatTime12(att.inT)}${
        att.st === 'late' ? ` · ${att.lateBy} min late` : ' · on time'
      }${att.outT ? ` · checked out ${formatTime12(att.outT)}` : ' · on duty'} · ${place}`;
    }
    if (!isAdmin) {
      statusLine += ` · reporting ${formatTime12(u.s)}, grace ${u.g} min`;
    }
    return statusLine;
  }, [person.n, person.o, timings, absentUsers, isAdmin]);

  // "Need you" inbox (exact match to tdInbox + V10 new items + V101 invMoves in mu-src.html)
  const inboxItems = useMemo<InboxItem[]>(() => {
    const out: InboxItem[] = [];

    if (isMgr) {
      leaves
        .filter(l => l.st === 'Pending' && (isAdmin || l.ap === person.n))
        .forEach(l => {
          const rangeText = l.b !== l.a ? `${formatDM(l.a)} – ${formatDM(l.b)}` : formatDM(l.a);
          out.push({
            id: `lv-p-${l.id}`,
            icon: 'calendar',
            actor: l.who,
            title: `asked for ${l.days} day${l.days > 1 ? 's' : ''} of ${
              l.ty === 'WFH' ? 'work from home' : `${l.ty.toLowerCase()} leave`
            } · ${rangeText}`,
            sub: l.why,
            onPress: () => router.push('/leaves' as never),
          });
        });

      leaves
        .filter(l => l.st === 'Appealed' && (isAdmin || l.ap === person.n))
        .forEach(l => {
          out.push({
            id: `lv-a-${l.id}`,
            icon: 'refresh-cw',
            actor: l.who,
            title: `appealed a rejected ${l.ty.toLowerCase()} leave`,
            sub: `Appeal window closes ${formatDM(addDaysIso(l.rejAt || l.applied, 7))}`,
            onPress: () => router.push('/leaves' as never),
          });
        });

      teamNames
        .filter(n => n !== person.n)
        .forEach(n => {
          const a = getTodayAtt(n, timings, absentUsers);
          const u = timings[n] || { s: '09:30', g: 15 };
          if (a.st === 'late') {
            out.push({
              id: `att-l-${n}`,
              icon: 'clock',
              actor: n,
              title: `checked in late · ${formatTime12(a.inT)}`,
              sub: `${a.lateBy} min after the ${formatTime12(u.s)} reporting time`,
              onPress: () => router.push({ pathname: '/profile', params: { name: n } } as never),
            });
          } else if (a.st === 'absent') {
            out.push({
              id: `att-a-${n}`,
              icon: 'alert-circle',
              actor: n,
              title: absentUsers[n] ? 'marked absent' : 'has not checked in today',
              sub: absentUsers[n]
                ? 'Counts as absent in attendance and reports'
                : `No leave applied · reporting time ${formatTime12(u.s)}`,
              onPress: () => router.push({ pathname: '/profile', params: { name: n } } as never),
            });
          }
        });
    }

    // @mentions across tasks & leads
    tasks.forEach(t => {
      (t.cm || []).forEach(c => {
        if (!c.sys && c.text?.includes(`@${person.n}`) && c.by !== person.n) {
          out.push({
            id: `tm-${t.id}-${c.id}`,
            icon: 'message-square',
            actor: c.by,
            title: `mentioned you on ${t.t}`,
            sub: c.text.replace(/\*\*/g, '').slice(0, 110),
            onPress: () => router.push({ pathname: '/task-detail', params: { id: t.id } } as never),
          });
        }
      });
    });

    leads.forEach(l => {
      (l.cm || []).forEach(c => {
        if (!c.sys && c.text?.includes(`@${person.n}`) && c.by !== person.n) {
          out.push({
            id: `lm-${l.id}-${c.id}`,
            icon: 'message-square',
            actor: c.by,
            title: `mentioned you on ${l.n}`,
            sub: c.text.replace(/\*\*/g, '').slice(0, 110),
            onPress: () => openLeadRoute(l.id, l.seg),
          });
        }
      });
    });

    // Reminders addressed to me
    tasks.forEach(t => {
      (t.rm || []).forEach((rm, idx) => {
        if (rm.to.includes(person.n)) {
          out.push({
            id: `trm-${t.id}-${idx}`,
            icon: 'bell',
            actor: rm.by,
            title: `reminded you · ${t.t}`,
            sub: rm.msg,
            onPress: () => router.push({ pathname: '/task-detail', params: { id: t.id } } as never),
          });
        }
      });
    });

    // Unacknowledged announcements for member/manager
    anns
      .filter(a => a.st === 'Sent' && a.ack && !a.acks?.[person.n])
      .filter(a => a.aud.mode === 'all' || (a.aud.mode === 'roles' && a.aud.v.includes(person.r)))
      .forEach(a => {
        if (a.by !== person.n) {
          out.push({
            id: `ann-${a.id}`,
            icon: 'volume-2',
            actor: a.by,
            title: `asks you to acknowledge · ${a.title}`,
            sub: a.body.replace(/\*\*/g, '').slice(0, 110),
            onPress: () => router.push('/announcements' as never),
          });
        }
      });

    // Own recent leave decisions
    leaves
      .filter(
        l =>
          l.who === person.n &&
          (l.st === 'Approved' || l.st === 'Rejected') &&
          l.applied >= addDaysIso(V101_TODAY, -10),
      )
      .forEach(l => {
        out.push({
          id: `lvd-${l.id}`,
          icon: l.st === 'Approved' ? 'check' : 'x',
          title: `Your ${l.ty.toLowerCase()} leave for ${formatDM(l.a)} was ${l.st.toLowerCase()}`,
          sub:
            l.st === 'Rejected' && addDaysIso(l.rejAt || l.applied, 7) >= V101_TODAY
              ? `You can appeal until ${formatDM(addDaysIso(l.rejAt || l.applied, 7))}`
              : undefined,
          onPress: () => router.push('/leaves' as never),
        });
      });

    // V10 New item requests awaiting Admin approval
    if (isAdmin) {
      newItemRequests
        .filter(x => x.st === 'pending')
        .forEach(x => {
          out.push({
            id: `ni-${x.id}`,
            icon: 'plus',
            actor: x.by,
            title: `submitted a new item · ${x.name}`,
            sub: `${x.cat} › ${x.sub} · cost ₹${Number(x.cost || 0).toLocaleString('en-IN')}`,
            onPress: () => router.push('/items/new-request' as never),
          });
        });
    }

    // V101 Material requests & movements awaiting Manager/Admin approval
    if (isMgr) {
      invMoves
        .filter(m => m.st === 'requested' || m.st === 'pending')
        .forEach(m => {
          const leadObj = m.lead ? leads.find(l => l.id === m.lead) : null;
          out.push({
            id: `mv-${m.id}`,
            icon: 'list',
            actor: m.by,
            title:
              m.type === 'issue'
                ? `requests material for ${leadObj?.n || m.party || m.lead}`
                : `recorded ${m.type} · ${m.id}`,
            sub: `${m.lines.map(l => `${l.qty} × ${l.item.slice(0, 30)}`).join(', ')} · ${
              m.wh === 'LBN' ? 'LB Nagar' : m.wh === 'DLP' ? 'Dulapally' : m.wh
            }`,
            onPress: () => router.push('/inventory/deliveries' as never),
          });
        });
    }

    return out;
  }, [
    isMgr,
    isAdmin,
    leaves,
    person.n,
    person.r,
    teamNames,
    timings,
    absentUsers,
    tasks,
    leads,
    anns,
    newItemRequests,
    invMoves,
  ]);

  // My tasks due <= tomorrow (exact tk filter in mu-src.html line 2153)
  const myTasksDue = useMemo(
    () =>
      tasks
        .filter(
          t =>
            !t.del &&
            t.col !== 'done' &&
            (t.a === person.n || t.as?.includes(person.n)) &&
            t.due <= V101_TOMORROW,
        )
        .sort((a, b) => a.due.localeCompare(b.due)),
    [tasks, person.n],
  );

  // Team tasks overdue (exact ov filter in mu-src.html line 2154)
  const teamTasksOverdue = useMemo(
    () =>
      isMgr
        ? tasks.filter(
            t =>
              !t.del &&
              t.col !== 'done' &&
              t.a !== person.n &&
              t.due < V101_TODAY &&
              (teamNames.includes(t.a) || (t.as || []).some(a => teamNames.includes(a))),
          )
        : [],
    [tasks, isMgr, person.n, teamNames],
  );

  // Follow-ups due <= TODAY (exact fu filter in mu-src.html line 2155)
  const followupsDue = useMemo(
    () =>
      leads.filter(
        l =>
          (isMgr ? teamNames.includes(l.owner) : l.owner === person.n) &&
          !!l.fu &&
          l.fu <= V101_TODAY &&
          l.st !== 'Won' &&
          l.st !== 'Lost',
      ),
    [leads, isMgr, teamNames, person.n],
  );

  // Team today status groups (matches mu-src.html line 2161 & 2169)
  const teamTodayGroups = useMemo(() => {
    const lateList: Array<{ name: string; label: string }> = [];
    const notInList: Array<{ name: string; label: string }> = [];
    const leaveList: Array<{ name: string; label: string }> = [];
    const fieldList: Array<{ name: string; label: string }> = [];
    const officeList: Array<{ name: string; label: string }> = [];

    let presentCount = 0;
    teamNames.forEach(name => {
      const a = getTodayAtt(name, timings, absentUsers);
      const first = name.split(' ')[0];
      const inLabel = a.inT ? `${first} ${formatTime12(a.inT)}` : first;
      const meta = PX_META[name];
      const isFieldPerson = meta ? /Field|Site/.test(meta.title) : false;

      if (a.st === 'present' || a.st === 'late') presentCount++;

      if (a.st === 'late') {
        lateList.push({ name, label: inLabel });
      } else if (a.st === 'absent') {
        notInList.push({ name, label: first });
      } else if (a.st === 'leave') {
        leaveList.push({ name, label: first });
      } else if (isFieldPerson) {
        fieldList.push({ name, label: inLabel });
      } else {
        officeList.push({ name, label: inLabel });
      }
    });

    return {
      presentCount,
      totalCount: teamNames.length,
      groups: [
        { title: `Late · ${lateList.length}`, list: lateList },
        { title: `Not checked in · ${notInList.length}`, list: notInList },
        { title: `On leave · ${leaveList.length}`, list: leaveList },
        { title: `In the field · ${fieldList.length}`, list: fieldList },
        { title: `In office · ${officeList.length}`, list: officeList },
      ],
    };
  }, [teamNames, timings, absentUsers]);

  // Member attendance % for Dec 1–3
  const myAttendancePct = useMemo(() => {
    const att = getTodayAtt(person.n, timings, absentUsers);
    return att.st === 'present' || att.st === 'late' ? '100 %' : '67 %';
  }, [person.n, timings, absentUsers]);

  // By the hour timeline
  const dayInfo = WEEK_DAYS.find(d => d.iso === selectedDay) || WEEK_DAYS[3];
  const dayTimeline = useMemo(() => {
    const overdueAll = tasks.filter(
      t => !t.del && t.col !== 'done' && (t.a === person.n || t.as?.includes(person.n)) && t.due < V101_TODAY,
    );
    const items: Array<{
      id: string;
      time: string;
      title: string;
      sub: string;
      tag: string;
      tone: 'red' | 'grn' | 'norm' | 'dash';
      onPress: () => void;
      taskId?: string;
    }> = [];

    if (selectedDay === V101_TODAY) {
      const att = getTodayAtt(person.n, timings, absentUsers);
      items.push({
        id: 'att',
        time: att.inT || '09:12',
        title: `Checked in · ${whereLabel(person.n, person.o)}`,
        sub: att.outT ? `Checked out ${formatTime12(att.outT)}` : 'On duty · inside radius',
        tag: att.outT ? 'DONE' : 'ON DUTY',
        tone: 'grn',
        onPress: () => router.push('/checkins'),
      });
    }

    overdueAll.slice(0, selectedDay === V101_TODAY ? 2 : 0).forEach((t, idx) => {
      items.push({
        id: `ov-${t.id}`,
        time: idx === 0 ? '09:30' : '10:15',
        title: t.t,
        sub: `${t.lead || 'Task'} · was due ${formatDM(t.due)}`,
        tag: 'OVERDUE',
        tone: 'red',
        onPress: () => router.push({ pathname: '/task-detail', params: { id: t.id } } as never),
        taskId: t.id,
      });
    });

    followupsDue
      .filter(l => l.fu < V101_TODAY)
      .slice(0, selectedDay === V101_TODAY ? 3 : 0)
      .forEach((l, idx) => {
        items.push({
          id: `fu-ov-${l.id}`,
          time: idx === 0 ? '11:00' : '11:45',
          title: `Follow-up · ${l.n}`,
          sub: `${l.st} · was due ${formatDM(l.fu)} · ${l.city}`,
          tag: 'OVERDUE',
          tone: 'red',
          onPress: () => openLeadRoute(l.id, l.seg),
        });
      });

    tasks
      .filter(t => !t.del && t.col !== 'done' && (t.a === person.n || t.as?.includes(person.n)) && t.due === selectedDay)
      .slice(0, 4)
      .forEach((t, idx) => {
        items.push({
          id: `t-${t.id}`,
          time: `${12 + idx}:30`,
          title: t.t,
          sub: `${t.lead || 'General task'} · ${t.p} priority`,
          tag: 'TASK',
          tone: 'norm',
          onPress: () => router.push({ pathname: '/task-detail', params: { id: t.id } } as never),
          taskId: t.id,
        });
      });

    followupsDue
      .filter(l => l.fu === selectedDay)
      .slice(0, 4)
      .forEach((l, idx) => {
        items.push({
          id: `l-${l.id}`,
          time: `${15 + idx}:00`,
          title: `Follow-up · ${l.n}`,
          sub: `${l.st} · ${l.city}`,
          tag: 'TODAY',
          tone: 'dash',
          onPress: () => openLeadRoute(l.id, l.seg),
        });
      });

    return items;
  }, [selectedDay, person.n, person.o, timings, absentUsers, tasks, followupsDue]);

  return (
    <View style={styles.root}>
      <V101Header title="Today" showBell showAvatar />

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              setTimeout(() => setRefreshing(false), 350);
            }}
            tintColor={Colors.primary}
          />
        }
      >
        {/* Summary | By the hour Toggle */}
        <View style={{ marginBottom: 10 }}>
          <SegmentedTabs
            value={mode}
            onChange={setMode}
            options={[
              { key: 'summary', label: 'Summary' },
              { key: 'hour', label: 'By the hour' },
            ]}
          />
        </View>

        {mode === 'hour' ? (
          <View>
            <View style={styles.weekRow}>
              {WEEK_DAYS.map(d => {
                const active = d.iso === selectedDay;
                return (
                  <Pressable
                    key={d.iso}
                    style={[styles.dayBtn, active && styles.dayBtnOn]}
                    onPress={() => setSelectedDay(d.iso)}
                  >
                    <Text style={[styles.dayDow, active && { color: '#DCECE4' }]}>{d.dow}</Text>
                    <Text style={[styles.dayNum, active && { color: '#FFFFFF' }]}>{d.num}</Text>
                    {d.dot ? <View style={[styles.dayDot, active && { backgroundColor: '#FFFFFF' }]} /> : null}
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.dayHeader}>
              <Text style={styles.dayTitle}>{dayInfo.label}</Text>
              <Text style={styles.dayLate}>
                {myTasksDue.filter(t => t.due < V101_TODAY).length + followupsDue.filter(l => l.fu < V101_TODAY).length} overdue
              </Text>
            </View>

            <View style={styles.tlWrap}>
              {dayTimeline.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTxt}>Nothing scheduled for {dayInfo.label}.</Text>
                </View>
              ) : (
                dayTimeline.map((item, idx) => (
                  <View key={item.id} style={styles.tlRow}>
                    <Text style={[styles.tlTime, item.tone === 'red' && { color: Colors.red }]}>{item.time}</Text>
                    <View style={styles.tlRailCol}>
                      <View
                        style={[
                          styles.tlDot,
                          item.tone === 'red' && { backgroundColor: Colors.red },
                          item.tone === 'grn' && { backgroundColor: Colors.primary },
                          item.tone === 'dash' && { backgroundColor: '#FFF', borderWidth: 2, borderColor: Colors.textMuted },
                        ]}
                      />
                      {idx < dayTimeline.length - 1 ? <View style={styles.tlLine} /> : null}
                    </View>
                    <Pressable
                      style={[
                        styles.tlCard,
                        item.tone === 'red' && styles.tlCardRed,
                        item.tone === 'grn' && styles.tlCardGrn,
                      ]}
                      onPress={item.onPress}
                    >
                      <View style={styles.tlCardHead}>
                        <Text style={styles.tlCardTitle} numberOfLines={2}>{item.title}</Text>
                        <Text
                          style={[
                            styles.tlCardTag,
                            item.tone === 'red' && { color: Colors.red },
                            item.tone === 'grn' && { color: Colors.primary },
                          ]}
                        >
                          {item.tag}
                        </Text>
                      </View>
                      <Text style={styles.tlCardSub}>{item.sub}</Text>
                      {item.taskId ? (
                        <View style={styles.tlQuickRow}>
                          <Pressable
                            style={styles.quickChip}
                            onPress={() => setTaskCol(item.taskId!, 'done', person.n)}
                          >
                            <Feather name="check" size={11} color={Colors.primary} />
                            <Text style={styles.quickChipTxt}>Mark done</Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </Pressable>
                  </View>
                ))
              )}
            </View>
          </View>
        ) : (
          <View>
            {/* 1. Hero Greeting Banner (v9hero) */}
            <View style={styles.heroCard}>
              <Text style={styles.heroOverline}>
                {`03 DEC 2026 · ${formatTime12(V101_NOW_TIME).toUpperCase()}`}
              </Text>
              <Text style={styles.heroGreeting}>
                {`Good evening, ${person.n.split(' ')[0]}.`}
              </Text>
              <Text style={styles.heroSub}>{heroSubtitle}</Text>
            </View>

            {/* 2. 2x2 Mint KPI Tiles (v9tiles) */}
            <View style={styles.v9Grid}>
              <View style={styles.v9Row}>
                <Pressable style={styles.v9Tile} onPress={() => jumpTo('need')}>
                  <Text style={styles.v9Num}>{inboxItems.length}</Text>
                  <Text style={styles.v9Lbl}>Need you →</Text>
                </Pressable>
                <Pressable style={styles.v9Tile} onPress={() => jumpTo('tasks')}>
                  <Text style={styles.v9Num}>{myTasksDue.length}</Text>
                  <Text style={styles.v9Lbl}>My tasks due →</Text>
                </Pressable>
              </View>
              <View style={styles.v9Row}>
                <Pressable style={styles.v9Tile} onPress={() => jumpTo('fu')}>
                  <Text style={styles.v9Num}>{followupsDue.length}</Text>
                  <Text style={styles.v9Lbl}>
                    {isMgr ? 'Team follow-ups due →' : 'Follow-ups due →'}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.v9Tile}
                  onPress={() => (isMgr ? jumpTo('team') : router.push('/timings' as never))}
                >
                  <Text style={styles.v9Num}>
                    {isMgr ? `${teamTodayGroups.presentCount} / ${teamTodayGroups.totalCount}` : myAttendancePct}
                  </Text>
                  <Text style={styles.v9Lbl}>
                    {isMgr ? 'Team checked in →' : 'My attendance →'}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* 3. NEEDS YOU */}
            <SectionHeading
              title={`NEEDS YOU · ${inboxItems.length}`}
              expanded={openSec.need}
              onToggle={() => toggleSec('need')}
              onLayoutY={y => {
                secY.current.need = y;
              }}
            />
            {openSec.need ? (
              inboxItems.length === 0 ? (
                <Text style={styles.emptySection}>Inbox zero. Nothing needs you right now.</Text>
              ) : (
                inboxItems.map(item => (
                  <Pressable key={item.id} style={styles.feedCard} onPress={item.onPress}>
                    <View style={styles.iconCircle}>
                      <Feather name={item.icon} size={15} color={Colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.feedTitle}>
                        {item.actor ? <Text style={styles.feedActor}>{`${item.actor} `}</Text> : null}
                        {item.title}
                      </Text>
                      {item.sub ? <Text style={styles.feedSub}>{item.sub}</Text> : null}
                    </View>
                    <Feather name="chevron-right" size={16} color={Colors.textMuted} style={{ marginTop: 2 }} />
                  </Pressable>
                ))
              )
            ) : null}

            {/* 4. MY TASKS DUE */}
            <SectionHeading
              title={`MY TASKS DUE · ${myTasksDue.length}`}
              expanded={openSec.tasks}
              onToggle={() => toggleSec('tasks')}
              onLayoutY={y => {
                secY.current.tasks = y;
              }}
            />
            {openSec.tasks ? (
              myTasksDue.length === 0 ? (
                <Text style={styles.emptySection}>No tasks due.</Text>
              ) : (
                myTasksDue.map(t => {
                  const over = t.due < V101_TODAY;
                  return (
                    <Pressable
                      key={t.id}
                      style={styles.feedCard}
                      onPress={() => router.push({ pathname: '/task-detail', params: { id: t.id } } as never)}
                    >
                      <View style={styles.iconCircle}>
                        <Feather name="check-circle" size={15} color={Colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.feedTitle}>{t.t}</Text>
                        <Text style={styles.feedSub}>
                          {`${t.p} · `}
                          <Text style={over ? styles.feedOverdue : undefined}>
                            {over ? `overdue since ${formatDM(t.due)}` : t.due === V101_TODAY ? 'due today' : 'due tomorrow'}
                          </Text>
                          {t.lead ? ` · ${t.lead}` : ''}
                        </Text>
                      </View>
                      <Feather name="chevron-right" size={16} color={Colors.textMuted} style={{ marginTop: 2 }} />
                    </Pressable>
                  );
                })
              )
            ) : null}

            {/* 5. TEAM TASKS OVERDUE (Mgr only when any exist) */}
            {isMgr && teamTasksOverdue.length > 0 ? (
              <>
                <SectionHeading
                  title={`TEAM TASKS OVERDUE · ${teamTasksOverdue.length}`}
                  expanded={openSec.teamOver}
                  onToggle={() => toggleSec('teamOver')}
                />
                {openSec.teamOver
                  ? teamTasksOverdue.slice(0, 5).map(t => (
                      <Pressable
                        key={t.id}
                        style={styles.feedCard}
                        onPress={() => router.push({ pathname: '/task-detail', params: { id: t.id } } as never)}
                      >
                        <View style={styles.iconCircle}>
                          <Feather name="alert-circle" size={15} color={Colors.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.feedTitle}>{t.t}</Text>
                          <Text style={styles.feedSub}>{`${(t.as || [t.a]).join(', ')} · due ${formatDM(t.due)} · ${t.p}`}</Text>
                        </View>
                        <Feather name="chevron-right" size={16} color={Colors.textMuted} style={{ marginTop: 2 }} />
                      </Pressable>
                    ))
                  : null}
              </>
            ) : null}

            {/* 6. TEAM FOLLOW-UPS DUE */}
            <SectionHeading
              title={`${isMgr ? 'TEAM FOLLOW-UPS DUE' : 'FOLLOW-UPS DUE'} · ${followupsDue.length}`}
              expanded={openSec.fu}
              onToggle={() => toggleSec('fu')}
              onLayoutY={y => {
                secY.current.fu = y;
              }}
            />
            {openSec.fu ? (
              followupsDue.length === 0 ? (
                <Text style={styles.emptySection}>No follow-ups due.</Text>
              ) : (
                followupsDue.map(l => {
                  const over = l.fu < V101_TODAY;
                  return (
                    <Pressable
                      key={l.id}
                      style={styles.feedCard}
                      onPress={() => openLeadRoute(l.id, l.seg)}
                    >
                      <View style={styles.iconCircle}>
                        <Feather name="disc" size={15} color={Colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.feedActorTitle}>{l.n}</Text>
                        <Text style={styles.feedSub}>
                          {`${l.owner} · ${l.st} · `}
                          <Text style={over ? styles.feedOverdue : undefined}>
                            {over ? `follow-up overdue since ${formatDM(l.fu)}` : 'follow-up due today'}
                          </Text>
                        </Text>
                      </View>
                      <Feather name="chevron-right" size={16} color={Colors.textMuted} style={{ marginTop: 2 }} />
                    </Pressable>
                  );
                })
              )
            ) : null}

            {/* 7. TEAM TODAY (Mgr only) */}
            {isMgr ? (
              <>
                <SectionHeading
                  title={`TEAM TODAY · ${teamTodayGroups.presentCount} OF ${teamTodayGroups.totalCount} CHECKED IN`}
                  expanded={openSec.team}
                  onToggle={() => toggleSec('team')}
                  onLayoutY={y => {
                    secY.current.team = y;
                  }}
                />
                {openSec.team ? (
                  <View style={styles.teamCard}>
                    {teamTodayGroups.groups.map((grp, idx, arr) => (
                      <View
                        key={grp.title}
                        style={[styles.teamRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                      >
                        <Text style={styles.teamGroupTitle}>{grp.title}</Text>
                        <View style={styles.teamNamesWrap}>
                          {grp.list.length === 0 ? (
                            <Text style={styles.teamDash}>—</Text>
                          ) : (
                            grp.list.map((p, pi) => (
                              <Pressable
                                key={p.name}
                                onPress={() => router.push({ pathname: '/profile', params: { name: p.name } } as never)}
                              >
                                <Text style={styles.teamNameLink}>
                                  {p.label}
                                  {pi < grp.list.length - 1 ? ' · ' : ''}
                                </Text>
                              </Pressable>
                            ))
                          )}
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { flex: 1 },
  content: { padding: 14, paddingBottom: 32 },

  heroCard: {
    backgroundColor: '#F5F6F4',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 10,
  },
  heroOverline: {
    fontFamily: FontFamily.semibold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },
  heroGreeting: {
    fontFamily: FontFamily.bold,
    fontSize: 19,
    color: Colors.text,
    marginTop: 2,
  },
  heroSub: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 3,
    lineHeight: 17,
  },

  v9Grid: { gap: 8, marginBottom: 10 },
  v9Row: { flexDirection: 'row', gap: 8 },
  v9Tile: {
    flex: 1,
    backgroundColor: '#EEF5F1',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  v9Num: {
    fontFamily: FontFamily.bold,
    fontSize: 22,
    color: Colors.text,
    lineHeight: 26,
  },
  v9Lbl: {
    fontFamily: FontFamily.regular,
    fontSize: 11.5,
    color: Colors.textMuted,
    marginTop: 3,
  },

  secHdrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 8,
  },
  secHdrTxt: {
    fontFamily: FontFamily.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },
  emptySection: {
    fontFamily: FontFamily.regular,
    fontSize: 12.5,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingVertical: 16,
  },

  feedCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    backgroundColor: '#F5F6F4',
    borderRadius: 16,
    padding: 13,
    marginBottom: 8,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E6EFEA',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  feedActor: { fontFamily: FontFamily.bold, color: Colors.text },
  feedActorTitle: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  feedTitle: { fontFamily: FontFamily.medium, fontSize: 13.5, color: Colors.text, lineHeight: 19 },
  feedSub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2, lineHeight: 17 },
  feedOverdue: { color: Colors.red, fontFamily: FontFamily.semibold },

  teamCard: {
    backgroundColor: '#F5F6F4',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 12,
  },
  teamRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E1E5E2',
  },
  teamGroupTitle: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text, marginBottom: 3 },
  teamNamesWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  teamNameLink: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: Colors.text,
    textDecorationLine: 'underline',
    lineHeight: 18,
  },
  teamDash: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },

  // By the hour mode
  weekRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 12,
  },
  dayBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#F5F6F4',
  },
  dayBtnOn: {
    backgroundColor: Colors.primary,
  },
  dayDow: { fontFamily: FontFamily.bold, fontSize: 9.5, color: Colors.textMuted },
  dayNum: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text, marginTop: 1 },
  dayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: Colors.red, marginTop: 2 },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 },
  dayTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text },
  dayLate: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.red },

  tlWrap: { gap: 2 },
  tlRow: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  tlTime: { width: 42, fontFamily: FontFamily.monoMedium, fontSize: 10.5, color: Colors.textMuted, paddingTop: 10 },
  tlRailCol: { alignItems: 'center', width: 14 },
  tlDot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: Colors.text, marginTop: 11 },
  tlLine: { width: 1.5, flex: 1, backgroundColor: '#E1E5E2', marginTop: 2 },
  tlCard: {
    flex: 1,
    backgroundColor: '#F5F6F4',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  tlCardRed: { backgroundColor: '#FDF4F4' },
  tlCardGrn: { backgroundColor: '#EFF5F1' },
  tlCardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  tlCardTitle: { flex: 1, fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  tlCardTag: { fontFamily: FontFamily.bold, fontSize: 9.5, color: Colors.textMuted, letterSpacing: 0.4 },
  tlCardSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 3 },
  tlQuickRow: { flexDirection: 'row', marginTop: 7 },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: '#FFF',
  },
  quickChipTxt: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.primary },
  emptyBox: {
    backgroundColor: '#F5F6F4',
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
  },
  emptyTxt: { fontFamily: FontFamily.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
});
