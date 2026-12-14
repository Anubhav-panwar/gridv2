import React from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../auth/store';
import { ApiError, request } from '../lib/api';
import { Colors, FontFamily } from './theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Today = { date: string; leads: { total: number; open: number }; tasks: { total: number; due: number }; dueTasks: Array<{ id: string; title: string; dueDate?: string }> };

export function LiveToday() {
  const user = useAuthStore(s => s.user);
  const signOut = useAuthStore(s => s.signOut);
  const insets = useSafeAreaInsets();
  const query = useQuery({ queryKey: ['today', user?.id], queryFn: ({ signal }) => request<{ data: Today }>('/today', { signal }) });
  const data = query.data?.data;
  return <View style={styles.root}>
    <View style={[styles.header, { paddingTop: insets.top + 16 }]}><View><Text style={styles.eyebrow}>CLEAR ENERGY · GRID V101</Text><Text style={styles.heading}>Today</Text><Text style={styles.muted}>{user?.displayName}</Text></View><Pressable onPress={() => void signOut()}><Text style={styles.action}>Sign out</Text></Pressable></View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}>
      {query.isPending ? <ActivityIndicator color={Colors.primary} /> : query.isError ? <View style={styles.card}><Text style={styles.title}>Unable to load Today</Text><Text style={styles.muted}>{query.error instanceof ApiError && query.error.status === 401 ? 'Your session has expired. Sign out and sign in again.' : query.error.message}</Text><Pressable onPress={() => void query.refetch()}><Text style={styles.action}>Try again</Text></Pressable></View> : data ? <>
        <Text style={styles.muted}>{data.date}</Text>
        <View style={styles.row}><View style={styles.metric}><Text style={styles.number}>{data.leads.open}</Text><Text style={styles.muted}>Open leads</Text></View><View style={styles.metric}><Text style={styles.number}>{data.tasks.due}</Text><Text style={styles.muted}>Tasks due</Text></View></View>
        <Text style={styles.section}>Due tasks</Text>
        {data.dueTasks.length ? data.dueTasks.map(task => <View style={styles.card} key={task.id}><Text style={styles.title}>{task.title}</Text>{task.dueDate ? <Text style={styles.muted}>{task.dueDate}</Text> : null}</View>) : <View style={styles.card}><Text style={styles.muted}>No tasks due.</Text></View>}
      </> : null}
      <View style={styles.card}><Text style={styles.title}>More modules are being connected</Text><Text style={styles.muted}>Other workspace screens are unavailable in this session until their data and actions are connected to the server.</Text></View>
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background }, header: { paddingHorizontal: 20, paddingBottom: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontFamily: FontFamily.bold, fontSize: 10, color: Colors.primary }, heading: { fontFamily: FontFamily.bold, fontSize: 28, color: Colors.text },
  content: { padding: 16, gap: 12 }, muted: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 18 }, action: { fontFamily: FontFamily.bold, fontSize: 12, color: Colors.primary, paddingVertical: 8 },
  row: { flexDirection: 'row', gap: 10 }, metric: { flex: 1, backgroundColor: Colors.cream, padding: 18, borderRadius: 16 }, number: { fontFamily: FontFamily.bold, fontSize: 26, color: Colors.text },
  section: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text }, card: { backgroundColor: Colors.cream, borderRadius: 16, padding: 16, gap: 5 }, title: { fontFamily: FontFamily.bold, color: Colors.text, fontSize: 13 },
});
