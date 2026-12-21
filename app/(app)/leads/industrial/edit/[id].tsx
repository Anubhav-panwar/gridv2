import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Colors, FontFamily } from '../../../../../src/components/theme';
import { V101Header } from '../../../../../src/components/v101/V101Header';
import { PrimaryButton } from '../../../../../src/components/v101/V101UI';
import { usePreviewStore } from '../../../../../src/mocks/preview-store';
import { useAuthStore } from '../../../../../src/auth/store';
import { useV101Store } from '../../../../../src/v101/store';
import {
  getLead,
  getLeadOptions,
  segmentForLeadTypeId,
} from '../../../../../src/services/leads';
import { ServerIndustrialLeadForm } from '../new';
import { ServerRetailLeadForm } from '../../retail/new';
import { ServerTeaasLeadForm } from '../../teaas/new';

export default function EditLeadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const preview = usePreviewStore(s => s.isPreview);

  if (__DEV__ && preview) {
    return <PreviewEditPlaceholder id={id} />;
  }
  return <ServerEditLeadScreen id={id} />;
}

function ServerEditLeadScreen({ id }: { id?: string }) {
  const user = useAuthStore(s => s.user);
  const leadQuery = useQuery({
    queryKey: ['lead', user?.id, id],
    queryFn: ({ signal }) => getLead(id!, signal),
    enabled: !!user?.id && !!id,
  });
  const optionsQuery = useQuery({
    queryKey: ['lead-options', user?.id],
    queryFn: ({ signal }) => getLeadOptions(signal),
    enabled: !!user?.id,
  });

  if (leadQuery.isPending || optionsQuery.isPending) {
    return (
      <View style={styles.root}>
        <V101Header title="Edit lead" showBack showBell={false} />
        <View style={styles.centerBox}>
          <ActivityIndicator color={Colors.primary} />
          <Text style={styles.muted}>Loading lead details…</Text>
        </View>
      </View>
    );
  }

  if (leadQuery.isError || !leadQuery.data?.data) {
    return (
      <View style={styles.root}>
        <V101Header title="Edit lead" showBack showBell={false} />
        <View style={styles.centerBox}>
          <Text style={styles.title}>Unable to load lead</Text>
          <Text style={styles.muted}>
            {leadQuery.error instanceof Error ? leadQuery.error.message : 'Please try again.'}
          </Text>
          <View style={{ marginTop: 12, width: '100%' }}>
            <PrimaryButton label="Try again" small onPress={() => void leadQuery.refetch()} />
          </View>
        </View>
      </View>
    );
  }

  const lead = leadQuery.data.data;
  const seg = segmentForLeadTypeId(optionsQuery.data?.data, lead.leadTypeId);

  if (seg === 'retail') return <ServerRetailLeadForm editLead={lead} />;
  if (seg === 'teaas') return <ServerTeaasLeadForm editLead={lead} />;
  return <ServerIndustrialLeadForm editLead={lead} />;
}

function PreviewEditPlaceholder({ id }: { id?: string }) {
  const lead = useV101Store(s => s.leads.find(l => l.id === id));
  return (
    <View style={styles.root}>
      <V101Header title={lead ? `Edit · ${lead.id}` : 'Edit lead'} showBack showBell={false} />
      <View style={styles.centerBox}>
        <Text style={styles.title}>{lead?.n || 'Lead not found'}</Text>
        <Text style={styles.muted}>
          {lead
            ? `${lead.seg.toUpperCase()} preview lead editing is disabled in offline sample mode.`
            : 'Sample lead was not found.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontFamily: FontFamily.bold, fontSize: 16, color: Colors.text, marginBottom: 4 },
  muted: { fontFamily: FontFamily.regular, fontSize: 13, color: Colors.textMuted, marginTop: 6, textAlign: 'center' },
});
