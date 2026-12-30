import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Spacing } from './theme';
import { openExternalWhatsApp } from './v101/V101UI';
import {
  listWhatsappTemplates,
  sendWhatsappDirectMessage,
  type WhatsappTemplate,
} from '../services/whatsapp';

export interface WhatsappSendSheetProps {
  visible: boolean;
  onClose: () => void;
  recipientName?: string;
  recipientPhone?: string;
  defaultText?: string;
  sourceModule?: string;
  relatedEntityId?: string | null;
  relatedEntityType?: string | null;
  onSent?: () => void;
}

export function WhatsappSendSheet({
  visible,
  onClose,
  recipientName = '',
  recipientPhone = '',
  defaultText = '',
  sourceModule = 'mobile_crm',
  relatedEntityId = null,
  relatedEntityType = null,
  onSent,
}: WhatsappSendSheetProps) {
  const [phone, setPhone] = useState(recipientPhone);
  const [mode, setMode] = useState<'template' | 'text'>('template');
  const [templates, setTemplates] = useState<WhatsappTemplate[]>([]);
  const [selectedTpl, setSelectedTpl] = useState('');
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const [textBody, setTextBody] = useState(defaultText);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!visible) return;
    setPhone(recipientPhone || '');
    setTextBody(defaultText || '');
    setError('');
    setSuccess('');
    void listWhatsappTemplates()
      .then((res) => {
        const approved = (res?.items || []).filter((t) => t.status === 'APPROVED');
        setTemplates(approved);
        if (approved.length > 0) setSelectedTpl((prev) => prev || approved[0].name);
      })
      .catch(() => undefined);
  }, [visible, recipientPhone, defaultText]);

  const activeTpl = useMemo(() => templates.find((t) => t.name === selectedTpl), [templates, selectedTpl]);
  const bodyText = useMemo(
    () => activeTpl?.components?.find((c) => c.type === 'BODY')?.text || '',
    [activeTpl],
  );
  const varIndices = useMemo(() => {
    const matches = String(bodyText).match(/\{\{\d+\}\}/g) || [];
    return Array.from(new Set(matches.map((m) => m.replace(/\D/g, '')))).sort();
  }, [bodyText]);

  const handleSend = async () => {
    if (!phone.trim()) {
      setError('Enter a recipient phone number.');
      return;
    }
    setSending(true);
    setError('');
    setSuccess('');
    try {
      const components =
        mode === 'template' && varIndices.length > 0
          ? [
              {
                type: 'body',
                parameters: varIndices.map((idx) => ({
                  type: 'text',
                  text: varValues[idx] || recipientName || '-',
                })),
              },
            ]
          : [];
      const res = await sendWhatsappDirectMessage({
        to: phone.trim(),
        type: mode,
        ...(mode === 'template'
          ? { templateName: selectedTpl, languageCode: activeTpl?.language || 'en', components }
          : { textBody: textBody.trim() }),
        sourceModule,
        relatedEntityId,
        relatedEntityType,
      });
      if (res?.status === 'failed') {
        setError('Message logged as failed — check WhatsApp Settings or 24h window.');
      } else {
        setSuccess('Sent via Grid WhatsApp Cloud API.');
        onSent?.();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to send WhatsApp message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Send via Grid WhatsApp</Text>
              {!!recipientName && <Text style={styles.sub}>{recipientName}</Text>}
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={20} color={Colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={{ gap: 12 }}>
            <View>
              <Text style={styles.label}>RECIPIENT PHONE</Text>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={setPhone}
                placeholder="+919876543210"
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.modeRow}>
              <Pressable
                style={[styles.modeBtn, mode === 'template' && styles.modeBtnActive]}
                onPress={() => setMode('template')}
              >
                <Text style={[styles.modeText, mode === 'template' && styles.modeTextActive]}>
                  Approved Template
                </Text>
              </Pressable>
              <Pressable
                style={[styles.modeBtn, mode === 'text' && styles.modeBtnActive]}
                onPress={() => setMode('text')}
              >
                <Text style={[styles.modeText, mode === 'text' && styles.modeTextActive]}>
                  Text (24h Window)
                </Text>
              </Pressable>
            </View>

            {mode === 'template' ? (
              <>
                <View>
                  <Text style={styles.label}>TEMPLATE</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {templates.length === 0 ? (
                      <Text style={styles.muted}>No approved templates synced</Text>
                    ) : (
                      templates.map((t) => (
                        <Pressable
                          key={t.id || t.name}
                          style={[styles.chip, selectedTpl === t.name && styles.chipActive]}
                          onPress={() => setSelectedTpl(t.name)}
                        >
                          <Text style={[styles.chipText, selectedTpl === t.name && styles.chipTextActive]}>
                            {t.name}
                          </Text>
                        </Pressable>
                      ))
                    )}
                  </ScrollView>
                </View>

                {!!bodyText && (
                  <View style={styles.previewBox}>
                    <Text style={styles.previewText}>{bodyText}</Text>
                  </View>
                )}

                {varIndices.map((idx) => (
                  <View key={idx}>
                    <Text style={styles.label}>{`VARIABLE {{${idx}}}`}</Text>
                    <TextInput
                      style={styles.input}
                      value={varValues[idx] || ''}
                      onChangeText={(val) => setVarValues((p) => ({ ...p, [idx]: val }))}
                      placeholder={`Value for {{${idx}}}`}
                    />
                  </View>
                ))}
              </>
            ) : (
              <View>
                <Text style={styles.label}>MESSAGE</Text>
                <TextInput
                  style={[styles.input, { minHeight: 92, textAlignVertical: 'top' }]}
                  value={textBody}
                  onChangeText={setTextBody}
                  placeholder="Type your WhatsApp message…"
                  multiline
                />
              </View>
            )}

            {!!error && <Text style={styles.errText}>{error}</Text>}
            {!!success && <Text style={styles.okText}>{success}</Text>}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() => openExternalWhatsApp(phone, textBody)}
              style={styles.extBtn}
            >
              <Text style={styles.extText}>External WhatsApp</Text>
            </Pressable>
            <Pressable
              style={[styles.sendBtn, (sending || (mode === 'template' && !selectedTpl)) && { opacity: 0.5 }]}
              disabled={sending || (mode === 'template' && !selectedTpl)}
              onPress={handleSend}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.sendText}>Send via Grid</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: '86%',
    borderTopWidth: 1,
    borderColor: Colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { fontFamily: FontFamily.sansBold, fontSize: 16, color: Colors.text },
  sub: { fontFamily: FontFamily.sans, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  body: { paddingHorizontal: Spacing.lg, paddingVertical: 14 },
  label: {
    fontFamily: FontFamily.sansBold,
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: Colors.textMuted,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FontFamily.sans,
    fontSize: 13.5,
    color: Colors.text,
    backgroundColor: '#FFFFFF',
  },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  modeBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  modeText: { fontFamily: FontFamily.sansSemiBold, fontSize: 12.5, color: Colors.text },
  modeTextActive: { color: '#FFFFFF' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  chipActive: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  chipText: { fontFamily: FontFamily.sansSemiBold, fontSize: 12, color: Colors.text },
  chipTextActive: { color: Colors.primary },
  previewBox: {
    backgroundColor: '#FAF7F0',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 10,
  },
  previewText: { fontFamily: FontFamily.sans, fontSize: 12.5, color: Colors.text },
  muted: { fontFamily: FontFamily.sans, fontSize: 12.5, color: Colors.textMuted },
  errText: { fontFamily: FontFamily.sansMedium, fontSize: 12.5, color: '#B5472B' },
  okText: { fontFamily: FontFamily.sansMedium, fontSize: 12.5, color: Colors.primary },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 10,
  },
  extBtn: { paddingVertical: 8, paddingHorizontal: 4 },
  extText: { fontFamily: FontFamily.sansMedium, fontSize: 12.5, color: Colors.textMuted, textDecorationLine: 'underline' },
  sendBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  sendText: { fontFamily: FontFamily.sansBold, fontSize: 13.5, color: '#FFFFFF' },
});
