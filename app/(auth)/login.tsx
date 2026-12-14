import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../src/auth/store';
import { usePreviewStore, type PreviewRole } from '../../src/mocks/preview-store';
import { Colors, FontFamily, V101Images } from '../../src/components/theme';

const PREVIEW_ROLES: { label: string; role: PreviewRole }[] = [
  { label: 'Admin', role: 'ADMIN' },
  { label: 'Manager', role: 'MANAGER' },
  { label: 'Member', role: 'MEMBER' },
];

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, isLoading, error, clearError, _setPreviewUser } = useAuthStore();
  const { enterPreview } = usePreviewStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPreviewRoles, setShowPreviewRoles] = useState(false);

  function handleEnterPreview(role: PreviewRole) {
    if (!__DEV__) return;
    enterPreview(role);
    const { MOCK_USERS } = require('../../src/mocks/data');
    const user = MOCK_USERS[role.toLowerCase() as keyof typeof MOCK_USERS];
    _setPreviewUser(user);
    router.replace('/(app)');
  }

  const canSubmit = !isLoading && email.trim().length > 0 && password.length >= 8;

  async function handleSignIn() {
    clearError();
    try {
      await signIn(email.trim(), password);
      router.replace('/(app)');
    } catch {
      // error is already set in the store
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Clear Energy Brand Logo */}
        <View style={styles.brandWrap}>
          <Image source={V101Images.ceLogo} style={styles.brandLogo} resizeMode="contain" />
        </View>

        <Text style={styles.eyebrow}>CLEAR ENERGY · GRID V101</Text>
        <Text style={styles.heading}>Sign in</Text>
        <Text style={styles.sub}>Enter your work email and password to continue.</Text>

        <Text style={styles.label}>Email</Text>
        <TextInput
          accessibilityLabel="Email"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          returnKeyType="next"
          value={email}
          onChangeText={v => { setEmail(v); clearError(); }}
          style={styles.input}
          placeholderTextColor="#B6AFA3"
          placeholder="your@email.com"
        />

        <Text style={styles.label}>Password</Text>
        <View style={styles.passwordRow}>
          <TextInput
            accessibilityLabel="Password"
            autoCapitalize="none"
            autoComplete="current-password"
            autoCorrect={false}
            returnKeyType="go"
            secureTextEntry={!showPassword}
            value={password}
            onChangeText={v => { setPassword(v); clearError(); }}
            onSubmitEditing={canSubmit ? () => void handleSignIn() : undefined}
            style={[styles.input, styles.passwordInput]}
            placeholderTextColor="#B6AFA3"
            placeholder="••••••••"
          />
          <Pressable
            onPress={() => setShowPassword(v => !v)}
            style={styles.eyeButton}
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
          >
            <Text style={styles.eyeText}>{showPassword ? 'Hide' : 'Show'}</Text>
          </Pressable>
        </View>

        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}

        <Pressable
          disabled={!canSubmit}
          onPress={() => void handleSignIn()}
          style={[styles.button, !canSubmit && styles.buttonDisabled]}
          accessibilityRole="button"
          accessibilityLabel="Sign in"
          accessibilityState={{ disabled: !canSubmit }}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Sign in</Text>
          )}
        </Pressable>

        <Pressable style={styles.previewBtn} onPress={() => router.push('/v101/all')}>
          <Text style={styles.previewBtnText}>Explore V101 screens</Text>
        </Pressable>
        {/* ── Dev-only: UI Preview Mode ───────────────────────────────── */}
        {__DEV__ && (
          <View style={styles.previewSection}>
            <View style={styles.previewDivider}>
              <View style={styles.previewLine} />
              <Text style={styles.previewDividerText}>DEV ONLY</Text>
              <View style={styles.previewLine} />
            </View>

            {!showPreviewRoles ? (
              <Pressable
                onPress={() => setShowPreviewRoles(true)}
                style={styles.previewBtn}
                accessibilityLabel="Open UI in preview mode"
              >
                <Text style={styles.previewBtnText}>⚡ UI Preview Mode</Text>
              </Pressable>
            ) : (
              <View>
                <Text style={styles.previewRoleLabel}>Select role to preview as:</Text>
                <View style={styles.previewRoleRow}>
                  {PREVIEW_ROLES.map(({ label, role }) => (
                    <Pressable
                      key={role}
                      onPress={() => handleEnterPreview(role)}
                      style={styles.previewRoleBtn}
                      accessibilityLabel={`Preview as ${label}`}
                    >
                      <Text style={styles.previewRoleBtnText}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable onPress={() => setShowPreviewRoles(false)} style={styles.previewCancelBtn}>
                  <Text style={styles.previewCancelText}>Cancel</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#FBF7EC' },
  page: { flex: 1, backgroundColor: '#FBF7EC' },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 48,
  },

  brandWrap: { alignItems: 'center', marginBottom: 18 },
  brandLogo: { width: 156, height: 54 },

  eyebrow: {
    textAlign: 'center',
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  heading: {
    textAlign: 'center',
    color: Colors.primaryDark,
    fontFamily: FontFamily.serifBold,
    fontSize: 34,
    marginBottom: 6,
  },
  sub: {
    textAlign: 'center',
    color: '#6B746F',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 32,
  },

  label: {
    color: '#1F2421',
    fontSize: 13,
    fontFamily: FontFamily.semibold,
    marginBottom: 6,
    marginTop: 16,
  },
  input: {
    backgroundColor: '#fff',
    borderColor: '#EBE2CD',
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: '#1F2421',
  },
  passwordRow: { position: 'relative' },
  passwordInput: { paddingRight: 70 },
  eyeButton: {
    position: 'absolute',
    right: 14,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  eyeText: { color: '#1B5E3F', fontSize: 13, fontFamily: FontFamily.semibold },

  error: {
    color: '#C8183A',
    fontSize: 13,
    marginTop: 10,
    lineHeight: 18,
  },

  button: {
    backgroundColor: '#1B5E3F',
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 28,
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#fff', fontSize: 16, fontFamily: FontFamily.bold },

  // Preview mode styles
  previewSection: { marginTop: 32 },
  previewDivider: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  previewLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#B6AFA3' },
  previewDividerText: { color: '#B6AFA3', fontSize: 10, fontFamily: FontFamily.bold, letterSpacing: 1 },
  previewBtn: {
    borderWidth: 1.5,
    borderColor: '#E8C94B',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  previewBtnText: { color: '#7C4D00', fontSize: 15, fontFamily: FontFamily.bold },
  previewRoleLabel: { color: '#6B746F', fontSize: 12, fontFamily: FontFamily.semibold, marginBottom: 8, textAlign: 'center' },
  previewRoleRow: { flexDirection: 'row', gap: 8 },
  previewRoleBtn: {
    flex: 1,
    backgroundColor: '#7C4D00',
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  previewRoleBtnText: { color: '#fff', fontSize: 13, fontFamily: FontFamily.bold },
  previewCancelBtn: { paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  previewCancelText: { color: '#6B746F', fontSize: 13 },
});
