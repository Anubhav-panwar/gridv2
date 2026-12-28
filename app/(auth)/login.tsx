import { type ComponentRef, useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useAuthStore } from '../../src/auth/store';
import { usePreviewStore, type PreviewRole } from '../../src/mocks/preview-store';
import { Colors, FontFamily, V101Images } from '../../src/components/theme';
import {
  APP_CALLBACK_URL,
  getAuthConfig,
  getZohoStartUrl,
  isPasswordLoginEnabled,
  mapZohoErrorMessage,
  parseZohoCallbackUrl,
  type AuthConfig,
} from '../../src/services/auth';
import {
  ANDROID_CHROME_USER_AGENT,
  parseWebPortalFallbackUrl,
  shouldUseEmbeddedWebViewForZoho,
} from '../../src/auth/zoho-runtime';

WebBrowser.maybeCompleteAuthSession();

const NativeWebView = WebView as unknown as React.ComponentType<any>;

const PREVIEW_ROLES: { label: string; role: PreviewRole }[] = [
  { label: 'Admin', role: 'ADMIN' },
  { label: 'Manager', role: 'MANAGER' },
  { label: 'Member', role: 'MEMBER' },
];

export default function LoginScreen() {
  const router = useRouter();
  const { user, signIn, signInWithZohoTicket, isLoading, error, clearError, _setPreviewUser } = useAuthStore();
  const { enterPreview } = usePreviewStore();

  const [showPreviewRoles, setShowPreviewRoles] = useState(false);
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [zohoLoading, setZohoLoading] = useState(false);
  const [zohoError, setZohoError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [lastAuthMethod, setLastAuthMethod] = useState<'zoho' | 'password' | null>(null);
  const [webViewOpen, setWebViewOpen] = useState(false);
  const [webViewSessionKey, setWebViewSessionKey] = useState(0);
  const handledCallbackUrlRef = useRef<string | null>(null);
  const passwordInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const webViewSource = useMemo(() => ({ uri: getZohoStartUrl() }), [webViewSessionKey]);

  const openZohoWebView = useCallback(() => {
    handledCallbackUrlRef.current = null;
    setZohoLoading(false);
    setWebViewSessionKey(k => k + 1);
    setWebViewOpen(true);
  }, []);

  const closeZohoWebView = useCallback(() => {
    setWebViewOpen(false);
    setZohoLoading(false);
  }, []);

  // ── Animation refs ────────────────────────────────────────────────────────
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoTranslateY = useRef(new Animated.Value(-24)).current;
  const logoScale = useRef(new Animated.Value(0.88)).current;
  const formOpacity = useRef(new Animated.Value(0)).current;
  const formTranslateY = useRef(new Animated.Value(36)).current;

  // Load auth config (checks passwordLoginEnabled & Zoho availability)
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    getAuthConfig(controller.signal)
      .then(res => {
        if (!cancelled) setAuthConfig(res.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      controller.abort();
    };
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

  function handleEnterPreview(role: PreviewRole) {
    if (!__DEV__) return;
    enterPreview(role);
    const { MOCK_USERS } = require('../../src/mocks/data');
    const user = MOCK_USERS[role.toLowerCase() as keyof typeof MOCK_USERS];
    _setPreviewUser(user);
    router.replace('/(app)');
  }

  const allowedDomain = authConfig?.allowedDomains?.[0] || 'clearenergy.ai';
  const passwordLoginEnabled = isPasswordLoginEnabled(authConfig);
  const anyLoading = zohoLoading || passwordLoading || isLoading;
  const showZohoSpinner = zohoLoading || (isLoading && lastAuthMethod !== 'password');
  const showPasswordSpinner = passwordLoading || (isLoading && lastAuthMethod === 'password');
  const zohoBannerError = zohoError || (lastAuthMethod !== 'password' ? error : '');
  const passwordBannerError = passwordError || (lastAuthMethod === 'password' ? error : '');

  // Navigate automatically once authenticated (by WebBrowser, WebView, or deep link)
  useEffect(() => {
    if (user && !isLoading) {
      setWebViewOpen(false);
      setZohoLoading(false);
      router.replace('/(app)');
    }
  }, [user, isLoading, router]);

  const completeZohoCallback = useCallback(
    async (callbackUrl: string) => {
      if (!callbackUrl || handledCallbackUrlRef.current === callbackUrl) return false;
      const parsed = parseZohoCallbackUrl(callbackUrl);
      if (!parsed.isCallback) return false;
      handledCallbackUrlRef.current = callbackUrl;
      setWebViewOpen(false);
      setLastAuthMethod('zoho');
      setPasswordError('');
      setZohoError('');

      if (parsed.error) {
        setZohoError(mapZohoErrorMessage(parsed.error, parsed.domain || allowedDomain));
        setZohoLoading(false);
        return true;
      }
      if (!parsed.ticket) {
        setZohoError('No sign-in ticket received. Try again or use in-app login.');
        setZohoLoading(false);
        return true;
      }
      setZohoLoading(true);
      try {
        await signInWithZohoTicket(parsed.ticket);
        router.replace('/(app)');
      } catch {
        handledCallbackUrlRef.current = null;
        setZohoError('Could not complete Zoho sign-in. Please try again.');
      } finally {
        setZohoLoading(false);
      }
      return true;
    },
    [allowedDomain, signInWithZohoTicket, router],
  );

  const handleWebViewCallbackUrl = useCallback(
    (url?: string | null): boolean => {
      if (!url) return false;
      if (parseZohoCallbackUrl(url).isCallback) {
        void completeZohoCallback(url);
        return true;
      }
      const webFallback = parseWebPortalFallbackUrl(url);
      if (webFallback.isWebFallback) {
        setWebViewOpen(false);
        setZohoLoading(false);
        setZohoError(
          webFallback.error
            ? mapZohoErrorMessage(webFallback.error, webFallback.domain || allowedDomain)
            : 'Sign-in redirected to the web portal instead of the mobile app. Tap Sign in with Zoho to try again.',
        );
        return true;
      }
      return false;
    },
    [allowedDomain, completeZohoCallback],
  );

  // Catch deep-link callbacks directly if the OS brings LoginScreen back to foreground
  useEffect(() => {
    const sub = Linking.addEventListener('url', event => {
      void completeZohoCallback(event.url);
    });
    const appSub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        void Linking.getInitialURL()
          .then(initial => {
            if (initial) void completeZohoCallback(initial);
          })
          .catch(() => undefined);
      }
    });
    return () => {
      sub.remove();
      appSub.remove();
    };
  }, [completeZohoCallback]);

  async function handleZohoSignIn() {
    clearError();
    setLastAuthMethod('zoho');
    setPasswordError('');
    setZohoError('');
    handledCallbackUrlRef.current = null;
    if (authConfig && !authConfig.zohoConfigured) {
      setZohoError('Zoho OAuth is not configured on the server. Contact your administrator.');
      return;
    }

    const zohoUrl = getZohoStartUrl();
    setZohoLoading(true);

    // On iOS (including Expo Go where gridv2:// is not in Info.plist), ASWebAuthenticationSession
    // intercepts the gridv2:// callback directly inside the Safari auth sheet without needing
    // custom scheme registration on the Expo Go host app.
    if (Platform.OS === 'ios') {
      try {
        const result = await WebBrowser.openAuthSessionAsync(zohoUrl, APP_CALLBACK_URL);
        if (result.type === 'success' && result.url) {
          await completeZohoCallback(result.url);
          return;
        }
        if (result.type === 'cancel') {
          setZohoError('Sign-in was cancelled.');
        } else if ((result as { type?: string }).type === 'locked') {
          openZohoWebView();
        }
      } catch {
        // Fall back to in-app WebView when ASWebAuthenticationSession cannot present in Expo Go
        openZohoWebView();
      } finally {
        setZohoLoading(false);
      }
      return;
    }

    // On Android (Expo Go, dev-client, and standalone APKs), external Chrome / Custom Tabs
    // visibly open the server domain and can get stuck on the browser or web portal after Zoho
    // redirects back. Open the in-app WebView synchronously on tap so Chrome never opens.
    if (
      shouldUseEmbeddedWebViewForZoho({
        platform: Platform.OS,
        appOwnership: Constants.appOwnership,
        executionEnvironment: Constants.executionEnvironment,
        hasExpoGoConfig: Boolean(Constants.expoGoConfig),
      })
    ) {
      openZohoWebView();
      return;
    }

    try {
      await Linking.openURL(zohoUrl);
    } catch {
      setZohoError('Could not open Zoho sign-in. Try again.');
    } finally {
      setZohoLoading(false);
    }
  }

  async function handlePasswordSignIn() {
    clearError();
    setZohoError('');
    setPasswordError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setPasswordError('Please enter your email address.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setPasswordError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setPasswordError('Please enter your password.');
      return;
    }
    Keyboard.dismiss();
    setLastAuthMethod('password');
    setPasswordLoading(true);
    try {
      await signIn(trimmedEmail, password);
      router.replace('/(app)');
    } catch (cause) {
      const msg =
        cause instanceof Error && cause.message
          ? cause.message
          : 'Unable to sign in. Check your email and password and try again.';
      setPasswordError(msg);
    } finally {
      setPasswordLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.page}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Animated brand hero banner (mirrors Grid Workspace) ────────── */}
          <Animated.View
            style={[
              styles.heroCard,
              { opacity: logoOpacity, transform: [{ translateY: logoTranslateY }, { scale: logoScale }] },
            ]}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.logoBadge}>
                <Image source={V101Images.gridAppIcon} style={styles.brandLogo} resizeMode="cover" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroEyebrow}>CLEAR ENERGY · INTERNAL WORKSPACE</Text>
                <View style={styles.versionPill}>
                  <Text style={styles.versionPillTxt}>GRID V101</Text>
                </View>
              </View>
            </View>
            <Text style={styles.heroTitle}>
              Every lead, task and site visit, in one place.
            </Text>
            <Text style={styles.heroSub}>
              Plan the day, follow up with customers, and get approvals — synced across Grid Web and Mobile.
            </Text>
          </Animated.View>

          {/* ── Animated Sign-in Card ──────────────────────────────────────── */}
          <Animated.View
            style={[
              styles.loginCard,
              { opacity: formOpacity, transform: [{ translateY: formTranslateY }] },
            ]}
          >
            <Text style={styles.heading}>Sign in</Text>
            <Text style={styles.sub}>
              {passwordLoginEnabled
                ? `Use your @${allowedDomain} Zoho account or email and password to continue.`
                : `Use your @${allowedDomain} Zoho account. Authorized organization members are provisioned automatically.`}
            </Text>

            {/* ── Zoho Sign-in button (solid Forest Green + 4-tile Zoho mark) ── */}
            <Pressable
              style={({ pressed }) => [
                styles.zohoBtn,
                anyLoading && { opacity: 0.65 },
                pressed && { opacity: 0.9 },
              ]}
              onPress={() => void handleZohoSignIn()}
              disabled={anyLoading}
              accessibilityRole="button"
              accessibilityLabel="Sign in with Zoho"
            >
              {showZohoSpinner ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <View style={styles.zohoMarkRow}>
                    {[
                      { ch: 'Z', color: '#D62E38' },
                      { ch: 'O', color: '#309443' },
                      { ch: 'H', color: '#2874C8' },
                      { ch: 'O', color: '#BD9200' },
                    ].map((tile, idx) => (
                      <View key={`${tile.ch}-${idx}`} style={[styles.zohoTile, { borderColor: tile.color }]}>
                        <Text style={[styles.zohoTileTxt, { color: tile.color }]}>{tile.ch}</Text>
                      </View>
                    ))}
                  </View>
                  <Text style={styles.zohoBtnText}>Sign in with Zoho</Text>
                </>
              )}
            </Pressable>

            {!!zohoBannerError && (
              <View style={[styles.errorBox, { marginTop: 12 }]} accessibilityRole="alert">
                <Text style={styles.errorIcon}>!</Text>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.errorText}>{zohoBannerError}</Text>
                  {Platform.OS !== 'web' && (
                    <Pressable
                      onPress={() => {
                        clearError();
                        setZohoError('');
                        openZohoWebView();
                      }}
                      hitSlop={6}
                    >
                      <Text style={styles.fallbackLinkText}>Try in-app Zoho browser instead</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}

            {/* ── Opt-in Email + Password form (when server flag enables it) ── */}
            {passwordLoginEnabled && (
              <View style={styles.passwordForm}>
                <View style={styles.passwordDividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.passwordDividerText}>or sign in with email</Text>
                  <View style={styles.dividerLine} />
                </View>

                <Text style={styles.label}>Email</Text>
                <View style={[styles.inputWrap, focusedField === 'email' && styles.inputWrapFocused]}>
                  <Feather
                    name="mail"
                    size={16}
                    color={focusedField === 'email' ? Colors.primary : Colors.textMuted}
                    style={{ marginRight: 10 }}
                  />
                  <TextInput
                    style={styles.inputField}
                    value={email}
                    onChangeText={text => {
                      setEmail(text);
                      if (passwordError) setPasswordError('');
                      if (lastAuthMethod === 'password' && error) clearError();
                    }}
                    onFocus={() => setFocusedField('email')}
                    onBlur={() => setFocusedField(curr => (curr === 'email' ? null : curr))}
                    placeholder={`name@${allowedDomain}`}
                    placeholderTextColor={Colors.textLight}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    returnKeyType="next"
                    editable={!anyLoading}
                    onSubmitEditing={() => passwordInputRef.current?.focus()}
                    accessibilityLabel="Email address"
                    testID="login-email-input"
                  />
                </View>

                <Text style={[styles.label, styles.passwordLabelSpacing]}>Password</Text>
                <View style={[styles.inputWrap, focusedField === 'password' && styles.inputWrapFocused]}>
                  <Feather
                    name="lock"
                    size={16}
                    color={focusedField === 'password' ? Colors.primary : Colors.textMuted}
                    style={{ marginRight: 10 }}
                  />
                  <TextInput
                    ref={passwordInputRef}
                    style={[styles.inputField, styles.passwordField]}
                    value={password}
                    onChangeText={text => {
                      setPassword(text);
                      if (passwordError) setPasswordError('');
                      if (lastAuthMethod === 'password' && error) clearError();
                    }}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(curr => (curr === 'password' ? null : curr))}
                    placeholder="Enter your password"
                    placeholderTextColor={Colors.textLight}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="password"
                    textContentType="password"
                    returnKeyType="done"
                    editable={!anyLoading}
                    onSubmitEditing={() => void handlePasswordSignIn()}
                    accessibilityLabel="Password"
                    testID="login-password-input"
                  />
                  <Pressable
                    onPress={() => setShowPassword(prev => !prev)}
                    style={styles.eyeButton}
                    hitSlop={8}
                    disabled={anyLoading}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    testID="login-password-toggle"
                  >
                    <Feather
                      name={showPassword ? 'eye-off' : 'eye'}
                      size={16}
                      color={Colors.primary}
                    />
                  </Pressable>
                </View>

                {!!passwordBannerError && (
                  <View style={styles.errorBox} accessibilityRole="alert" testID="login-password-error">
                    <Text style={styles.errorIcon}>!</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.errorText}>{passwordBannerError}</Text>
                    </View>
                  </View>
                )}

                <Pressable
                  style={({ pressed }) => [
                    styles.button,
                    anyLoading && styles.buttonDisabled,
                    pressed && { opacity: 0.9 },
                  ]}
                  onPress={() => void handlePasswordSignIn()}
                  disabled={anyLoading}
                  accessibilityRole="button"
                  accessibilityLabel="Sign in with email and password"
                  testID="login-password-submit"
                >
                  {showPasswordSpinner ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.buttonText}>Sign in</Text>
                  )}
                </Pressable>
              </View>
            )}

            <Text style={styles.domainFoot}>
              {`Only @${allowedDomain} accounts added by an Admin can access Grid.`}
            </Text>
          </Animated.View>

          <View style={styles.spacer} />

          {/* ── Bottom section: Dev-only preview ──────────────────────────── */}
          <View style={styles.bottomSection}>
            {__DEV__ && (
              <Pressable style={styles.exploreBtn} onPress={() => router.push('/v101/all')}>
                <Feather name="grid" size={15} color={Colors.primary} />
                <Text style={styles.exploreBtnText}>Explore V101 screens</Text>
                <Feather name="chevron-right" size={15} color={Colors.textMuted} />
              </Pressable>
            )}

            {__DEV__ && (
              <View style={styles.previewSection}>
                <View style={styles.previewDivider}>
                  <View style={styles.previewLine} />
                  <Text style={styles.previewDividerText}>DEV PREVIEW</Text>
                  <View style={styles.previewLine} />
                </View>

                {!showPreviewRoles ? (
                  <Pressable
                    onPress={() => setShowPreviewRoles(true)}
                    style={styles.previewBtn}
                    accessibilityLabel="Open UI in preview mode"
                  >
                    <Feather name="zap" size={14} color={Colors.primary} />
                    <Text style={styles.previewBtnText}>UI Preview Mode</Text>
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

        {/* In-app Zoho OAuth modal (intercepts gridv2://auth/callback directly inside Expo Go / Android) */}
        <Modal visible={webViewOpen} animationType="slide" onRequestClose={closeZohoWebView}>
          <SafeAreaView style={styles.webModalRoot} edges={['top', 'bottom']}>
            <View style={styles.webModalHeader}>
              <Text style={styles.webModalTitle}>Sign in with Zoho</Text>
              <View style={styles.webModalActions}>
                <Pressable onPress={() => setWebViewSessionKey(k => k + 1)} hitSlop={10}>
                  <Text style={styles.webModalReload}>Reload</Text>
                </Pressable>
                <Pressable onPress={closeZohoWebView} hitSlop={10}>
                  <Text style={styles.webModalClose}>Cancel</Text>
                </Pressable>
              </View>
            </View>
            {webViewOpen && (
              <NativeWebView
                key={webViewSessionKey}
                source={webViewSource}
                originWhitelist={['*']}
                userAgent={Platform.OS === 'android' ? ANDROID_CHROME_USER_AGENT : undefined}
                sharedCookiesEnabled
                thirdPartyCookiesEnabled
                incognito={false}
                javaScriptEnabled
                domStorageEnabled
                cacheEnabled
                mixedContentMode="compatibility"
                startInLoadingState
                setSupportMultipleWindows={false}
                renderLoading={() => (
                  <View style={styles.webModalLoading}>
                    <ActivityIndicator size="large" color={Colors.primary} />
                  </View>
                )}
                renderError={() => (
                  <View style={styles.webModalError}>
                    <Text style={styles.webModalErrorTitle}>Unable to load Zoho sign-in</Text>
                    <Text style={styles.webModalErrorSub}>
                      Check your network connection and tap Retry to reload Zoho login.
                    </Text>
                    <Pressable
                      style={styles.webModalRetryBtn}
                      onPress={() => setWebViewSessionKey(k => k + 1)}
                    >
                      <Text style={styles.webModalRetryText}>Retry</Text>
                    </Pressable>
                  </View>
                )}
                onShouldStartLoadWithRequest={(req: { url?: string }) => {
                  if (handleWebViewCallbackUrl(req?.url)) {
                    return false;
                  }
                  return true;
                }}
                onLoadStart={(e: { nativeEvent?: { url?: string } }) => {
                  handleWebViewCallbackUrl(e?.nativeEvent?.url);
                }}
                onNavigationStateChange={(navState: { url?: string }) => {
                  handleWebViewCallbackUrl(navState?.url);
                }}
                onError={(e: { nativeEvent?: { url?: string }; preventDefault?: () => void }) => {
                  if (handleWebViewCallbackUrl(e?.nativeEvent?.url)) {
                    e?.preventDefault?.();
                  }
                }}
              />
            )}
          </SafeAreaView>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#FFFFFF' },
  page: { flex: 1, backgroundColor: '#FFFFFF' },
  content: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 24,
  },

  // Hero Banner
  heroCard: {
    backgroundColor: Colors.primary,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  logoBadge: {
    width: 60,
    height: 60,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogo: { width: '100%', height: '100%' },
  heroEyebrow: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 1.1,
  },
  versionPill: {
    alignSelf: 'flex-start',
    marginTop: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  versionPillTxt: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: FontFamily.extraBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  heroSub: {
    color: 'rgba(255,255,255,0.84)',
    fontFamily: FontFamily.regular,
    fontSize: 12.5,
    lineHeight: 18,
  },

  // Main Sign-in Card
  loginCard: {
    backgroundColor: Colors.cream,
    borderRadius: 20,
    padding: 18,
  },
  heading: {
    color: Colors.text,
    fontFamily: FontFamily.extraBold,
    fontSize: 22,
    letterSpacing: -0.3,
    marginBottom: 5,
  },
  sub: {
    color: Colors.textMuted,
    fontFamily: FontFamily.regular,
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 16,
  },

  // Form
  label: {
    color: Colors.text,
    fontSize: 11.5,
    fontFamily: FontFamily.semibold,
    marginBottom: 6,
    letterSpacing: 0.2,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  inputWrapFocused: {
    borderColor: Colors.primary,
    borderWidth: 1.4,
  },
  inputField: {
    flex: 1,
    paddingVertical: 12,
    fontFamily: FontFamily.regular,
    fontSize: 14.5,
    color: Colors.text,
  },
  passwordField: { paddingRight: 8 },
  eyeButton: { paddingVertical: 12, paddingLeft: 8 },

  // Error
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.terracottaSoft,
    borderColor: '#F2B8C2',
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginTop: 12,
    gap: 10,
  },
  errorIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.red,
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 12,
    fontFamily: FontFamily.bold,
    lineHeight: 18,
    overflow: 'hidden',
  },
  errorText: { color: Colors.red, fontSize: 12.5, lineHeight: 17, fontFamily: FontFamily.medium },
  fallbackLinkText: { color: Colors.primary, fontSize: 12, fontFamily: FontFamily.semibold, textDecorationLine: 'underline' },

  webModalRoot: { flex: 1, backgroundColor: '#FFFFFF' },
  webModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  webModalTitle: { color: Colors.text, fontSize: 15, fontFamily: FontFamily.bold },
  webModalActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  webModalReload: { color: Colors.textMuted, fontSize: 14, fontFamily: FontFamily.semibold },
  webModalClose: { color: Colors.primary, fontSize: 14, fontFamily: FontFamily.semibold },
  webModalLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  webModalError: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  webModalErrorTitle: {
    color: Colors.text,
    fontSize: 16,
    fontFamily: FontFamily.bold,
    textAlign: 'center',
  },
  webModalErrorSub: {
    color: Colors.textMuted,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  webModalRetryBtn: {
    marginTop: 6,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  webModalRetryText: { color: '#FFFFFF', fontSize: 14, fontFamily: FontFamily.bold },

  // Zoho button (matching newfe solid forest green + 4-tile ZOHO mark)
  zohoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    minHeight: 50,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  zohoMarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  zohoTile: {
    width: 16,
    height: 18,
    borderRadius: 3,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zohoTileTxt: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    lineHeight: 11,
  },
  zohoBtnText: { color: '#FFFFFF', fontFamily: FontFamily.bold, fontSize: 15 },

  // Password login form (opt-in via /auth/config passwordLoginEnabled)
  passwordForm: { marginTop: 16 },
  passwordDividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: Colors.border },
  passwordDividerText: { color: Colors.textMuted, fontSize: 11.5, fontFamily: FontFamily.semibold },
  passwordLabelSpacing: { marginTop: 12 },

  // Sign-in button
  button: {
    backgroundColor: Colors.text,
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#FFFFFF', fontSize: 14.5, fontFamily: FontFamily.bold, letterSpacing: 0.2 },

  domainFoot: {
    color: Colors.textMuted,
    fontFamily: FontFamily.regular,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 16,
  },

  // Spacer
  spacer: { flex: 1, minHeight: 18 },

  // Bottom section
  bottomSection: { gap: 10 },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  exploreBtnText: { flex: 1, color: Colors.text, fontSize: 13.5, fontFamily: FontFamily.semibold },

  // Dev preview section
  previewSection: { marginTop: 4 },
  previewDivider: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  previewLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: Colors.border },
  previewDividerText: { color: Colors.textLight, fontSize: 10, fontFamily: FontFamily.bold, letterSpacing: 1 },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 11,
    backgroundColor: Colors.primarySoft,
  },
  previewBtnText: { color: Colors.primary, fontSize: 13.5, fontFamily: FontFamily.bold },
  previewRoleLabel: {
    color: Colors.textMuted,
    fontSize: 12,
    fontFamily: FontFamily.semibold,
    marginBottom: 8,
    textAlign: 'center',
  },
  previewRoleRow: { flexDirection: 'row', gap: 8 },
  previewRoleBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  previewRoleBtnText: { color: '#FFFFFF', fontSize: 13, fontFamily: FontFamily.bold },
  previewCancelBtn: { paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  previewCancelText: { color: Colors.textMuted, fontSize: 13, fontFamily: FontFamily.medium },
});
