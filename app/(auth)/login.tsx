import { useState, useRef, useEffect } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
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
import * as WebBrowser from 'expo-web-browser';
import { useAuthStore } from '../../src/auth/store';
import { usePreviewStore, type PreviewRole } from '../../src/mocks/preview-store';
import { Colors, FontFamily, V101Images } from '../../src/components/theme';
import { getAuthConfig, getZohoStartUrl, type AuthConfig } from '../../src/services/auth';

WebBrowser.maybeCompleteAuthSession();

const PREVIEW_ROLES: { label: string; role: PreviewRole }[] = [
  { label: 'Admin', role: 'ADMIN' },
  { label: 'Manager', role: 'MANAGER' },
  { label: 'Member', role: 'MEMBER' },
];

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signInWithZohoTicket, isLoading, error, clearError, _setPreviewUser } = useAuthStore();
  const { enterPreview } = usePreviewStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPreviewRoles, setShowPreviewRoles] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [zohoLoading, setZohoLoading] = useState(false);
  const [zohoError, setZohoError] = useState('');

  // ── Animation refs ────────────────────────────────────────────────────────
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoTranslateY = useRef(new Animated.Value(-24)).current;
  const logoScale = useRef(new Animated.Value(0.88)).current;
  const formOpacity = useRef(new Animated.Value(0)).current;
  const formTranslateY = useRef(new Animated.Value(36)).current;
  const btnScale = useRef(new Animated.Value(1)).current;

  // Load auth config (shows/hides Zoho button based on server config)
  useEffect(() => {
    getAuthConfig().then(res => setAuthConfig(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(logoTranslateY, {
        toValue: 0,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 7,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();

    Animated.parallel([
      Animated.timing(formOpacity, {
        toValue: 1,
        duration: 480,
        delay: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(formTranslateY, {
        toValue: 0,
        duration: 480,
        delay: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  function handlePressIn() {
    Animated.spring(btnScale, { toValue: 0.96, friction: 8, useNativeDriver: true }).start();
  }
  function handlePressOut() {
    Animated.spring(btnScale, { toValue: 1, friction: 8, useNativeDriver: true }).start();
  }

  function handleEnterPreview(role: PreviewRole) {
    if (!__DEV__) return;
    enterPreview(role);
    const { MOCK_USERS } = require('../../src/mocks/data');
    const user = MOCK_USERS[role.toLowerCase() as keyof typeof MOCK_USERS];
    _setPreviewUser(user);
    router.replace('/(app)');
  }

  const canSubmit = !isLoading && email.trim().length > 0 && password.length >= 8;

  const showZohoBtn = authConfig?.authMode !== 'password';
  const showPasswordForm = authConfig?.authMode !== 'zoho_only';

  async function handleZohoSignIn() {
    setZohoError('');
    if (!authConfig?.zohoConfigured) {
      setZohoError('Zoho OAuth is not configured on the server. Use email/password below.');
      return;
    }
    setZohoLoading(true);
    try {
      // APP_REDIRECT_URI on the server must be set to gridv2://auth/callback
      const appCallback = 'gridv2://auth/callback';
      const zohoUrl = getZohoStartUrl();
      const result = await WebBrowser.openAuthSessionAsync(zohoUrl, appCallback);
      if (result.type === 'success') {
        // Backend redirects to gridv2://auth/callback?ticket=... on success
        // or gridv2://auth/callback?error=... on failure
        const params = new URL(result.url).searchParams;
        const ticket = params.get('ticket');
        const errParam = params.get('error');
        if (!ticket) {
          setZohoError(
            errParam === 'cancelled' ? 'Sign-in was cancelled.' :
            errParam === 'wrong_domain' ? 'Your account domain is not allowed.' :
            errParam === 'not_added' ? 'Your account has not been added to this workspace.' :
            'Zoho sign-in failed. Try again.'
          );
          return;
        }
        await signInWithZohoTicket(ticket);
        router.replace('/(app)');
      } else if (result.type === 'cancel') {
        setZohoError('Sign-in was cancelled.');
      }
    } catch (e) {
      setZohoError('Something went wrong with Zoho sign-in. Try again.');
    } finally {
      setZohoLoading(false);
    }
  }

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
      {/* Green accent bar */}
      <View style={styles.accentBar} />

      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Animated logo ───────────────────────────────────────────────── */}
        <Animated.View
          style={[
            styles.brandWrap,
            { opacity: logoOpacity, transform: [{ translateY: logoTranslateY }, { scale: logoScale }] },
          ]}
        >
          <View style={styles.logoCard}>
            <Image source={V101Images.ceLogo} style={styles.brandLogo} resizeMode="contain" />
          </View>
          <Text style={styles.eyebrow}>CLEAR ENERGY · GRID V101</Text>
        </Animated.View>

        {/* ── Animated form ───────────────────────────────────────────────── */}
        <Animated.View
          style={{ opacity: formOpacity, transform: [{ translateY: formTranslateY }] }}
        >
          <Text style={styles.heading}>Welcome back</Text>
          <Text style={styles.sub}>Sign in to your work account to continue.</Text>

          {/* ── Zoho Sign-in button ─────────────────────────────────────── */}
          {showZohoBtn && (
            <Pressable
              style={[styles.zohoBtn, zohoLoading && { opacity: 0.65 }]}
              onPress={() => void handleZohoSignIn()}
              disabled={zohoLoading}
              accessibilityRole="button"
              accessibilityLabel="Sign in with Zoho"
            >
              {zohoLoading ? (
                <ActivityIndicator color="#E05A2B" size="small" />
              ) : (
                <>
                  <View style={styles.zohoIconBox}>
                    <Text style={styles.zohoIconZ}>Z</Text>
                  </View>
                  <Text style={styles.zohoBtnText}>Sign in with Zoho</Text>
                </>
              )}
            </Pressable>
          )}

          {!!zohoError && (
            <View style={[styles.errorBox, { marginTop: 10 }]} accessibilityRole="alert">
              <Text style={styles.errorIcon}>!</Text>
              <Text style={styles.errorText}>{zohoError}</Text>
            </View>
          )}

          {showZohoBtn && showPasswordForm && (
            <View style={[styles.dividerRow, { marginTop: 20, marginBottom: 20 }]}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or workspace credentials</Text>
              <View style={styles.dividerLine} />
            </View>
          )}

          {/* Email */}
          {showPasswordForm && (
            <>
              <Text style={styles.label}>Email address</Text>
              <View style={[styles.inputWrap, emailFocused && styles.inputWrapFocused]}>
                <TextInput
                  accessibilityLabel="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  keyboardType="email-address"
                  returnKeyType="next"
                  value={email}
                  onChangeText={v => { setEmail(v); clearError(); }}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                  style={styles.inputField}
                  placeholderTextColor="#B6AFA3"
                  placeholder="your@clearenergy.ai"
                />
              </View>

              <Text style={[styles.label, { marginTop: 16 }]}>Password</Text>
              <View style={[styles.inputWrap, passwordFocused && styles.inputWrapFocused]}>
                <TextInput
                  accessibilityLabel="Password"
                  autoCapitalize="none"
                  autoComplete="current-password"
                  autoCorrect={false}
                  returnKeyType="go"
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={v => { setPassword(v); clearError(); }}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  onSubmitEditing={canSubmit ? () => void handleSignIn() : undefined}
                  style={[styles.inputField, styles.passwordField]}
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

              {password.length > 0 && password.length < 8 && (
                <Text style={styles.hint}>Minimum 8 characters required.</Text>
              )}

              {!!error && (
                <View style={styles.errorBox} accessibilityRole="alert">
                  <Text style={styles.errorIcon}>!</Text>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              <Pressable
                onPress={() => { clearError(); router.push('/(auth)/forgot-password' as never); }}
                style={styles.forgotLinkWrap}
                accessibilityRole="link"
                accessibilityLabel="Forgot password"
              >
                <Text style={styles.forgotLinkText}>Forgot password? / Have a reset token?</Text>
              </Pressable>
            </>
          )}

          {/* Sign-in button (password mode) */}
          {showPasswordForm && <Animated.View style={{ transform: [{ scale: btnScale }] }}>
            <Pressable
              disabled={!canSubmit}
              onPress={() => void handleSignIn()}
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              style={[styles.button, !canSubmit && styles.buttonDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Sign in"
              accessibilityState={{ disabled: !canSubmit }}
            >
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Sign in  →</Text>
              )}
            </Pressable>
          </Animated.View>}
        </Animated.View>

        {/* Push bottom section down */}
        <View style={styles.spacer} />

        {/* ── Bottom section: Explore + Dev preview ───────────────────────── */}
        <View style={styles.bottomSection}>
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable style={styles.exploreBtn} onPress={() => router.push('/v101/all')}>
            <Text style={styles.exploreBtnText}>Explore V101 screens</Text>
          </Pressable>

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
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#F7F3EA' },

  accentBar: { height: 4, backgroundColor: '#1B5E3F' },

  page: { flex: 1, backgroundColor: '#F7F3EA' },
  content: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 40,
    paddingBottom: 32,
  },

  // Logo
  brandWrap: { alignItems: 'center', marginBottom: 32 },
  logoCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingVertical: 16,
    shadowColor: '#1B5E3F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 4,
    marginBottom: 14,
  },
  brandLogo: { width: 156, height: 50 },
  eyebrow: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 1.6,
  },

  // Headings
  heading: {
    color: Colors.primaryDark,
    fontFamily: FontFamily.serifBold,
    fontSize: 30,
    marginBottom: 6,
  },
  sub: {
    color: '#6B746F',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 28,
  },

  // Form
  label: {
    color: '#1F2421',
    fontSize: 12,
    fontFamily: FontFamily.semibold,
    marginBottom: 7,
    letterSpacing: 0.3,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderColor: '#EBE2CD',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  inputWrapFocused: {
    borderColor: '#1B5E3F',
    shadowColor: '#1B5E3F',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 3,
  },
  inputField: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
    color: '#1F2421',
  },
  passwordField: { paddingRight: 8 },
  eyeButton: { paddingVertical: 14, paddingLeft: 8 },
  eyeText: { color: '#1B5E3F', fontSize: 13, fontFamily: FontFamily.semibold },

  hint: { color: '#6B746F', fontSize: 12, marginTop: 6 },

  // Error
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFF1F3',
    borderColor: '#F5C2CB',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    gap: 10,
  },
  errorIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#C8183A',
    color: '#fff',
    textAlign: 'center',
    fontSize: 12,
    fontFamily: FontFamily.bold,
    lineHeight: 18,
    overflow: 'hidden',
  },
  errorText: { flex: 1, color: '#C8183A', fontSize: 13, lineHeight: 18 },

  // Forgot link
  forgotLinkWrap: { alignSelf: 'flex-end', marginTop: 12, paddingVertical: 4 },
  forgotLinkText: { color: '#1B5E3F', fontSize: 13, fontFamily: FontFamily.semibold },

  // Zoho button
  zohoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#E05A2B',
    borderRadius: 12,
    paddingVertical: 14,
    marginBottom: 4,
    shadowColor: '#E05A2B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  zohoIconBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: '#E05A2B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zohoIconZ: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14 },
  zohoBtnText: { color: '#E05A2B', fontFamily: FontFamily.bold, fontSize: 15 },

  // Sign-in button
  button: {
    backgroundColor: '#1B5E3F',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    shadowColor: '#1B5E3F',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  buttonDisabled: { opacity: 0.45, shadowOpacity: 0, elevation: 0 },
  buttonText: { color: '#fff', fontSize: 16, fontFamily: FontFamily.bold, letterSpacing: 0.3 },

  // Spacer
  spacer: { flex: 1, minHeight: 36 },

  // Bottom section
  bottomSection: {},
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#D4CFC4' },
  dividerText: { color: '#9B9488', fontSize: 12, fontFamily: FontFamily.semibold },

  exploreBtn: {
    borderWidth: 1.5,
    borderColor: '#C5BBAA',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  exploreBtnText: { color: '#5A5248', fontSize: 14, fontFamily: FontFamily.semibold },

  // Dev preview section
  previewSection: { marginTop: 20 },
  previewDivider: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  previewLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#D4CFC4' },
  previewDividerText: { color: '#B6AFA3', fontSize: 10, fontFamily: FontFamily.bold, letterSpacing: 1 },
  previewBtn: {
    borderWidth: 1.5,
    borderColor: '#E8C94B',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    backgroundColor: '#FFFDF0',
  },
  previewBtnText: { color: '#7C4D00', fontSize: 14, fontFamily: FontFamily.bold },
  previewRoleLabel: {
    color: '#6B746F',
    fontSize: 12,
    fontFamily: FontFamily.semibold,
    marginBottom: 8,
    textAlign: 'center',
  },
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
