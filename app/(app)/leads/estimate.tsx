import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Colors, FontFamily, V101Images } from '../../../src/components/theme';
import { V101Header } from '../../../src/components/v101/V101Header';
import { BreadcrumbBar, KvRow, PrimaryButton, SerifDisplay, V101Card, openExternalWhatsApp } from '../../../src/components/v101/V101UI';
import { exportTables } from '../../../src/lib/exportTables';
import { estimateTable } from '../../../src/v101/estimate';
import { useV101Store } from '../../../src/v101/store';
import { usePreviewStore } from '../../../src/mocks/preview-store';
import { useAuthStore } from '../../../src/auth/store';
import {
  buildEstimateTableFromServer,
  formatEquipSummary,
  getLead,
  getLeadEstimate,
  getLeadReferenceLookups,
  segmentForLeadTypeId,
  toNumber,
} from '../../../src/services/leads';

export default function Estimate() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewEstimateScreen /> : <ServerEstimateScreen />;
}

function ServerEstimateScreen() {
  const { id, share } = useLocalSearchParams<{ id: string; share?: string }>();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const [customer, setCustomer] = useState(share === '1');

  const leadQuery = useQuery({
    queryKey: ['lead', user?.id, id],
    queryFn: ({ signal }) => getLead(id!, signal),
    enabled: !!user?.id && !!id,
  });

  const lookupsQuery = useQuery({
    queryKey: ['lead-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getLeadReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });

  const estimateQuery = useQuery({
    queryKey: ['lead-estimate', user?.id, id],
    queryFn: ({ signal }) => getLeadEstimate(id!, undefined, signal),
    enabled: !!user?.id && !!id,
    retry: false,
  });

  const lead = leadQuery.data?.data;
  const lookups = lookupsQuery.data;

  if (leadQuery.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
        <V101Header title="Estimate" showBack showAvatar={false} showBell={false} />
        <View style={{ padding: 28, alignItems: 'center' }}>
          <ActivityIndicator color={Colors.primary} />
          <Text style={{ fontFamily: FontFamily.regular, color: Colors.textMuted, marginTop: 8 }}>
            Calculating estimate…
          </Text>
        </View>
      </View>
    );
  }

  if (leadQuery.isError || !lead) {
    return (
      <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
        <V101Header title="Lead not found" showBack showAvatar={false} showBell={false} />
        <View style={{ padding: 20 }}>
          <Text style={{ color: Colors.textMuted }}>
            {leadQuery.error instanceof Error ? leadQuery.error.message : 'Unable to load lead estimate.'}
          </Text>
        </View>
      </View>
    );
  }

  const seg = segmentForLeadTypeId(lookups?.options, lead.leadTypeId);
  const stateName = lookups?.states.find(s => s.id === lead.stateId)?.name || '';
  const ownerName =
    lookups?.employees.find(e => e.id === lead.ownerId)?.fullName ||
    user?.displayName ||
    'Clear Energy';
  const calc = estimateQuery.data?.data || lead.calculation || undefined;
  const table = buildEstimateTableFromServer(lead, calc, seg, lookups?.options, stateName);
  const equipLabel = formatEquipSummary(lead, lookups?.options);
  const displayCode = lead.code || lead.id;
  const score = Math.round(toNumber(calc?.score ?? lead.score, 0));
  const band = calc?.priorityBand || lead.priorityBand || 'Low';

  const message = [table.title, ...table.rows.map(r => r.join(' · ')), table.columns.join(' · ')].join('\n');
  const fail = () => Alert.alert('Sharing unavailable', 'Choose another app or save a PDF.');
  const back = () => (customer && share !== '1' ? setCustomer(false) : router.back());

  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <V101Header
        title={customer ? 'Share' : `Estimate · ${displayCode}`}
        showBack
        onBack={back}
        showAvatar={false}
        showBell={false}
      />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
        <BreadcrumbBar parts={['Leads', displayCode, customer ? 'Share' : 'Estimate']} />
        <V101Card style={customer ? { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: Colors.border } : undefined}>
          {customer ? (
            <Image source={V101Images.brandLogo} style={{ width: 92, height: 74, marginBottom: 10 }} resizeMode="contain" />
          ) : null}
          <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{table.title}</Text>
          <Text style={{ color: Colors.textMuted, marginVertical: 8 }}>
            {[equipLabel, lead.city, stateName].filter(Boolean).join(' · ')}
          </Text>
          {!customer ? (
            <SerifDisplay prefix="How the " emphasis={seg === 'retail' ? 'estimate' : 'saving'} suffix=" is built" />
          ) : null}
          {estimateQuery.isError && !lead.calculation ? (
            <Text style={{ color: Colors.amber, fontFamily: FontFamily.medium, fontSize: 12.5, marginBottom: 8 }}>
              {estimateQuery.error instanceof Error
                ? estimateQuery.error.message
                : 'Complete fuel and consumption inputs on this lead to calculate full savings.'}
            </Text>
          ) : null}
          {table.rows.map(([label, value], i) => (
            <KvRow key={i} label={String(label)} value={String(value)} mono last={i === table.rows.length - 1} />
          ))}
          {customer ? (
            <Text style={{ color: Colors.textMuted, marginTop: 12 }}>
              Prepared by {ownerName} · Clear Energy · indicative, subject to site survey
            </Text>
          ) : null}
        </V101Card>

        {!customer ? (
          <V101Card highlight>
            <KvRow label="Priority score" value={`${score} / 100 · ${band}`} last />
            <View style={{ height: 6, backgroundColor: Colors.border, borderRadius: 5 }}>
              <View
                style={{
                  height: 6,
                  borderRadius: 5,
                  width: `${Math.min(100, Math.max(0, score))}%`,
                  backgroundColor: Colors.primary,
                }}
              />
            </View>
          </V101Card>
        ) : null}

        {customer ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable
              style={{ flex: 1, backgroundColor: '#25D366', borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 4 }}
              onPress={() => openExternalWhatsApp(lead.phone || undefined, message)}
            >
              <Feather name="message-circle" size={16} color="#FFFFFF" />
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: '#FFFFFF' }}>WhatsApp</Text>
            </Pressable>
            <Pressable
              style={{ flex: 1, backgroundColor: Colors.cream, borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 4 }}
              onPress={() =>
                void Linking.openURL(
                  `mailto:${encodeURIComponent(lead.email || '')}?subject=${encodeURIComponent(table.title)}&body=${encodeURIComponent(message)}`,
                ).catch(fail)
              }
            >
              <Feather name="mail" size={16} color={Colors.text} />
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.text }}>Email</Text>
            </Pressable>
            <Pressable
              style={{ flex: 1, backgroundColor: Colors.cream, borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 4 }}
              onPress={() => void exportTables([table], 'pdf')}
            >
              <Feather name="file-text" size={16} color={Colors.text} />
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.text }}>Save PDF</Text>
            </Pressable>
            <Pressable
              style={{ flex: 1, backgroundColor: Colors.cream, borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 4 }}
              onPress={() => void Share.share({ message }).catch(fail)}
            >
              <Feather name="more-horizontal" size={16} color={Colors.text} />
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.text }}>More</Text>
            </Pressable>
          </View>
        ) : (
          <PrimaryButton label="Share estimate" onPress={() => setCustomer(true)} />
        )}
      </ScrollView>
    </View>
  );
}

function PreviewEstimateScreen() {
  const { id, share } = useLocalSearchParams<{ id: string; share?: string }>();
  const lead = useV101Store(s => s.leads.find(l => l.id === id));
  const [customer, setCustomer] = useState(share === '1');
  if (!lead) return <V101Header title="Lead not found" showBack />;
  const table = estimateTable(lead);
  const message = [table.title, ...table.rows.map(r => r.join(' · ')), table.columns.join(' · ')].join('\n');
  const fail = () => Alert.alert('Sharing unavailable', 'Choose another app or save a PDF.');
  const back = () => (customer && share !== '1' ? setCustomer(false) : router.back());
  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <V101Header title={customer ? 'Share' : 'Estimate · ' + id} showBack onBack={back} showAvatar={false} showBell={false} />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
        <BreadcrumbBar parts={['Leads', id, customer ? 'Share' : 'Estimate']} />
        <V101Card style={customer ? { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: Colors.border } : undefined}>
          {customer ? <Image source={V101Images.brandLogo} style={{ width: 92, height: 74, marginBottom: 10 }} resizeMode="contain" /> : null}
          <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>{table.title}</Text>
          <Text style={{ color: Colors.textMuted, marginVertical: 8 }}>{[lead.equip, lead.city, lead.state].filter(Boolean).join(' · ')}</Text>
          {!customer && <SerifDisplay prefix="How the " emphasis={lead.seg === 'retail' ? 'estimate' : 'saving'} suffix=" is built" />}
          {table.rows.map(([label, value], i) => (
            <KvRow key={i} label={String(label)} value={String(value)} mono last={i === table.rows.length - 1} />
          ))}
          {customer && <Text style={{ color: Colors.textMuted, marginTop: 12 }}>Prepared by {lead.owner} · Clear Energy · indicative, subject to site survey</Text>}
        </V101Card>
        {!customer && (
          <V101Card highlight>
            <KvRow label="Priority score" value={lead.score + ' / 100 · ' + lead.band} last />
            <View style={{ height: 6, backgroundColor: Colors.border, borderRadius: 5 }}>
              <View style={{ height: 6, borderRadius: 5, width: `${Math.min(100, Math.max(0, lead.score))}%`, backgroundColor: Colors.primary }} />
            </View>
          </V101Card>
        )}
        {customer ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable style={{ flex: 1, backgroundColor: '#25D366', borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 4 }} onPress={() => openExternalWhatsApp(lead.phone, message)}>
              <Feather name="message-circle" size={16} color="#FFFFFF" />
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: '#FFFFFF' }}>WhatsApp</Text>
            </Pressable>
            <Pressable style={{ flex: 1, backgroundColor: Colors.cream, borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 4 }} onPress={() => void Linking.openURL('mailto:' + encodeURIComponent(lead.email || '') + '?subject=' + encodeURIComponent(table.title) + '&body=' + encodeURIComponent(message)).catch(fail)}>
              <Feather name="mail" size={16} color={Colors.text} />
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.text }}>Email</Text>
            </Pressable>
            <Pressable style={{ flex: 1, backgroundColor: Colors.cream, borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 4 }} onPress={() => void exportTables([table], 'pdf')}>
              <Feather name="file-text" size={16} color={Colors.text} />
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.text }}>Save PDF</Text>
            </Pressable>
            <Pressable style={{ flex: 1, backgroundColor: Colors.cream, borderRadius: 12, paddingVertical: 10, alignItems: 'center', gap: 4 }} onPress={() => void Share.share({ message }).catch(fail)}>
              <Feather name="more-horizontal" size={16} color={Colors.text} />
              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.text }}>More</Text>
            </Pressable>
          </View>
        ) : (
          <PrimaryButton label="Share estimate" onPress={() => setCustomer(true)} />
        )}
      </ScrollView>
    </View>
  );
}
