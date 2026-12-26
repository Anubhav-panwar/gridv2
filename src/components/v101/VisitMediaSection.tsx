import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius } from '../theme';
import { TagPill, V101Card } from './V101UI';
import { getFilePreviewSource, normalizeUploadMimeType } from '../../services/files';
import {
  persistMediaToDocuments,
  type OfflineMediaDraft,
} from '../../field-activity/offlineQueue';
import type { ServerComment, ServerNote } from '../../services/collaboration';

function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function VisitMediaComposer({
  photos,
  onChangePhotos,
  voiceNote,
  onChangeVoiceNote,
  disabled = false,
}: {
  photos: OfflineMediaDraft[];
  onChangePhotos: React.Dispatch<React.SetStateAction<OfflineMediaDraft[]>>;
  voiceNote: OfflineMediaDraft | null;
  onChangeVoiceNote: (next: OfflineMediaDraft | null) => void;
  disabled?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [playingUri, setPlayingUri] = useState<string | null>(null);
  const streamRef = useRef<any>(null);
  const playerRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      try {
        streamRef.current?.stop?.();
      } catch {}
      try {
        playerRef.current?.remove?.();
      } catch {}
    };
  }, []);

  async function addImageAsset(asset: { uri: string; fileName?: string | null; mimeType?: string | null }) {
    const ext = asset.uri.split('.').pop()?.split('?')[0]?.toLowerCase() || 'jpg';
    const rawName = asset.fileName || `visit_photo_${Date.now()}.${ext === 'png' || ext === 'webp' ? ext : 'jpg'}`;
    const mimeType = normalizeUploadMimeType(rawName, asset.mimeType || undefined);
    const saved = await persistMediaToDocuments({
      uri: asset.uri,
      name: rawName,
      mimeType: mimeType.startsWith('image/') ? mimeType : 'image/jpeg',
      kind: 'photo',
    });
    onChangePhotos(prev => [...prev, saved]);
  }

  async function handleTakePhoto() {
    if (disabled) return;
    try {
      const ImagePicker = await import('expo-image-picker');
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Camera permission required', 'Allow camera access to take site photos.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
      if (!res.canceled && res.assets?.[0]) {
        await addImageAsset(res.assets[0]);
      }
    } catch {
      Alert.alert('Camera unavailable', 'Could not open camera on this device.');
    }
  }

  async function handlePickGallery() {
    if (disabled) return;
    try {
      const ImagePicker = await import('expo-image-picker');
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });
      if (!res.canceled && res.assets?.[0]) {
        await addImageAsset(res.assets[0]);
      }
    } catch {
      Alert.alert('Gallery unavailable', 'Could not open photo library.');
    }
  }

  async function handleStartVoice() {
    if (disabled || recording) return;
    if (Platform.OS === 'web') {
      Alert.alert('Voice recording', 'Record voice notes on Android or iOS mobile devices.');
      return;
    }
    try {
      const Audio = await import('expo-audio');
      const perm = await Audio.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone permission required', 'Allow microphone access to record a visit voice note.');
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      // Backend /files strictly accepts audio/wav, audio/mpeg, or audio/webm (not m4a).
      // expo-audio AudioStream writes PCM into a standard WAV container on both Android & iOS.
      const stream = new Audio.AudioModule.AudioStream({
        sampleRate: 16000,
        channels: 1,
        encoding: 'int16',
      });
      streamRef.current = stream;
      await stream.start();
      await stream.startFileRecordingAsync({
        format: 'wav',
        directory: 'document',
      });
      recordStartRef.current = Date.now();
      setRecordSecs(0);
      setRecording(true);
      timerRef.current = setInterval(() => {
        setRecordSecs(Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000)));
      }, 500);
    } catch (err) {
      try {
        streamRef.current?.stop?.();
      } catch {}
      streamRef.current = null;
      Alert.alert(
        'Recording unavailable',
        err instanceof Error ? err.message : 'Unable to start voice recording.',
      );
    }
  }

  async function handleStopVoice() {
    if (!recording || !streamRef.current) return;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const stream = streamRef.current;
    streamRef.current = null;
    setRecording(false);
    try {
      const rec = await stream.stopFileRecordingAsync();
      try {
        stream.stop();
      } catch {}
      const Audio = await import('expo-audio');
      await Audio.setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      }).catch(() => undefined);

      const dur = Math.max(1, Math.round(rec.duration || (Date.now() - recordStartRef.current) / 1000));
      const saved = await persistMediaToDocuments({
        uri: rec.uri,
        name: `visit_voice_${Date.now()}.wav`,
        mimeType: 'audio/wav',
        kind: 'voice',
        durationSec: dur,
      });
      onChangeVoiceNote(saved);
    } catch (err) {
      Alert.alert(
        'Voice save failed',
        err instanceof Error ? err.message : 'Could not finalize voice recording.',
      );
    }
  }

  async function handleTogglePreviewVoice() {
    if (!voiceNote?.uri) return;
    try {
      const Audio = await import('expo-audio');
      if (playingUri === voiceNote.uri && playerRef.current) {
        playerRef.current.pause?.();
        setPlayingUri(null);
        return;
      }
      try {
        playerRef.current?.remove?.();
      } catch {}
      const player = Audio.createAudioPlayer({ uri: voiceNote.uri });
      playerRef.current = player;
      setPlayingUri(voiceNote.uri);
      player.play();
      const checkMs = Math.max(1500, ((voiceNote.durationSec || 5) + 1) * 1000);
      setTimeout(() => {
        if (!player.playing) setPlayingUri(cur => (cur === voiceNote.uri ? null : cur));
      }, checkMs);
    } catch {
      setPlayingUri(null);
      Alert.alert('Playback unavailable', 'Could not play local voice note.');
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.btnRow}>
        <Pressable style={styles.mediaBtn} onPress={() => void handleTakePhoto()} disabled={disabled}>
          <Feather name="camera" size={14} color={Colors.primary} />
          <Text style={styles.mediaBtnTxt}>Camera</Text>
        </Pressable>
        <Pressable style={styles.mediaBtn} onPress={() => void handlePickGallery()} disabled={disabled}>
          <Feather name="image" size={14} color={Colors.primary} />
          <Text style={styles.mediaBtnTxt}>Gallery</Text>
        </Pressable>
        <Pressable
          style={[styles.mediaBtn, recording && styles.mediaBtnRecording]}
          onPress={() => (recording ? void handleStopVoice() : void handleStartVoice())}
          disabled={disabled}
        >
          <Feather name={recording ? 'square' : 'mic'} size={14} color={recording ? '#FFF' : Colors.terracotta} />
          <Text style={[styles.mediaBtnTxt, recording && { color: '#FFF' }]}>
            {recording ? `Stop ${fmtDuration(recordSecs)}` : 'Voice note'}
          </Text>
        </Pressable>
      </View>

      {photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
          {photos.map(p => (
            <View key={p.localId} style={styles.thumbWrap}>
              <Image source={{ uri: p.uri }} style={styles.thumbImg} />
              <Pressable
                style={styles.thumbRemove}
                onPress={() => onChangePhotos(cur => cur.filter(x => x.localId !== p.localId))}
              >
                <Feather name="x" size={11} color="#FFF" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}

      {voiceNote && (
        <View style={styles.voiceChip}>
          <Pressable style={styles.voicePlayBtn} onPress={() => void handleTogglePreviewVoice()}>
            <Feather
              name={playingUri === voiceNote.uri ? 'pause' : 'play'}
              size={13}
              color="#FFF"
            />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.voiceTitle}>Voice note recorded (WAV)</Text>
            <Text style={styles.voiceSub}>
              {voiceNote.durationSec ? fmtDuration(voiceNote.durationSec) : 'Audio clip'} · Ready to upload
            </Text>
          </View>
          <Pressable onPress={() => onChangeVoiceNote(null)} hitSlop={8}>
            <Feather name="trash-2" size={15} color={Colors.red} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

export function VisitMediaViewer({
  attachmentIds = [],
  comments = [],
  notes = [],
}: {
  attachmentIds?: string[];
  comments?: ServerComment[];
  notes?: ServerNote[];
}) {
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const playerRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      try {
        playerRef.current?.remove?.();
      } catch {}
    };
  }, []);

  const allPhotoIds = Array.from(
    new Set([
      ...attachmentIds,
      ...comments.flatMap(c => c.attachmentIds || []),
      ...notes.flatMap(n => n.attachmentIds || []),
    ]),
  ).filter(Boolean);

  const voiceEntries = comments
    .filter(c => Boolean(c.voiceFileId))
    .map(c => ({ commentId: c.id, fileId: c.voiceFileId!, text: c.text, createdAt: c.createdAt }));

  async function togglePlayRemote(fileId: string) {
    try {
      const Audio = await import('expo-audio');
      if (playingId === fileId && playerRef.current) {
        playerRef.current.pause?.();
        setPlayingId(null);
        return;
      }
      try {
        playerRef.current?.remove?.();
      } catch {}
      const src = getFilePreviewSource(fileId);
      const player = Audio.createAudioPlayer(src);
      playerRef.current = player;
      setPlayingId(fileId);
      player.play();
    } catch {
      setPlayingId(null);
      Alert.alert('Audio error', 'Unable to stream this voice note.');
    }
  }

  return (
    <View style={{ gap: 10 }}>
      {allPhotoIds.length > 0 && (
        <View>
          <Text style={styles.viewerLabel}>Photos & attachments ({allPhotoIds.length})</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
            {allPhotoIds.map(fid => {
              const src = getFilePreviewSource(fid);
              return (
                <Pressable key={fid} style={styles.thumbWrap} onPress={() => setPreviewFileId(fid)}>
                  <Image source={src} style={styles.thumbImg} />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {voiceEntries.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text style={styles.viewerLabel}>Voice notes ({voiceEntries.length})</Text>
          {voiceEntries.map(v => (
            <View key={v.commentId} style={styles.voiceChip}>
              <Pressable style={styles.voicePlayBtn} onPress={() => void togglePlayRemote(v.fileId)}>
                <Feather name={playingId === v.fileId ? 'pause' : 'play'} size={13} color="#FFF" />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={styles.voiceTitle}>Visit voice note</Text>
                {v.text ? <Text style={styles.voiceSub} numberOfLines={1}>{v.text}</Text> : null}
              </View>
              <TagPill label="WAV" tone="blue" />
            </View>
          ))}
        </View>
      )}

      {(notes.length > 0 || comments.some(c => c.text && !c.voiceFileId)) && (
        <View style={{ gap: 6 }}>
          <Text style={styles.viewerLabel}>Visit notes & log</Text>
          {notes.map(n => (
            <V101Card key={n.id} style={{ paddingVertical: 8 }}>
              <Text style={styles.noteText}>{n.text}</Text>
            </V101Card>
          ))}
          {comments
            .filter(c => c.text && !c.voiceFileId)
            .map(c => (
              <V101Card key={c.id} style={{ paddingVertical: 8 }}>
                <Text style={styles.noteText}>{c.text}</Text>
              </V101Card>
            ))}
        </View>
      )}

      <Modal visible={Boolean(previewFileId)} transparent animationType="fade" onRequestClose={() => setPreviewFileId(null)}>
        <Pressable style={styles.previewModalBg} onPress={() => setPreviewFileId(null)}>
          {previewFileId ? (
            <Image
              source={getFilePreviewSource(previewFileId)}
              style={styles.previewFullImg}
              resizeMode="contain"
            />
          ) : (
            <ActivityIndicator color="#FFF" />
          )}
          <Pressable style={styles.previewCloseBtn} onPress={() => setPreviewFileId(null)}>
            <Text style={{ color: '#FFF', fontFamily: FontFamily.bold }}>Close</Text>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 6 },
  btnRow: { flexDirection: 'row', gap: 8 },
  mediaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    borderRadius: Radius.md,
    paddingVertical: 9,
  },
  mediaBtnRecording: {
    backgroundColor: Colors.red,
    borderColor: Colors.red,
  },
  mediaBtnTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 12,
    color: Colors.text,
  },
  thumbRow: { gap: 8, paddingVertical: 4 },
  thumbWrap: {
    width: 68,
    height: 68,
    borderRadius: Radius.md,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbRemove: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F3F7F4',
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 9,
  },
  voicePlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTitle: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text },
  voiceSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted },
  viewerLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 11.5,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  noteText: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.text },
  previewModalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  previewFullImg: { width: '100%', height: '75%' },
  previewCloseBtn: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
});
