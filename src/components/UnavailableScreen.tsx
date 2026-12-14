import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { V101Header } from './v101/V101Header';
import { Colors, FontFamily } from './theme';

const labels: Record<string, string> = { leads: 'Leads', tasks: 'Tasks', vendors: 'Vendors', inventory: 'Inventory', items: 'Items', followups: 'Follow-ups', checkins: 'Field activity', dashboard: 'Dashboard', leaves: 'Leave', reports: 'Reports', people: 'People', announcements: 'Announcements', timings: 'Reporting times', proposal: 'Proposals' };
export function UnavailableScreen({ route }: { route: string }) {
  return <View style={styles.root}><V101Header title={labels[route] ?? route.replace(/-/g, ' ')} showBell={false} showAvatar={false} /><View style={styles.card}><Text style={styles.title}>Not yet connected</Text><Text style={styles.body}>This screen is not yet connected to the server. Your saved data has not been changed.</Text></View></View>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: Colors.background }, card: { margin: 14, padding: 18, borderRadius: 16, backgroundColor: Colors.cream }, title: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text }, body: { fontFamily: FontFamily.regular, fontSize: 12, lineHeight: 18, color: Colors.textMuted, marginTop: 5 } });
