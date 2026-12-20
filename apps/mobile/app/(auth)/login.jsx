import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    Animated,
    Easing,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
    useWindowDimensions,
} from 'react-native';
import { ActivityIndicator, Button, Dialog, Portal, Snackbar, Text, TextInput } from 'react-native-paper';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { authService } from '../../src/services/auth';
import { useAuthStore } from '../../src/store/auth';
import { normalizeLocale, setAppLanguage, translateIfKnown, translateServerMessage } from '../../src/i18n';
import { Login3DBackdrop } from '../../src/components/Login3DBackdrop';
import { Role3DCard } from '../../src/components/Role3DCard';
import TranslatedText from '../../src/components/TranslatedText';
import { validateFlatCodeField, extractApiError } from '../../src/utils/validation';

const LANGUAGES = [
    { code: 'en', label: 'English' },
    { code: 'te', label: 'తెలుగు' },
    { code: 'hi', label: 'हिंदी' },
];

const QUICK_PERSONAS = [
    {
        label: 'Resident (Suresh)',
        role: 'Flat A-102',
        expectedRole: 'resident',
        username: 'suresh.kumar',
        flatNumber: 'A-102',
        loginMode: 'FLAT',
        pass: 'Demo@1234',
        icon: 'home-account',
        color: '#1D4ED8',
        bg: '#EFF6FF',
        depthColor: '#BFDBFE',
    },
    {
        label: 'President (Ramesh)',
        role: 'Flat A-101 • Admin',
        expectedRole: 'president',
        username: 'ramesh.naidu',
        pass: 'Demo@1234',
        icon: 'crown',
        color: '#4338CA',
        bg: '#EEF2FF',
        depthColor: '#C7D2FE',
    },
    {
        label: 'Security Guard',
        role: 'Gate 1 • Ramu',
        expectedRole: 'guard',
        username: 'guard.gate1',
        pass: 'Guard@1234',
        icon: 'shield-account',
        color: '#1E3A8A',
        bg: '#DBEAFE',
        depthColor: '#93C5FD',
    },
    {
        id: 'service_provider',
        label: 'Service Provider',
        role: 'Maid • Tutor • Maintenance',
        icon: 'briefcase-account',
        color: '#B45309',
        bg: '#FEF3C7',
        depthColor: '#FDE68A',
    },
    {
        label: 'Supplier (Krishna)',
        role: 'Bulk Wholesale',
        expectedRole: 'supplier',
        username: 'supplier.fresh',
        pass: 'Supplier@1234',
        icon: 'storefront-outline',
        color: '#0F766E',
        bg: '#CCFBF1',
        depthColor: '#99F6E4',
    },
];

function webBlur(px) {
    if (Platform.OS !== 'web')
        return null;
    return { backdropFilter: `blur(${px}px)` };
}

export default function LoginScreen() {
    const { t, i18n } = useTranslation();
    const currentLang = normalizeLocale(i18n.language);
    const router = useRouter();
    const params = useLocalSearchParams();
    const insets = useSafeAreaInsets();
    const { width, height } = useWindowDimensions();
    const isWide = width >= 900;
    const isCompact = width < 768;
    const isExtraCompact = width < 380;

    const { setTokens, setUser } = useAuthStore();
    const selectedSociety = useAuthStore((s) => s.selectedSociety);
    const passwordInputRef = useRef(null);

    const demoAccountsQuery = useQuery({
        queryKey: ['login-demo-accounts', selectedSociety?.id],
        queryFn: () => authService.getDemoAccounts(selectedSociety.id),
        enabled: !!selectedSociety?.id,
    });

    const [isSceneActive, setIsSceneActive] = useState(true);
    const [reducedMotion, setReducedMotion] = useState(false);
    const [loginMode, setLoginMode] = useState('FLAT');
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [focusedField, setFocusedField] = useState(null);
    const [hoveredTarget, setHoveredTarget] = useState(null);
    const [identifierError, setIdentifierError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [formError, setFormError] = useState('');
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');
    const [helpVisible, setHelpVisible] = useState(false);
    const [selectedRoleKey, setSelectedRoleKey] = useState(null);
    const hasInitializedLoginRef = useRef(false);

    const stackEntrance = useRef(new Animated.Value(0)).current;

    useFocusEffect(useCallback(() => {
        setIsSceneActive(true);
        return () => {
            setIsSceneActive(false);
        };
    }, []));

    useEffect(() => {
        let mounted = true;
        if (Platform.OS === 'web' && typeof globalThis !== 'undefined' && typeof globalThis.matchMedia === 'function') {
            const mq = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
            if (mounted)
                setReducedMotion(Boolean(mq.matches));
        }
        else if (AccessibilityInfo?.isReduceMotionEnabled) {
            AccessibilityInfo.isReduceMotionEnabled()
                .then((enabled) => {
                    if (mounted)
                        setReducedMotion(Boolean(enabled));
                })
                .catch(() => {});
        }
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        if (reducedMotion) {
            stackEntrance.setValue(1);
            return undefined;
        }
        stackEntrance.setValue(0);
        const anim = Animated.timing(stackEntrance, {
            toValue: 1,
            duration: 460,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [reducedMotion, stackEntrance]);

    useEffect(() => {
        if (!selectedSociety?.id) {
            router.replace('/(auth)/society-selection');
            return;
        }
        if (params?.mode === 'staff' && typeof params?.username === 'string' && params.username.trim()) {
            hasInitializedLoginRef.current = true;
            setLoginMode('USERNAME');
            setSelectedRoleKey('custom-president');
            setIdentifier(params.username.trim());
            setPassword('');
            return;
        }
        if (!hasInitializedLoginRef.current && demoAccountsQuery.data) {
            hasInitializedLoginRef.current = true;
            const firstAvailable = QUICK_PERSONAS.find((persona) => persona.username
                && demoAccountsQuery.data?.usernames.includes(persona.username));
            if (firstAvailable) {
                const mode = firstAvailable.loginMode || 'USERNAME';
                setSelectedRoleKey(firstAvailable.username);
                setLoginMode(mode);
                setIdentifier(mode === 'FLAT' ? firstAvailable.flatNumber : firstAvailable.username);
                setPassword(firstAvailable.pass);
            }
        }
    }, [demoAccountsQuery.data, params?.mode, params?.username, router, selectedSociety?.id]);

    const availablePersonas = QUICK_PERSONAS;

    const selectedPersona = QUICK_PERSONAS.find((p) => (p.username ?? p.id) === selectedRoleKey);
    const activeExpectedRole = selectedRoleKey === 'custom-president'
        ? 'president'
        : selectedPersona?.expectedRole || (loginMode === 'FLAT' ? 'resident' : undefined);

    const loginMutation = useMutation({
        mutationFn: () => authService.login(identifier, password, undefined, selectedSociety?.id, {
            loginMode: loginMode === 'FLAT' ? 'flat' : 'username',
            expectedRole: activeExpectedRole,
        }),
        onSuccess: (data) => {
            if (activeExpectedRole && data?.user?.role !== activeExpectedRole) {
                const mismatchMsg = t('Role mismatch: You are not authorized to log in as this role.');
                setFormError(mismatchMsg);
                setSnackbarMessage(mismatchMsg);
                setSnackbarVisible(true);
                return;
            }
            setFormError('');
            setTokens(data.accessToken, data.refreshToken);
            setUser(data.user);
            if (data.user.mustChangePassword) {
                router.replace('/(auth)/change-password');
            }
            else {
                const role = data.user.role;
                const routeSegment = getRoleRouteSegment(role);
                router.replace(`/(app)/home/${routeSegment}`);
            }
        },
        onError: (error) => {
            const { message: apiMsg, fieldErrors } = extractApiError(error, t('login.error.invalidCredentials'));
            if (fieldErrors.flatNumber || fieldErrors.username) {
                setIdentifierError(fieldErrors.flatNumber || fieldErrors.username);
            }
            if (fieldErrors.password) {
                setPasswordError(fieldErrors.password);
            }
            const rawMessage = error.response?.data?.message;
            const isRoleMismatch = error.response?.status === 403
                && typeof rawMessage === 'string'
                && rawMessage.includes('Role mismatch');
            const message = !error.response
                ? t('login.error.network')
                : isRoleMismatch
                    ? t('Role mismatch: You are not authorized to log in as this role.')
                    : error.response?.status === 422
                        ? apiMsg
                        : rawMessage
                            ? translateServerMessage(rawMessage, 'login.error.invalidCredentials')
                            : t('login.error.invalidCredentials');
            setFormError(message);
            setSnackbarMessage(message);
            setSnackbarVisible(true);
        },
    });

    function getRoleRouteSegment(role) {
        switch (role) {
            case 'resident': return 'resident';
            case 'president': return 'president';
            case 'guard': return 'guard';
            case 'supplier': return 'supplier';
            case 'provider_internal':
            case 'provider_external':
            case 'maid_external':
            case 'tutor_external': return 'provider';
            case 'plumber':
            case 'electrician':
            case 'security':
            case 'housekeeping':
            case 'other': return 'worker';
            default: return 'resident';
        }
    }

    function validate() {
        let valid = true;
        const cleanId = identifier.trim();
        if (loginMode === 'FLAT') {
            const flatErr = validateFlatCodeField(cleanId, { required: true, label: t('Flat number') });
            if (flatErr) {
                setIdentifierError(t(flatErr));
                valid = false;
            }
            else {
                setIdentifierError('');
            }
        }
        else if (!cleanId || cleanId.length < 2) {
            setIdentifierError(t('Username must be at least 2 characters.'));
            valid = false;
        }
        else {
            setIdentifierError('');
        }
        if (!password.trim()) {
            setPasswordError(t('Password is required.'));
            valid = false;
        }
        else if (password.length < 6) {
            setPasswordError(t('Password must be at least 6 characters.'));
            valid = false;
        }
        else {
            setPasswordError('');
        }
        return valid;
    }

    function handleLogin() {
        setFormError('');
        if (!validate())
            return;
        loginMutation.mutate();
    }

    function selectPersona(p) {
        const key = p.username ?? p.id;
        const mode = p.loginMode || 'USERNAME';
        const isDemoAvailable = demoAccountsQuery.data?.usernames?.includes(p.username);
        setLoginMode(mode);
        setSelectedRoleKey(key);
        if (isDemoAvailable) {
            setIdentifier(mode === 'FLAT' ? p.flatNumber : p.username);
            setPassword(p.pass);
        }
        else {
            setIdentifier('');
            setPassword('');
        }
        setIdentifierError('');
        setPasswordError('');
        setFormError('');
    }

    function switchLoginMode(nextMode) {
        if (loginMode === nextMode)
            return;
        setLoginMode(nextMode);
        setSelectedRoleKey(null);
        setIdentifier('');
        setPassword('');
        setIdentifierError('');
        setPasswordError('');
        setFormError('');
    }

    const isSubmitting = loginMutation.isPending;
    const isFormEmpty = !identifier.trim() || !password.trim();
    const isSignInDisabled = isSubmitting;
    const societyTitle = selectedSociety?.name || t('login.brandSubtitle');

    const stackTranslateY = stackEntrance.interpolate({
        inputRange: [0, 1],
        outputRange: [20, 0],
    });

    function renderSignInCard() {
        return (
          <View style={[styles.glassCard, !isWide && styles.glassCardMobile, webBlur(18)]}>
            <View style={styles.cardTitleBlock}>
              <Text variant="headlineSmall" style={[styles.cardHeader, isExtraCompact && styles.cardHeaderCompact]}>
                {t('Sign In')}
              </Text>
              <Text style={styles.cardSub}>
                {t('Sign in with your society account or choose a demo role below.')}
              </Text>
            </View>

            <View style={styles.modeToggleRow}>
              <Pressable
                onPress={() => switchLoginMode('FLAT')}
                style={[styles.modeToggleBtn, loginMode === 'FLAT' && styles.modeToggleBtnActive]}
                testID="mode-flat-btn"
              >
                <MaterialCommunityIcons
                  name="home-outline"
                  size={15}
                  color={loginMode === 'FLAT' ? '#FFFFFF' : '#334155'}
                />
                <Text style={[styles.modeToggleText, loginMode === 'FLAT' && styles.modeToggleTextActive]} numberOfLines={1}>
                  {t('Resident (Flat No.)')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => switchLoginMode('USERNAME')}
                style={[styles.modeToggleBtn, loginMode === 'USERNAME' && styles.modeToggleBtnActive]}
                testID="mode-username-btn"
              >
                <MaterialCommunityIcons
                  name="badge-account-outline"
                  size={15}
                  color={loginMode === 'USERNAME' ? '#FFFFFF' : '#334155'}
                />
                <Text style={[styles.modeToggleText, loginMode === 'USERNAME' && styles.modeToggleTextActive]} numberOfLines={1}>
                  {t('Staff / Family')}
                </Text>
              </Pressable>
            </View>

            {!!formError && (
              <View style={styles.formAlertBox} accessibilityRole="alert">
                <MaterialCommunityIcons name="alert-circle" size={18} color="#B91C1C" />
                <Text style={styles.formAlertText}>{formError}</Text>
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                {loginMode === 'FLAT' ? t('Flat Number') : t('login.username')}
              </Text>
              <View
                style={[
                    styles.inputShell,
                    focusedField === 'username' && styles.inputShellFocused,
                    !!identifierError && styles.inputShellError,
                ]}
              >
                <TextInput
                  value={identifier}
                  onChangeText={(text) => {
                      setIdentifier(text);
                      if (identifierError)
                          setIdentifierError('');
                      if (formError)
                          setFormError('');
                  }}
                  onFocus={() => setFocusedField('username')}
                  onBlur={() => setFocusedField((cur) => (cur === 'username' ? null : cur))}
                  onSubmitEditing={() => passwordInputRef.current?.focus()}
                  returnKeyType="next"
                  mode="flat"
                  underlineColor="transparent"
                  activeUnderlineColor="transparent"
                  autoCapitalize={loginMode === 'FLAT' ? 'characters' : 'none'}
                  autoCorrect={false}
                  autoComplete="off"
                  textContentType="none"
                  placeholder={loginMode === 'FLAT' ? t('e.g. A-102') : t('Enter username')}
                  disabled={isSubmitting}
                  textColor="#0F172A"
                  placeholderTextColor="#64748B"
                  left={
                    <TextInput.Icon
                      icon={loginMode === 'FLAT' ? 'home-outline' : 'account-outline'}
                      color={identifierError ? '#DC2626' : focusedField === 'username' ? '#1D4ED8' : '#475569'}
                    />
                  }
                  style={styles.input}
                  contentStyle={styles.inputContent}
                  error={!!identifierError}
                  testID="username-input"
                />
              </View>
              {!!identifierError && (
                <View style={styles.inlineErrorRow}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={15} color="#B91C1C" />
                  <Text style={styles.inlineErrorText}>{identifierError}</Text>
                </View>
              )}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('login.password')}</Text>
              <View
                style={[
                    styles.inputShell,
                    focusedField === 'password' && styles.inputShellFocused,
                    !!passwordError && styles.inputShellError,
                ]}
              >
                <TextInput
                  ref={passwordInputRef}
                  value={password}
                  onChangeText={(text) => {
                      setPassword(text);
                      if (passwordError)
                          setPasswordError('');
                      if (formError)
                          setFormError('');
                  }}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField((cur) => (cur === 'password' ? null : cur))}
                  onSubmitEditing={handleLogin}
                  returnKeyType="go"
                  mode="flat"
                  underlineColor="transparent"
                  activeUnderlineColor="transparent"
                  secureTextEntry={!passwordVisible}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  placeholder={t('Enter password')}
                  disabled={isSubmitting}
                  textColor="#0F172A"
                  placeholderTextColor="#64748B"
                  left={
                    <TextInput.Icon
                      icon="lock-outline"
                      color={passwordError ? '#DC2626' : focusedField === 'password' ? '#1D4ED8' : '#475569'}
                    />
                  }
                  right={
                    <TextInput.Icon
                      icon={passwordVisible ? 'eye-off-outline' : 'eye-outline'}
                      color="#334155"
                      onPress={() => setPasswordVisible(!passwordVisible)}
                    />
                  }
                  style={styles.input}
                  contentStyle={styles.inputContent}
                  error={!!passwordError}
                  testID="password-input"
                />
              </View>
              {!!passwordError && (
                <View style={styles.inlineErrorRow}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={15} color="#B91C1C" />
                  <Text style={styles.inlineErrorText}>{passwordError}</Text>
                </View>
              )}
            </View>

            <View style={styles.auxRow}>
              <Pressable
                disabled={isSubmitting}
                onPress={() => router.push('/(auth)/register')}
                style={({ pressed }) => [styles.auxLinkBtn, pressed && styles.pressedScale]}
                testID="create-resident-account-button"
              >
                <MaterialCommunityIcons name="account-plus-outline" size={15} color="#1D4ED8" />
                <Text style={styles.auxLinkText}>{t('Create Account')}</Text>
              </Pressable>
              <Pressable
                disabled={isSubmitting}
                onPress={() => setHelpVisible(true)}
                style={({ pressed }) => [styles.auxLinkBtn, pressed && styles.pressedScale]}
              >
                <Text style={styles.forgotText}>{t('Forgot password?')}</Text>
              </Pressable>
            </View>

            <Pressable
              disabled={isSignInDisabled}
              onPress={handleLogin}
              onHoverIn={() => setHoveredTarget('login-btn')}
              onHoverOut={() => setHoveredTarget((cur) => (cur === 'login-btn' ? null : cur))}
              style={({ pressed }) => [
                  styles.signInBtn,
                  hoveredTarget === 'login-btn' && !isSignInDisabled && styles.signInBtnHover,
                  pressed && !isSignInDisabled && styles.signInBtnPressed,
                  isFormEmpty && !isSubmitting && styles.signInBtnMuted,
                  isSubmitting && styles.signInBtnDisabled,
              ]}
              testID="login-button"
            >
              {isSubmitting ? (
                <>
                  <ActivityIndicator animating color="#FFFFFF" size="small" />
                  <Text style={styles.signInBtnText}>{t('common.loading')}</Text>
                </>
              ) : (
                <>
                  <MaterialCommunityIcons name="login-variant" size={19} color="#FFFFFF" />
                  <Text style={styles.signInBtnText}>{t('login.button')}</Text>
                </>
              )}
            </Pressable>
          </View>
        );
    }

    function renderRoleSelectionCard() {
        const personaCount = availablePersonas.length;
        return (
          <View style={[styles.personaGlassCard, !isWide && styles.personaGlassCardMobile, webBlur(18)]}>
            <View style={styles.personaTop}>
              <MaterialCommunityIcons name="badge-account-outline" size={17} color="#334155" />
              <Text style={styles.personaHeader}>{t('QUICK DEMO ACCOUNTS')}</Text>
            </View>

            {demoAccountsQuery.isLoading ? (
              <View style={styles.demoLoading}>
                <ActivityIndicator size="small" color="#1D4ED8" />
                <Text style={styles.demoHint}>{t('common.loading')}</Text>
              </View>
            ) : null}

            {!demoAccountsQuery.isLoading && demoAccountsQuery.isError ? (
              <Text style={styles.demoHint}>{t('login.error.network')}</Text>
            ) : null}

            {!demoAccountsQuery.isLoading && !demoAccountsQuery.isError && personaCount === 0 ? (
              <Text style={styles.demoHint}>{t('societySelection.noDemoAccounts')}</Text>
            ) : null}

            <View style={styles.personaGrid}>
              {availablePersonas.map((p, idx) => {
                  const key = p.username ?? p.id;
                  const isServiceProviderGroup = p.id === 'service_provider';
                  const isSelected = !isServiceProviderGroup && selectedRoleKey === key;
                  const shouldSpanFull = personaCount % 2 === 1 && idx === personaCount - 1;
                  return (
                    <Role3DCard
                      key={key}
                      index={idx}
                      title={translateIfKnown(`login.persona.${p.label}`, p.label)}
                      subtitle={translateIfKnown(`login.role.${p.role}`, p.role)}
                      icon={p.icon}
                      accentColor={p.color}
                      badgeBg={p.bg}
                      depthColor={p.depthColor}
                      isSelected={isSelected}
                      showChevron={isServiceProviderGroup}
                      disabled={isSubmitting}
                      fullWidth={shouldSpanFull}
                      compact={isExtraCompact}
                      reducedMotion={reducedMotion}
                      testID={`role-card-${key}`}
                      onPress={() => {
                          if (isServiceProviderGroup) {
                              router.push('/(auth)/service-providers');
                          }
                          else {
                              selectPersona(p);
                          }
                      }}
                    />
                  );
              })}
            </View>
          </View>
        );
    }

    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          style={styles.scrollRoot}
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.heroStage, { minHeight: height }]}>
            <View style={styles.heroBackdrop} pointerEvents="none">
              {isSceneActive ? (
                <Login3DBackdrop
                  isActive={isSceneActive}
                  compact={isCompact}
                  stageWidth={width}
                  stageHeight={height}
                />
              ) : null}
              <View style={isWide ? styles.desktopVeil : styles.mobileVeil} />
            </View>

            {isWide ? (
              <View style={styles.desktopWrap}>
                <View style={styles.desktopTopBar}>
                  <View style={styles.brandRow}>
                    <View style={styles.logoBadge}>
                      <MaterialCommunityIcons name="shield-lock-outline" size={22} color="#FFFFFF" />
                    </View>
                    <View>
                      <Text style={styles.navBrandTitle}>OneSociety</Text>
                      <Text style={styles.navBrandSubtitle} numberOfLines={1}>
                        <TranslatedText style={styles.navBrandSubtitle}>{societyTitle}</TranslatedText>{` • ${t('Smart Living')}`}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.navRight}>
                    <Pressable
                      onPress={() => router.replace('/(auth)/society-selection')}
                      style={({ pressed }) => [styles.topPillBtn, webBlur(12), pressed && styles.pressedScale]}
                    >
                      <MaterialCommunityIcons name="office-building-marker-outline" size={15} color="#DBEAFE" />
                      <Text style={styles.topPillText}>{t('Change Society')}</Text>
                    </Pressable>

                    <View style={[styles.langGroupDark, webBlur(12)]}>
                      {LANGUAGES.map((lang) => {
                          const active = currentLang === lang.code;
                          return (
                            <Pressable
                              key={lang.code}
                              onPress={() => setAppLanguage(lang.code)}
                              style={[styles.langChipDark, active && styles.langChipActiveDark]}
                            >
                              <Text style={[styles.langTextDark, active && styles.langTextActiveDark]}>
                                {lang.label}
                              </Text>
                            </Pressable>
                          );
                      })}
                    </View>

                    <Pressable
                      onPress={() => setHelpVisible(true)}
                      style={({ pressed }) => [styles.topPillBtn, webBlur(12), pressed && styles.pressedScale]}
                    >
                      <Text style={styles.topPillText}>{t('Help')}</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.desktopBodyRow}>
                  <Animated.View
                    style={[
                        styles.desktopCenterStack,
                        !reducedMotion && {
                            opacity: stackEntrance,
                            transform: [{ translateY: stackTranslateY }],
                        },
                    ]}
                  >
                    <View style={[styles.desktopBrandBanner, webBlur(16)]}>
                      <View style={styles.logoBadge}>
                        <MaterialCommunityIcons name="shield-lock-outline" size={24} color="#FFFFFF" />
                      </View>
                      <View style={styles.bannerCopy}>
                        <Text style={styles.bannerTitle}>OneSociety</Text>
                        <Text style={styles.bannerSub} numberOfLines={1}>
                          <TranslatedText style={styles.bannerSub}>{societyTitle}</TranslatedText>{` • ${t('Smart Living')}`}
                        </Text>
                      </View>
                    </View>

                    {renderSignInCard()}
                    {renderRoleSelectionCard()}
                  </Animated.View>
                </View>
              </View>
            ) : (
              <View
                style={[
                    styles.mobileWrap,
                    {
                        paddingTop: Math.max(insets.top + 10, 18),
                        paddingBottom: Math.max(insets.bottom + 14, 22),
                    },
                ]}
              >
                <View style={styles.mobileTopUtility}>
                  <Pressable
                    onPress={() => router.replace('/(auth)/society-selection')}
                    style={[styles.mobileBackPill, webBlur(12)]}
                    accessibilityRole="button"
                  >
                    <MaterialCommunityIcons name="arrow-left" size={16} color="#F8FAFC" />
                    <Text style={styles.mobileBackText}>{t('Societies')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setHelpVisible(true)}
                    style={[styles.mobileBackPill, webBlur(12)]}
                    accessibilityRole="button"
                  >
                    <MaterialCommunityIcons name="help-circle-outline" size={16} color="#F8FAFC" />
                    <Text style={styles.mobileBackText}>{t('Help')}</Text>
                  </Pressable>
                </View>

                <View style={styles.mobileHeroCenter}>
                  <View style={styles.mobileLogoBadge}>
                    <MaterialCommunityIcons name="shield-lock-outline" size={26} color="#FFFFFF" />
                  </View>
                  <Text style={styles.mobileBrandTitle}>OneSociety</Text>
                  <Text style={styles.mobileBrandSubtitle} numberOfLines={1}>
                    <TranslatedText style={styles.mobileBrandSubtitle}>{societyTitle}</TranslatedText>{` • ${t('Smart Living')}`}
                  </Text>
                </View>

                <Animated.View
                  style={[
                      styles.mobileStack,
                      !reducedMotion && {
                          opacity: stackEntrance,
                          transform: [{ translateY: stackTranslateY }],
                      },
                  ]}
                >
                  {renderSignInCard()}
                  {renderRoleSelectionCard()}
                </Animated.View>

                <View style={[styles.mobileLangBar, webBlur(14)]}>
                  {LANGUAGES.map((lang) => {
                      const active = currentLang === lang.code;
                      return (
                        <Pressable
                          key={lang.code}
                          onPress={() => setAppLanguage(lang.code)}
                          style={[styles.langChipDark, active && styles.langChipActiveDark]}
                        >
                          <Text style={[styles.langTextDark, active && styles.langTextActiveDark]}>
                            {lang.label}
                          </Text>
                        </Pressable>
                      );
                  })}
                </View>
              </View>
            )}
          </View>
        </ScrollView>

        <Portal>
          <Dialog visible={helpVisible} onDismiss={() => setHelpVisible(false)} style={styles.helpDialog}>
            <Dialog.Title>{t('Sign In Help')}</Dialog.Title>
            <Dialog.Content>
              <Text style={styles.helpBody}>
                {t('Select any of the five roles (Resident, President, Security Guard, Service Provider, or Supplier) to auto-fill demo credentials or open the dedicated provider login. Residents can also sign in using their Flat Number (e.g. A-102).')}
              </Text>
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setHelpVisible(false)}>{t('OK')}</Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>

        <Snackbar
          visible={snackbarVisible}
          onDismiss={() => setSnackbarVisible(false)}
          duration={4000}
          action={{ label: t('common.cancel'), onPress: () => setSnackbarVisible(false) }}
        >
          {snackbarMessage}
        </Snackbar>
      </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1, backgroundColor: '#070E1A' },
    scrollRoot: { flex: 1, backgroundColor: '#070E1A' },
    scrollContainer: { flexGrow: 1, backgroundColor: '#070E1A' },
    heroStage: {
        position: 'relative',
        flexGrow: 1,
        width: '100%',
        overflow: 'hidden',
        backgroundColor: '#091428',
    },
    heroBackdrop: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    desktopVeil: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(7, 14, 28, 0.28)',
    },
    mobileVeil: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(7, 14, 28, 0.42)',
    },
    desktopWrap: {
        flex: 1,
        width: '100%',
        maxWidth: 1340,
        alignSelf: 'center',
        paddingHorizontal: 28,
        paddingTop: 20,
        paddingBottom: 28,
        justifyContent: 'space-between',
    },
    desktopTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    logoBadge: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: '#2563EB',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.4,
        shadowRadius: 12,
        elevation: 6,
    },
    navBrandTitle: {
        fontSize: 19,
        fontWeight: '800',
        color: '#F8FAFC',
        letterSpacing: -0.3,
    },
    navBrandSubtitle: {
        fontSize: 12,
        color: '#CBD5E1',
        marginTop: 1,
    },
    navRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    topPillBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 38,
        paddingHorizontal: 14,
        borderRadius: 10,
        backgroundColor: 'rgba(15, 23, 42, 0.56)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.35)',
    },
    topPillText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#F1F5F9',
    },
    langGroupDark: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        padding: 4,
        borderRadius: 11,
        backgroundColor: 'rgba(15, 23, 42, 0.56)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.3)',
    },
    langChipDark: {
        minHeight: 30,
        paddingHorizontal: 12,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    langChipActiveDark: {
        backgroundColor: '#2563EB',
    },
    langTextDark: {
        fontSize: 12.5,
        fontWeight: '600',
        color: '#CBD5E1',
    },
    langTextActiveDark: {
        color: '#FFFFFF',
    },
    desktopBodyRow: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 14,
    },
    desktopCenterStack: {
        width: '100%',
        maxWidth: 520,
        gap: 14,
    },
    desktopBrandBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 18,
        backgroundColor: 'rgba(30, 58, 138, 0.52)',
        borderWidth: 1,
        borderColor: 'rgba(147, 197, 253, 0.32)',
        shadowColor: '#020617',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 18,
        elevation: 6,
    },
    bannerCopy: {
        flex: 1,
        minWidth: 0,
    },
    bannerTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: -0.3,
    },
    bannerSub: {
        fontSize: 12.5,
        color: '#DBEAFE',
        marginTop: 1,
    },
    glassCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.94)',
        borderRadius: 22,
        padding: 22,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.85)',
        shadowColor: '#020617',
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.28,
        shadowRadius: 28,
        elevation: 10,
    },
    glassCardMobile: {
        padding: 18,
        borderRadius: 20,
    },
    cardTitleBlock: {
        marginBottom: 12,
    },
    cardHeader: {
        fontWeight: '800',
        color: '#0F172A',
        letterSpacing: -0.3,
    },
    cardHeaderCompact: {
        fontSize: 20,
    },
    cardSub: {
        fontSize: 12.5,
        color: '#475569',
        marginTop: 2,
    },
    modeToggleRow: {
        flexDirection: 'row',
        gap: 6,
        backgroundColor: '#E2E8F0',
        borderRadius: 11,
        padding: 4,
        marginBottom: 12,
    },
    modeToggleBtn: {
        flex: 1,
        minHeight: 36,
        borderRadius: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 8,
    },
    modeToggleBtnActive: {
        backgroundColor: '#1E40AF',
    },
    modeToggleText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#334155',
    },
    modeToggleTextActive: {
        color: '#FFFFFF',
    },
    formAlertBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        marginBottom: 10,
    },
    formAlertText: {
        flex: 1,
        fontSize: 12.5,
        color: '#991B1B',
        fontWeight: '600',
    },
    fieldGroup: {
        marginBottom: 10,
    },
    fieldLabel: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#334155',
        marginBottom: 5,
    },
    inputShell: {
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
        overflow: 'hidden',
    },
    inputShellFocused: {
        borderColor: '#2563EB',
    },
    inputShellError: {
        borderColor: '#DC2626',
    },
    input: {
        backgroundColor: 'transparent',
        height: 48,
        fontSize: 15,
    },
    inputContent: {
        paddingVertical: 0,
    },
    inlineErrorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 4,
    },
    inlineErrorText: {
        fontSize: 12,
        color: '#B91C1C',
        fontWeight: '600',
    },
    auxRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
        marginTop: 2,
    },
    auxLinkBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 4,
    },
    auxLinkText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#1D4ED8',
    },
    forgotText: {
        fontSize: 12.5,
        fontWeight: '600',
        color: '#2563EB',
    },
    signInBtn: {
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: '#2563EB',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        shadowColor: '#1D4ED8',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        elevation: 4,
    },
    signInBtnHover: {
        backgroundColor: '#1D4ED8',
    },
    signInBtnPressed: {
        transform: [{ scale: 0.985 }],
    },
    signInBtnMuted: {
        backgroundColor: '#3B82F6',
    },
    signInBtnDisabled: {
        opacity: 0.72,
    },
    signInBtnText: {
        fontSize: 15,
        fontWeight: '800',
        color: '#FFFFFF',
    },
    personaGlassCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.92)',
        borderRadius: 22,
        padding: 18,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.85)',
        shadowColor: '#020617',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.24,
        shadowRadius: 24,
        elevation: 8,
    },
    personaGlassCardMobile: {
        padding: 15,
        borderRadius: 20,
    },
    personaTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 10,
    },
    personaHeader: {
        fontSize: 11.5,
        fontWeight: '800',
        color: '#334155',
        letterSpacing: 0.6,
    },
    demoLoading: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 8,
    },
    demoHint: {
        fontSize: 12.5,
        color: '#475569',
    },
    personaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 8,
    },
    mobileWrap: {
        flex: 1,
        width: '100%',
        maxWidth: 500,
        alignSelf: 'center',
        paddingHorizontal: 14,
        gap: 13,
    },
    mobileTopUtility: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    mobileBackPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(15, 23, 42, 0.56)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.32)',
    },
    mobileBackText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#F1F5F9',
    },
    mobileHeroCenter: {
        alignItems: 'center',
        marginTop: 2,
        marginBottom: 4,
    },
    mobileLogoBadge: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: '#2563EB',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.45,
        shadowRadius: 12,
        elevation: 6,
    },
    mobileBrandTitle: {
        fontSize: 22,
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: -0.3,
    },
    mobileBrandSubtitle: {
        fontSize: 12.5,
        color: '#CBD5E1',
        marginTop: 2,
        textAlign: 'center',
    },
    mobileStack: {
        gap: 12,
    },
    mobileLangBar: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        gap: 4,
        padding: 4,
        marginTop: 4,
        borderRadius: 12,
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.32)',
    },
    pressedScale: {
        transform: [{ scale: 0.97 }],
    },
    helpDialog: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
    },
    helpBody: {
        fontSize: 14,
        lineHeight: 20,
        color: '#334155',
    },
});
