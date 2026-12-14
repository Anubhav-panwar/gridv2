/**
 * V101 Help & Shortcuts Screen (`app/(app)/help.tsx`).
 * Mirrors V101 `SCR.help`: shortcuts guide, expandable FAQ accordions,
 * and direct IT/Support actions (Call / WhatsApp / Email Naveen Kumar S).
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FoldableCard,
  KvRow,
  PrimaryButton,
  SectionLabel,
  V101Card,
  openExternalEmail,
  openExternalPhone,
  openExternalWhatsApp,
} from '../../src/components/v101/V101UI';
import { personForRole } from '../../src/v101/store';

const SHORTCUTS: Array<[string, string]> = [
  ['Bell at the top', 'Notifications'],
  ['Search icon at the top', 'Global Search across leads, tasks & vendors'],
  ['Your photo in More', 'My profile'],
  ['More › Sync', 'Sync now & upload queue'],
  ['More › Offline drafts', 'What is waiting to upload'],
];

const SCREEN_INDEX: Array<[string, string, string]> = [
  ['M-01 · Today', 'Hour-by-hour day & summary', '/(app)/today'],
  ['M-03 · Notifications', 'Reminders, leaves & announcements', '/(app)/notifications'],
  ['M-04 · Global search', '927 items, vendors, leads & tasks', '/(app)/search'],
  ['M-05 · Leads list', 'Industrial, Retail & TEaaS pipeline', '/(app)/leads'],
  ['M-09 · More', 'Profile, tools, masters & settings', '/(app)/more'],
  ['M-10 · New lead', '3-step form + site pin & live estimate', '/(app)/leads/create'],
  ['Vendors & Compare', 'Quotations, L1/L2/L3 & BOQ compare', '/(app)/vendors'],
  ['Items master', '927 Zoho items · 17 categories', '/(app)/items'],
  ['Stock & deliveries', 'Warehouses, serials & POD', '/(app)/inventory'],
  ['Dashboard', 'KPI trends, funnel & team', '/(app)/dashboard'],
  ['People', 'Directory & today attendance', '/(app)/people'],
  ['Proposal Builder', '6-step LPG/TEaaS commercial builder', '/(app)/proposal'],
  ['Reports & analytics', 'Overview, pipeline, field & 17 reports', '/(app)/reports'],
  ['Field activity', 'Live map, check-ins, report & replay', '/(app)/checkins'],
  ['Lead follow-ups', 'Overdue, today & reminder composer', '/(app)/followups'],
  ['Leave & appeals', 'Balances, requests & appeal flow', '/(app)/leaves'],
  ['Announcements', 'App, email & WhatsApp notices', '/(app)/announcements'],
  ['Reporting timings', 'Shift hours, grace & working days', '/(app)/timings'],
  ['Priority parameters', 'Score rubric, price basis & cadence', '/(app)/priority'],
  ['Masters', 'Plant types, equipment & 32 fuels', '/(app)/masters'],
  ['Permissions', 'Role capabilities matrix', '/(app)/permissions'],
  ['Offline drafts & Sync', 'Queued edits & local encrypted cache', '/(app)/drafts'],
];

const FAQS: Array<[string, string]> = [
  ['How do I check in at a site?', 'Open the lead, tap Visit / Check in. You need to be within 200 m of the customer pin; outside it, Grid asks for a reason.'],
  ['Why is my lead score low?', "Score = volume, saving, fuel fit, contact and stage (100 points). Add the decision-maker's mobile and email for up to +7."],
  ['I was offline — is my work safe?', 'Yes. Leads, visits and photos stay in Offline drafts and upload by themselves when the signal returns.'],
  ['How do I appeal a rejected leave?', 'Leave › tap the rejected request › Appeal this decision. Add a reason; your manager can re-approve it.'],
  ['Who sees my location?', 'Only while you are on duty, and only you and your manager. Nothing is recorded after End my day.'],
];

export default function HelpScreen() {
  const user = useAuthStore(s => s.user);
  const me = personForRole(user?.role.key);
  const [openFaq, setOpenFaq] = useState<Record<number, boolean>>({ 0: true });

  return (
    <View style={styles.screen}>
      <V101Header title="Help & shortcuts" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'Help & shortcuts']} />

        <SectionLabel>Shortcuts</SectionLabel>
        <V101Card>
          {SHORTCUTS.map(([left, right], idx) => (
            <KvRow key={left} label={left} value={right} last={idx === SHORTCUTS.length - 1} />
          ))}
        </V101Card>

        <SectionLabel>Questions</SectionLabel>
        <V101Card style={{ paddingVertical: 4 }}>
          {FAQS.map(([q, a], idx) => {
            const isOpen = !!openFaq[idx];
            return (
              <Pressable
                key={q}
                style={[styles.faqRow, idx === FAQS.length - 1 && { borderBottomWidth: 0 }]}
                onPress={() => setOpenFaq(prev => ({ ...prev, [idx]: !prev[idx] }))}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={styles.qText}>{q}</Text>
                  <Feather name={isOpen ? 'chevron-down' : 'chevron-right'} size={15} color={Colors.textMuted} />
                </View>
                {isOpen ? <Text style={styles.aText}>{a}</Text> : null}
              </Pressable>
            );
          })}
        </V101Card>

        <SectionLabel>Screen index & platform</SectionLabel>
        <FoldableCard title="All screens (quick jump)" rightMeta={`${SCREEN_INDEX.length} screens`} defaultCollapsed>
          {SCREEN_INDEX.map(([name, desc, route], idx) => (
            <Pressable
              key={name}
              style={[styles.idxRow, idx === SCREEN_INDEX.length - 1 && { borderBottomWidth: 0 }]}
              onPress={() => router.push(route as never)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.idxTitle}>{name}</Text>
                <Text style={styles.idxSub}>{desc}</Text>
              </View>
              <Feather name="chevron-right" size={14} color={Colors.textLight} />
            </Pressable>
          ))}
        </FoldableCard>

        <FoldableCard title="Android & iOS parity" rightMeta="Grid 4.0" defaultCollapsed>
          <KvRow label="Navigation" value="5-slot bottom bar + hardware back" />
          <KvRow label="Pickers & sheets" value="Searchable bottom sheets + native dates" />
          <KvRow label="Calculations" value="Shared calcs.ts (Industrial, Retail, TEaaS)" />
          <KvRow label="Offline cache" value="SQLCipher + background upload queue" last />
        </FoldableCard>

        <SectionLabel>Support</SectionLabel>
        <View style={{ gap: 8 }}>
          <PrimaryButton
            variant="outline"
            icon="phone"
            label="Call support · Naveen Kumar S"
            onPress={() => openExternalPhone('+919000010002')}
          />
          <PrimaryButton
            variant="outline"
            label="WhatsApp support"
            onPress={() => openExternalWhatsApp('919000010002', 'Hello Naveen, I need help with Grid:')}
          />
          <PrimaryButton
            variant="outline"
            icon="mail"
            label="Report a problem by email"
            onPress={() =>
              openExternalEmail(
                'naveen@clearenergy.ai',
                `Grid · problem report from ${me.n}`,
              )
            }
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  faqRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  qText: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text, flex: 1 },
  aText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 18, marginTop: 6 },
  idxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  idxTitle: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text },
  idxSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 1 },
});
