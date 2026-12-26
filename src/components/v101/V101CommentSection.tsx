import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius } from '../theme';
import { AvatarCircle, SegmentedTabs, TagPill, V101Card } from './V101UI';
import { personByName, V101_PEOPLE } from '../../v101/store';
import type { CommentItem } from '../../v101/types';

const EMOJIS = ['👍', '✅', '🙏', '👀', '🎉', '❤️'];

export function V101CommentSection({
  comments,
  currentUser,
  canInternal,
  mentionPeople,
  onAddComment,
  onToggleReaction,
}: {
  comments: CommentItem[];
  currentUser: string;
  canInternal: boolean;
  mentionPeople?: Array<{ n: string; r: string; c?: string }>;
  onAddComment: (text: string, opts?: { files?: string[]; internal?: boolean; parentId?: string }) => void;
  onToggleReaction: (commentId: string, emoji: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'c' | 's'>('all');
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(false);
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [showMentionList, setShowMentionList] = useState(false);

  const visible = useMemo(
    () =>
      (comments || []).filter(c => {
        if (c.internal && !canInternal) return false;
        if (filter === 'c') return !c.sys;
        if (filter === 's') return !!c.sys;
        return true;
      }),
    [comments, canInternal, filter],
  );

  const commentCount = (comments || []).filter(c => !c.sys && !c.del && (!c.internal || canInternal)).length;

  function handleSend() {
    if (!text.trim() && !files.length) {
      Alert.alert('Empty note', 'Write a comment or attach a file first.');
      return;
    }
    onAddComment(text.trim(), { files, internal: !replyTo && internal, parentId: replyTo?.id });
    setText('');
    setFiles([]);
    setReplyTo(null);
    setInternal(false);
    setShowMentionList(false);
  }

  return (
    <V101Card>
      <View style={styles.hdrRow}>
        <Text style={styles.hdrTitle}>Comments ({commentCount})</Text>
        <View style={{ width: 190 }}>
          <SegmentedTabs
            small
            value={filter}
            onChange={setFilter}
            options={[
              { key: 'all', label: 'All' },
              { key: 'c', label: 'Comments' },
              { key: 's', label: 'Updates' },
            ]}
          />
        </View>
      </View>

      <View style={styles.list}>
        {visible.length === 0 ? (
          <Text style={styles.empty}>Nothing here yet.</Text>
        ) : (
          visible.map(c => {
            if (c.sys) {
              return (
                <View key={c.id} style={styles.sysRow}>
                  <View style={styles.sysIcon}>
                    <Feather name="activity" size={11} color={Colors.primary} />
                  </View>
                  <Text style={styles.sysText}>
                    <Text style={{ fontFamily: FontFamily.bold }}>{c.by}</Text> {c.text} · {c.at}
                  </Text>
                </View>
              );
            }

            const p = personByName(c.by);
            const reactionKeys = Object.keys(c.re || {}).filter(k => (c.re?.[k]?.length || 0) > 0);
            return (
              <View key={c.id} style={[styles.cmtBox, c.internal && styles.cmtInternal]}>
                <AvatarCircle name={c.by} color={p.c} size={28} />
                <View style={{ flex: 1 }}>
                  <View style={styles.cmtMeta}>
                    <Text style={styles.cmtBy}>{c.by}</Text>
                    <TagPill label={p.r} tone={p.r === 'Admin' ? 'gld' : p.r === 'Manager' ? 'blue' : 'gry'} />
                    {c.internal ? <TagPill label="Internal note" tone="ter" /> : null}
                    <Text style={styles.cmtWhen}>{c.at}</Text>
                  </View>

                  <Text style={styles.cmtBody}>{c.text}</Text>

                  {c.files && c.files.length > 0 ? (
                    <View style={styles.fileRow}>
                      {c.files.map((fn, fi) => (
                        <View key={`${fn}-${fi}`} style={styles.fileChip}>
                          <Feather name="paperclip" size={11} color={Colors.primary} />
                          <Text style={styles.fileName}>{fn}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View style={styles.reactRow}>
                    {reactionKeys.map(em => {
                      const users = c.re?.[em] || [];
                      const mine = users.includes(currentUser);
                      return (
                        <Pressable
                          key={em}
                          style={[styles.reactPill, mine && styles.reactPillMine]}
                          onPress={() => onToggleReaction(c.id, em)}
                        >
                          <Text style={styles.reactText}>{em} {users.length}</Text>
                        </Pressable>
                      );
                    })}
                    {EMOJIS.slice(0, 3).map(em => (
                      <Pressable key={`add-${em}`} style={styles.reactQuick} onPress={() => onToggleReaction(c.id, em)}>
                        <Text style={{ fontSize: 12 }}>{em}</Text>
                      </Pressable>
                    ))}
                    <Pressable style={styles.replyBtn} onPress={() => setReplyTo(c)}>
                      <Feather name="corner-up-left" size={12} color={Colors.primary} />
                      <Text style={styles.replyTxt}>Reply</Text>
                    </Pressable>
                  </View>

                  {(c.rp || []).map(rep => {
                    const rpPerson = personByName(rep.by);
                    return (
                      <View key={rep.id} style={styles.replyCard}>
                        <AvatarCircle name={rep.by} color={rpPerson.c} size={22} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cmtBy}>{rep.by} <Text style={styles.cmtWhen}>· {rep.at}</Text></Text>
                          <Text style={styles.cmtBody}>{rep.text}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Composer */}
      <View style={styles.composer}>
        {replyTo ? (
          <View style={styles.replyBanner}>
            <Text style={styles.replyBannerTxt}>Replying to {replyTo.by}</Text>
            <Pressable onPress={() => setReplyTo(null)}>
              <Text style={styles.cancelReply}>Cancel</Text>
            </Pressable>
          </View>
        ) : null}

        {showMentionList ? (
          <View style={styles.mentionBox}>
            {(mentionPeople && mentionPeople.length ? mentionPeople : V101_PEOPLE).slice(0, 5).map(mp => (
              <Pressable
                key={mp.n}
                style={styles.mentionRow}
                onPress={() => {
                  setText(t => (t.endsWith('@') ? `${t}${mp.n} ` : `${t}@${mp.n} `));
                  setShowMentionList(false);
                }}
              >
                <AvatarCircle name={mp.n} color={mp.c || Colors.primary} size={20} />
                <Text style={styles.mentionName}>{mp.n}</Text>
                <Text style={styles.mentionRole}>{mp.r}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <TextInput
          style={styles.input}
          multiline
          value={text}
          onChangeText={t => {
            setText(t);
            if (t.endsWith('@')) setShowMentionList(true);
            else if (!t.includes('@')) setShowMentionList(false);
          }}
          placeholder={replyTo ? 'Write a reply…' : 'Write a comment… type @ to mention'}
          placeholderTextColor={Colors.textLight}
        />

        {files.length > 0 ? (
          <View style={styles.fileRow}>
            {files.map((f, i) => (
              <Pressable key={`${f}-${i}`} style={styles.fileChip} onPress={() => setFiles(cur => cur.filter((_, k) => k !== i))}>
                <Text style={styles.fileName}>{f} ×</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.tbRow}>
          <Pressable style={styles.tbBtn} onPress={() => setText(t => `${t}**bold** `)}>
            <Text style={styles.tbTxt}>B</Text>
          </Pressable>
          <Pressable style={styles.tbBtn} onPress={() => setShowMentionList(v => !v)}>
            <Text style={styles.tbTxt}>@</Text>
          </Pressable>
          <Pressable style={styles.tbBtn} onPress={() => setFiles(cur => [...cur, 'site_photo.jpg'])}>
            <Feather name="paperclip" size={14} color={Colors.textMuted} />
          </Pressable>
          <Pressable style={styles.tbBtn} onPress={() => setFiles(cur => [...cur, 'Voice note · 0:18'])}>
            <Feather name="mic" size={14} color={Colors.textMuted} />
          </Pressable>
          {canInternal && !replyTo ? (
            <Pressable style={[styles.intPill, internal && styles.intPillOn]} onPress={() => setInternal(v => !v)}>
              <Feather name="lock" size={11} color={internal ? '#FFF' : Colors.textMuted} />
              <Text style={[styles.intTxt, internal && { color: '#FFF' }]}>Internal</Text>
            </Pressable>
          ) : null}
          <View style={{ flex: 1 }} />
          <Pressable style={styles.sendBtn} onPress={handleSend}>
            <Feather name="send" size={13} color="#FFF" />
            <Text style={styles.sendTxt}>{replyTo ? 'Reply' : 'Send'}</Text>
          </Pressable>
        </View>
      </View>
    </V101Card>
  );
}

const styles = StyleSheet.create({
  hdrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  hdrTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 13.5,
    color: Colors.text,
  },
  list: {
    gap: 8,
  },
  empty: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
    paddingVertical: 10,
  },
  sysRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  sysIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sysText: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  cmtBox: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  cmtInternal: {
    backgroundColor: '#FFF9EC',
    padding: 8,
    borderRadius: Radius.md,
  },
  cmtMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  cmtBy: {
    fontFamily: FontFamily.bold,
    fontSize: 12.5,
    color: Colors.text,
  },
  cmtWhen: {
    fontFamily: FontFamily.regular,
    fontSize: 10.5,
    color: Colors.textMuted,
  },
  cmtBody: {
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.textInk,
    lineHeight: 18,
    marginTop: 4,
  },
  fileRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.cream,
    borderRadius: Radius.xs,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  fileName: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: Colors.primary,
  },
  reactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 7,
  },
  reactPill: {
    backgroundColor: Colors.cream,
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  reactPillMine: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  reactText: {
    fontSize: 11,
    fontFamily: FontFamily.semibold,
    color: Colors.text,
  },
  reactQuick: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    opacity: 0.7,
  },
  replyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 4,
  },
  replyTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  replyCard: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 8,
    paddingTop: 6,
    paddingLeft: 8,
    borderLeftWidth: 2,
    borderLeftColor: Colors.border,
  },
  composer: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.cream,
    padding: 8,
  },
  replyBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 6,
    marginBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  replyBannerTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.primary },
  cancelReply: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.red },
  mentionBox: {
    backgroundColor: '#FFF',
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 6,
    padding: 4,
  },
  mentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 6,
  },
  mentionName: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, flex: 1 },
  mentionRole: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted },
  input: {
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.text,
    minHeight: 48,
    textAlignVertical: 'top',
  },
  tbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  tbBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  tbTxt: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  intPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  intPillOn: { backgroundColor: Colors.amber, borderColor: Colors.amber },
  intTxt: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.textMuted },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  sendTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: '#FFF' },
});
