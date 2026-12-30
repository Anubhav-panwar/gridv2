import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Spacing } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101UI';
import { WhatsappSendSheet } from '../../src/components/WhatsappSendSheet';
import {
  getWhatsappConversation,
  listWhatsappContacts,
  listWhatsappConversations,
  listWhatsappHistory,
  listWhatsappTemplates,
  markWhatsappConversationRead,
  retryWhatsappMessage,
  sendWhatsappConversationMessage,
  syncWhatsappTemplates,
  updateWhatsappConversation,
  upsertWhatsappContact,
  type WhatsappContact,
  type WhatsappConversation,
  type WhatsappMessage,
  type WhatsappTemplate,
} from '../../src/services/whatsapp';

type TabKey = 'inbox' | 'contacts' | 'templates' | 'history';

function fmtTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function WhatsappMobileScreen() {
  const [tab, setTab] = useState<TabKey>('inbox');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Inbox state
  const [conversations, setConversations] = useState<WhatsappConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [convDetail, setConvDetail] = useState<{
    conversation: WhatsappConversation;
    contact: WhatsappContact | null;
    messages: WhatsappMessage[];
  } | null>(null);
  const [replyMode, setReplyMode] = useState<'text' | 'template'>('text');
  const [replyText, setReplyText] = useState('');
  const [templates, setTemplates] = useState<WhatsappTemplate[]>([]);
  const [selectedTpl, setSelectedTpl] = useState('');
  const [sending, setSending] = useState(false);

  // Contacts, Templates, History
  const [contacts, setContacts] = useState<WhatsappContact[]>([]);
  const [history, setHistory] = useState<WhatsappMessage[]>([]);
  const [syncingTpls, setSyncingTpls] = useState(false);
  const [sendTarget, setSendTarget] = useState<WhatsappContact | null>(null);

  const loadInbox = useCallback(async () => {
    const res = await listWhatsappConversations({ search: search || undefined, limit: 40 });
    setConversations(res?.items || []);
  }, [search]);

  const loadDetail = useCallback(async (id: string) => {
    const detail = await getWhatsappConversation(id);
    setConvDetail(detail);
    if ((detail?.conversation?.unreadCount || 0) > 0) {
      await markWhatsappConversationRead(id).catch(() => undefined);
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)));
    }
  }, []);

  const loadTemplates = useCallback(async () => {
    const res = await listWhatsappTemplates();
    const list = res?.items || [];
    setTemplates(list);
    const approved = list.filter((t) => t.status === 'APPROVED');
    if (approved.length > 0) setSelectedTpl((prev) => prev || approved[0].name);
  }, []);

  const loadContacts = useCallback(async () => {
    const res = await listWhatsappContacts({ search: search || undefined });
    setContacts(res?.items || []);
  }, [search]);

  const loadHistory = useCallback(async () => {
    const res = await listWhatsappHistory({ search: search || undefined });
    setHistory(res?.items || []);
  }, [search]);

  const loadActive = useCallback(async () => {
    setError('');
    try {
      if (tab === 'inbox') {
        await Promise.all([loadInbox(), loadTemplates()]);
      } else if (tab === 'contacts') {
        await loadContacts();
      } else if (tab === 'templates') {
        await loadTemplates();
      } else {
        await loadHistory();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load WhatsApp data');
    }
  }, [tab, loadInbox, loadTemplates, loadContacts, loadHistory]);

  useEffect(() => {
    void loadActive();
  }, [loadActive]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId).catch((err: any) => setError(err?.message || 'Failed to load thread'));
    }
  }, [selectedId, loadDetail]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadActive();
    if (selectedId && tab === 'inbox') await loadDetail(selectedId).catch(() => undefined);
    setRefreshing(false);
  };

  const conv = convDetail?.conversation;
  const windowOpen = conv?.serviceWindowExpiresAt
    ? new Date(conv.serviceWindowExpiresAt).getTime() > Date.now()
    : false;

  useEffect(() => {
    if (conv && !windowOpen) setReplyMode('template');
  }, [conv?.id, windowOpen]);

  const approvedTemplates = useMemo(() => templates.filter((t) => t.status === 'APPROVED'), [templates]);

  const handleSendReply = async () => {
    if (!selectedId || sending) return;
    setSending(true);
    setError('');
    try {
      if (replyMode === 'template') {
        const tpl = approvedTemplates.find((t) => t.name === selectedTpl);
        await sendWhatsappConversationMessage(selectedId, {
          type: 'template',
          templateName: selectedTpl,
          languageCode: tpl?.language || 'en',
          components: [],
        });
      } else {
        if (!replyText.trim()) return;
        await sendWhatsappConversationMessage(selectedId, { type: 'text', textBody: replyText.trim() });
        setReplyText('');
      }
      await loadDetail(selectedId);
      await loadInbox();
    } catch (err: any) {
      setError(err?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  // Thread detail view inside Inbox tab
  if (tab === 'inbox' && selectedId && conv) {
    return (
      <View style={styles.screen}>
        <View style={styles.threadHeader}>
          <Pressable
            onPress={() => {
              setSelectedId(null);
              setConvDetail(null);
            }}
            style={styles.backBtn}
            hitSlop={10}
          >
            <Feather name="arrow-left" size={20} color={Colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.threadTitle} numberOfLines={1}>
              {conv.contactName || conv.phoneNumber}
            </Text>
            <Text style={styles.threadSub} numberOfLines={1}>
              {conv.phoneNumber} · {windowOpen ? '24h Window Open' : 'Template Required'}
            </Text>
          </View>
          <Pressable
            style={styles.statusBtn}
            onPress={async () => {
              await updateWhatsappConversation(conv.id, {
                status: conv.status === 'resolved' ? 'open' : 'resolved',
              });
              await loadDetail(conv.id);
              await loadInbox();
            }}
          >
            <Text style={styles.statusBtnText}>{conv.status === 'resolved' ? 'Reopen' : 'Resolve'}</Text>
          </Pressable>
        </View>

        {!!error && <Text style={styles.errBanner}>{error}</Text>}

        <FlatList
          data={convDetail?.messages || []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: Spacing.md, gap: 10 }}
          renderItem={({ item }) => {
            const isOut = item.direction === 'outbound';
            return (
              <View style={[styles.bubbleWrap, isOut ? styles.bubbleOutWrap : styles.bubbleInWrap]}>
                <View style={[styles.bubble, isOut ? styles.bubbleOut : styles.bubbleIn]}>
                  {!!item.templateName && (
                    <Text style={styles.tplBadge}>Template: {item.templateName}</Text>
                  )}
                  <Text style={styles.bubbleText}>{item.content || '—'}</Text>
                  {!!item.failureReason && (
                    <Text style={styles.failText}>Failed: {item.failureReason}</Text>
                  )}
                </View>
                <View style={styles.bubbleMeta}>
                  <Text style={styles.metaText}>{fmtTime(item.createdAt)}</Text>
                  {isOut && <Text style={styles.metaText}>{String(item.status || '').toUpperCase()}</Text>}
                  {item.status === 'failed' && (
                    <Pressable
                      onPress={async () => {
                        await retryWhatsappMessage(item.id);
                        await loadDetail(conv.id);
                      }}
                    >
                      <Text style={styles.retryLink}>Retry</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          }}
        />

        <View style={styles.composer}>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            <Pressable
              disabled={!windowOpen}
              style={[
                styles.miniPill,
                replyMode === 'text' && styles.miniPillActive,
                !windowOpen && { opacity: 0.45 },
              ]}
              onPress={() => setReplyMode('text')}
            >
              <Text style={[styles.miniPillText, replyMode === 'text' && styles.miniPillTextActive]}>Text</Text>
            </Pressable>
            <Pressable
              style={[styles.miniPill, replyMode === 'template' && styles.miniPillActive]}
              onPress={() => setReplyMode('template')}
            >
              <Text style={[styles.miniPillText, replyMode === 'template' && styles.miniPillTextActive]}>
                Approved Template
              </Text>
            </Pressable>
          </View>

          {replyMode === 'text' ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={replyText}
                onChangeText={setReplyText}
                placeholder={windowOpen ? 'Type a WhatsApp reply…' : '24h window closed — use Template'}
                editable={windowOpen}
              />
              <Pressable
                style={[styles.sendBtn, (!windowOpen || sending || !replyText.trim()) && { opacity: 0.5 }]}
                disabled={!windowOpen || sending || !replyText.trim()}
                onPress={handleSendReply}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Feather name="send" size={16} color="#fff" />
                )}
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {approvedTemplates.map((t) => (
                  <Pressable
                    key={t.id || t.name}
                    style={[styles.miniPill, selectedTpl === t.name && styles.miniPillActive]}
                    onPress={() => setSelectedTpl(t.name)}
                  >
                    <Text style={[styles.miniPillText, selectedTpl === t.name && styles.miniPillTextActive]}>
                      {t.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable
                style={[styles.sendBtn, { alignSelf: 'flex-end', paddingHorizontal: 16 }, (!selectedTpl || sending) && { opacity: 0.5 }]}
                disabled={!selectedTpl || sending}
                onPress={handleSendReply}
              >
                <Text style={{ color: '#fff', fontFamily: FontFamily.sansSemiBold, fontSize: 13 }}>
                  {sending ? 'Sending…' : 'Send Template'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <V101Header title="WhatsApp" showBell={false} showAvatar />

      <View style={styles.tabBar}>
        {(['inbox', 'contacts', 'templates', 'history'] as TabKey[]).map((key) => (
          <Pressable
            key={key}
            style={[styles.tabItem, tab === key && styles.tabItemActive]}
            onPress={() => setTab(key)}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>
              {key.charAt(0).toUpperCase() + key.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.searchWrap}>
        <TextInput
          style={styles.input}
          value={search}
          onChangeText={setSearch}
          placeholder={`Search ${tab}…`}
        />
      </View>

      {!!error && <Text style={styles.errBanner}>{error}</Text>}

      {tab === 'inbox' && (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={{ padding: Spacing.md, gap: 10 }}
          ListEmptyComponent={<Text style={styles.emptyText}>No conversations yet.</Text>}
          renderItem={({ item }) => (
            <Pressable style={styles.card} onPress={() => setSelectedId(item.id)}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.cardTitle}>{item.contactName || item.phoneNumber}</Text>
                {(item.unreadCount || 0) > 0 && (
                  <View style={styles.unreadPill}>
                    <Text style={styles.unreadText}>{item.unreadCount}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.cardSub} numberOfLines={1}>
                {item.lastMessagePreview || 'No messages yet'}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                <Text style={styles.cardMeta}>{item.phoneNumber}</Text>
                <Text style={styles.cardMeta}>{fmtTime(item.lastMessageAt)}</Text>
              </View>
            </Pressable>
          )}
        />
      )}

      {tab === 'contacts' && (
        <FlatList
          data={contacts}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={{ padding: Spacing.md, gap: 10 }}
          ListEmptyComponent={<Text style={styles.emptyText}>No WhatsApp contacts yet.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{item.displayName || item.profileName || '—'}</Text>
                  <Text style={styles.cardMeta}>{item.phoneNumber}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    disabled={item.optedOut}
                    style={[styles.miniPill, styles.miniPillActive, item.optedOut && { opacity: 0.4 }]}
                    onPress={() => setSendTarget(item)}
                  >
                    <Text style={[styles.miniPillText, styles.miniPillTextActive]}>Message</Text>
                  </Pressable>
                  <Pressable
                    style={styles.miniPill}
                    onPress={async () => {
                      const next = !item.optedOut;
                      await upsertWhatsappContact({
                        phone: item.phoneDigits || item.phoneNumber || '',
                        optedOut: next,
                        consentStatus: next ? 'opted_out' : 'opted_in',
                      });
                      await loadContacts();
                    }}
                  >
                    <Text style={styles.miniPillText}>{item.optedOut ? 'Opt In' : 'Opt Out'}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )}
        />
      )}

      {tab === 'templates' && (
        <FlatList
          data={templates}
          keyExtractor={(item) => item.id || `${item.name}:${item.language}`}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={{ padding: Spacing.md, gap: 10 }}
          ListHeaderComponent={
            <Pressable
              style={[styles.syncBtn, syncingTpls && { opacity: 0.6 }]}
              disabled={syncingTpls}
              onPress={async () => {
                setSyncingTpls(true);
                await syncWhatsappTemplates().catch(() => undefined);
                await loadTemplates();
                setSyncingTpls(false);
              }}
            >
              <Feather name="refresh-cw" size={14} color={Colors.primary} />
              <Text style={{ fontFamily: FontFamily.sansSemiBold, fontSize: 12.5, color: Colors.primary }}>
                {syncingTpls ? 'Syncing from Meta…' : 'Sync Templates from Meta'}
              </Text>
            </Pressable>
          }
          ListEmptyComponent={<Text style={styles.emptyText}>No templates found.</Text>}
          renderItem={({ item }) => {
            const body = item.components?.find((c) => c.type === 'BODY')?.text || '';
            return (
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.cardTitle}>{item.name}</Text>
                  <Text style={[styles.statusTag, item.status === 'APPROVED' && { color: Colors.primary }]}>
                    {item.status}
                  </Text>
                </View>
                <Text style={styles.cardMeta}>
                  {item.category} · {item.language}
                </Text>
                {!!body && <Text style={[styles.cardSub, { marginTop: 6 }]}>{body}</Text>}
              </View>
            );
          }}
        />
      )}

      {tab === 'history' && (
        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={{ padding: Spacing.md, gap: 10 }}
          ListEmptyComponent={<Text style={styles.emptyText}>No message history yet.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.cardTitle}>
                  {item.direction === 'inbound' ? '← ' : '→ '}
                  {item.contactName || item.phoneNumber}
                </Text>
                <Text style={styles.statusTag}>{String(item.status || '').toUpperCase()}</Text>
              </View>
              <Text style={styles.cardSub} numberOfLines={2}>
                {item.templateName ? `Template: ${item.templateName}` : item.content || item.messageType}
              </Text>
              <Text style={[styles.cardMeta, { marginTop: 4 }]}>{fmtTime(item.sentAt || item.createdAt)}</Text>
            </View>
          )}
        />
      )}

      <WhatsappSendSheet
        visible={Boolean(sendTarget)}
        onClose={() => setSendTarget(null)}
        recipientName={sendTarget?.displayName}
        recipientPhone={sendTarget?.phoneNumber}
        sourceModule="mobile_whatsapp_contacts"
        relatedEntityId={sendTarget?.id}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: Spacing.sm,
  },
  tabItem: { flex: 1, paddingVertical: 11, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabItemActive: { borderBottomColor: Colors.primary },
  tabText: { fontFamily: FontFamily.sansSemiBold, fontSize: 12.5, color: Colors.textMuted },
  tabTextActive: { color: Colors.primary },
  searchWrap: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FontFamily.sans,
    fontSize: 13.5,
    color: Colors.text,
  },
  errBanner: {
    marginHorizontal: Spacing.md,
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    color: '#B5472B',
    fontFamily: FontFamily.sansMedium,
    fontSize: 12.5,
  },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 12,
  },
  cardTitle: { fontFamily: FontFamily.sansBold, fontSize: 14, color: Colors.text },
  cardSub: { fontFamily: FontFamily.sans, fontSize: 12.5, color: Colors.textMuted, marginTop: 3 },
  cardMeta: { fontFamily: FontFamily.sans, fontSize: 11, color: Colors.textMuted },
  unreadPill: {
    backgroundColor: Colors.primary,
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  unreadText: { color: '#fff', fontFamily: FontFamily.sansBold, fontSize: 10.5 },
  emptyText: { textAlign: 'center', marginTop: 32, color: Colors.textMuted, fontFamily: FontFamily.sans },
  threadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { padding: 4 },
  threadTitle: { fontFamily: FontFamily.sansBold, fontSize: 15, color: Colors.text },
  threadSub: { fontFamily: FontFamily.sans, fontSize: 11.5, color: Colors.textMuted },
  statusBtn: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#fff',
  },
  statusBtnText: { fontFamily: FontFamily.sansSemiBold, fontSize: 12, color: Colors.text },
  bubbleWrap: { maxWidth: '82%' },
  bubbleOutWrap: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubbleInWrap: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: Colors.border },
  bubbleOut: { backgroundColor: '#E4EEE9' },
  bubbleIn: { backgroundColor: '#FFFFFF' },
  bubbleText: { fontFamily: FontFamily.sans, fontSize: 13.5, color: Colors.text },
  tplBadge: { fontFamily: FontFamily.sansBold, fontSize: 10.5, color: Colors.primary, marginBottom: 3 },
  failText: { fontFamily: FontFamily.sans, fontSize: 11, color: '#B5472B', marginTop: 4 },
  bubbleMeta: { flexDirection: 'row', gap: 8, marginTop: 3 },
  metaText: { fontFamily: FontFamily.sans, fontSize: 10, color: Colors.textMuted },
  retryLink: { fontFamily: FontFamily.sansBold, fontSize: 10.5, color: '#B5472B', textDecorationLine: 'underline' },
  composer: {
    padding: Spacing.md,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  miniPill: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  miniPillActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  miniPillText: { fontFamily: FontFamily.sansSemiBold, fontSize: 12, color: Colors.text },
  miniPillTextActive: { color: '#FFFFFF' },
  sendBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    marginBottom: 4,
  },
  statusTag: { fontFamily: FontFamily.sansBold, fontSize: 11, color: Colors.textMuted },
});
