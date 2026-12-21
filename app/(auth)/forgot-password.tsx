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
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, V101Images } from '../../src/components/theme';
import { confirmPasswordReset, requestPasswordForgot } from '../../src/services/auth';

export default function ForgotPasswordScreen() {
  const [step, setStep] = useState<'forgot' | 'reset' | 'done'>('forgot');
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function handleRequestReset() {
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Enter your work email.');
      return;
    }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await requestPasswordForgot(trimmed);
      setInfo(res.data?.message || 'If an active account exists, password reset instructions have been queued.');
      setStep('reset');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to request password reset.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReset() {
    if (!resetToken.trim()) {
      setError('Enter the reset token from your invitation or reset email.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await confirmPasswordReset(resetToken.trim(), newPassword);
      setStep('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to reset password.');
    } finally {
      setBusy(false);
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
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/login'))}
          style={styles.backRow}
          accessibilityLabel="Back to sign in"
        >
          <Feather name="chevron-left" size={18} color="#1B5E3F" />
          <Text style={styles.backText}>Back to sign in</Text>
        </Pressable>

        <View style={styles.brandWrap}>
          <Image source={V101Images.ceLogo} style={styles.brandLogo} resizeMode="contain" />
        </View>

        <Text style={styles.eyebrow}>CLEAR ENERGY · ACCOUNT RECOVERY</Text>
        <Text style={styles.heading}>
          {step === 'forgot' ? 'Reset password' : step === 'reset' ? 'Set new password' : 'Password updated'}
        </Text>
        <Text style={styles.sub}>
          {step === 'forgot'
            ? 'Enter your work email to queue a one-time password reset token.'
            : step === 'reset'
            ? 'Paste the one-time reset token and choose a new password (8+ characters).'
            : 'Your password has been updated and existing sessions were cleared.'}
        </Text>

        {!!info && step === 'reset' && (
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{info}</Text>
          </View>
        )}

        {step === 'forgot' && (
          <>
            <Text style={styles.label}>Work email</Text>
            <TextInput
              accessibilityLabel="Work email"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              value={email}
              onChangeText={v => { setEmail(v); setError(''); }}
              style={styles.input}
              placeholderTextColor="#B6AFA3"
              placeholder="your@email.com"
            />

            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

            <Pressable
              disabled={busy || !email.trim()}
              onPress={() => void handleRequestReset()}
              style={[styles.button, (busy || !email.trim()) && styles.buttonDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Send reset instructions"
            >
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Send reset instructions</Text>}
            </Pressable>

            <Pressable
              onPress={() => { setError(''); setInfo(''); setStep('reset'); }}
              style={styles.switchLink}
            >
              <Text style={styles.switchLinkText}>I already have a reset token</Text>
            </Pressable>
          </>
        )}

        {step === 'reset' && (
          <>
            <Text style={styles.label}>Reset token</Text>
            <TextInput
              accessibilityLabel="Reset token"
              autoCapitalize="none"
              autoCorrect={false}
              value={resetToken}
              onChangeText={v => { setResetToken(v); setError(''); }}
              style={styles.input}
              placeholderTextColor="#B6AFA3"
              placeholder="Paste one-time token"
            />

            <Text style={styles.label}>New password</Text>
            <View style={styles.passwordRow}>
              <TextInput
                accessibilityLabel="New password"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry={!showPassword}
                value={newPassword}
                onChangeText={v => { setNewPassword(v); setError(''); }}
                style={[styles.input, styles.passwordInput]}
                placeholderTextColor="#B6AFA3"
                placeholder="At least 8 characters"
              />
              <Pressable onPress={() => setShowPassword(v => !v)} style={styles.eyeButton}>
                <Text style={styles.eyeText}>{showPassword ? 'Hide' : 'Show'}</Text>
              </Pressable>
            </View>

            <Text style={styles.label}>Confirm new password</Text>
            <TextInput
              accessibilityLabel="Confirm new password"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry={!showPassword}
              value={confirmPassword}
              onChangeText={v => { setConfirmPassword(v); setError(''); }}
              style={styles.input}
              placeholderTextColor="#B6AFA3"
              placeholder="Re-enter password"
            />

            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

            <Pressable
              disabled={busy}
              onPress={() => void handleConfirmReset()}
              style={[styles.button, busy && styles.buttonDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Reset password"
            >
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Reset password</Text>}
            </Pressable>

            <Pressable
              onPress={() => { setError(''); setStep('forgot'); }}
              style={styles.switchLink}
            >
              <Text style={styles.switchLinkText}>Request a new token</Text>
            </Pressable>
          </>
        )}

        {step === 'done' && (
          <Pressable
            onPress={() => router.replace('/(auth)/login')}
            style={styles.button}
            accessibilityRole="button"
            accessibilityLabel="Sign in with new password"
          >
            <Text style={styles.buttonText}>Go to sign in</Text>
          </Pressable>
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
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginBottom: 20,
    paddingVertical: 4,
  },
  backText: { color: '#1B5E3F', fontSize: 13.5, fontFamily: FontFamily.semibold },
  brandWrap: { alignItems: 'center', marginBottom: 14 },
  brandLogo: { width: 140, height: 48 },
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
    fontSize: 30,
    marginBottom: 6,
  },
  sub: {
    textAlign: 'center',
    color: '#6B746F',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  infoBox: {
    backgroundColor: '#E8F3ED',
    borderColor: '#1B5E3F',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  infoText: { color: '#0F4A3A', fontSize: 13, lineHeight: 18 },
  label: {
    color: '#1F2421',
    fontSize: 13,
    fontFamily: FontFamily.semibold,
    marginBottom: 6,
    marginTop: 14,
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
    marginTop: 22,
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#fff', fontSize: 16, fontFamily: FontFamily.bold },
  switchLink: { alignItems: 'center', marginTop: 16, paddingVertical: 6 },
  switchLinkText: { color: '#1B5E3F', fontSize: 13.5, fontFamily: FontFamily.semibold },
});
