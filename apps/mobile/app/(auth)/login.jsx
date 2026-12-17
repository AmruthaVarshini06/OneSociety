import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Pressable } from 'react-native';
import { TextInput, Text, Snackbar, ActivityIndicator, Surface } from 'react-native-paper';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { authService } from '../../src/services/auth';
import { useAuthStore } from '../../src/store/auth';
import { normalizeLocale, setAppLanguage, translateIfKnown, translateServerMessage } from '../../src/i18n';

const QUICK_PERSONAS = [
    {
        label: 'Resident (Suresh)',
        role: 'Flat A-102',
        username: 'suresh.kumar',
        flatNumber: 'A-102',
        loginMode: 'FLAT',
        pass: 'Demo@1234',
        icon: 'home-account',
        color: '#1D4ED8',
        bg: '#EFF6FF',
    },
    {
        label: 'President (Ramesh)',
        role: 'Flat A-101 • Admin',
        username: 'ramesh.naidu',
        pass: 'Demo@1234',
        icon: 'crown',
        color: '#4338CA',
        bg: '#EEF2FF',
    },
    {
        label: 'Security Guard',
        role: 'Gate 1 • Ramu',
        username: 'guard.gate1',
        pass: 'Guard@1234',
        icon: 'shield-account',
        color: '#1E3A8A',
        bg: '#DBEAFE',
    },
    {
        id: 'service_provider',
        label: 'Service Provider',
        role: 'Maid • Tutor',
        icon: 'briefcase-account',
        color: '#B45309',
        bg: '#FEF3C7',
    },
    {
        label: 'Supplier (Krishna)',
        role: 'Bulk Wholesale',
        username: 'supplier.fresh',
        pass: 'Supplier@1234',
        icon: 'storefront-outline',
        color: '#1D4ED8',
        bg: '#EFF6FF',
    },
];

export default function LoginScreen() {
    const { t, i18n } = useTranslation();
    const currentLang = normalizeLocale(i18n.language);
    const router = useRouter();
    const params = useLocalSearchParams();
    const { setTokens, setUser } = useAuthStore();
    const selectedSociety = useAuthStore((s) => s.selectedSociety);
    const passwordInputRef = useRef(null);

    const demoAccountsQuery = useQuery({
        queryKey: ['login-demo-accounts', selectedSociety?.id],
        queryFn: () => authService.getDemoAccounts(selectedSociety.id),
        enabled: !!selectedSociety?.id,
    });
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
    const [selectedRoleKey, setSelectedRoleKey] = useState(null);
    const hasInitializedLoginRef = useRef(false);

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

    const availablePersonas = QUICK_PERSONAS.filter((persona) => (
        persona.id === 'service_provider'
            ? demoAccountsQuery.data?.hasServiceProviders
            : demoAccountsQuery.data?.usernames.includes(persona.username)
    ));

    const loginMutation = useMutation({
        mutationFn: () => authService.login(identifier, password, undefined, selectedSociety?.id, {
            loginMode: loginMode === 'FLAT' ? 'flat' : 'username',
        }),
        onSuccess: (data) => {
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
            const rawMessage = error.response?.data?.message;
            const message = !error.response
                ? t('login.error.network')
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
            case 'provider_external': return 'provider';
            default: return 'resident';
        }
    }

    function validate() {
        let valid = true;
        if (!identifier.trim()) {
            setIdentifierError(loginMode === 'FLAT' ? t('Flat number is required') : t('login.error.required'));
            valid = false;
        }
        else {
            setIdentifierError('');
        }
        if (!password.trim()) {
            setPasswordError(t('login.error.required'));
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
        setLoginMode(mode);
        setSelectedRoleKey(key);
        setIdentifier(mode === 'FLAT' ? p.flatNumber : p.username);
        setPassword(p.pass);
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

    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.innerWrap}>
            <View style={styles.topUtilityBar}>
              <View style={styles.langPillGroup}>
                {[
                    { code: 'en', label: 'English' },
                    { code: 'te', label: 'తెలుగు' },
                    { code: 'hi', label: 'हिंदी' },
                ].map((lang) => {
                    const active = currentLang === lang.code;
                    const hovered = hoveredTarget === `lang-${lang.code}`;
                    return (<Pressable
                        key={lang.code}
                        onPress={() => setAppLanguage(lang.code)}
                        onHoverIn={() => setHoveredTarget(`lang-${lang.code}`)}
                        onHoverOut={() => setHoveredTarget((cur) => (cur === `lang-${lang.code}` ? null : cur))}
                        style={({ pressed }) => [
                            styles.langChip,
                            active && styles.langChipActive,
                            !active && hovered && styles.langChipHover,
                            pressed && styles.pressedScale,
                        ]}
                    >
                      <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                        {lang.label}
                      </Text>
                    </Pressable>);
                })}
              </View>
            </View>

            <Surface style={styles.heroBanner} elevation={2}>
              <View style={styles.logoBadge}>
                <MaterialCommunityIcons name="shield-lock-outline" size={28} color="#FFFFFF"/>
              </View>
              <View style={styles.heroTextWrap}>
                <Text variant="headlineSmall" style={styles.brandTitle}>OneSociety</Text>
                <Text style={styles.brandSubtitle}>{selectedSociety?.name || t('login.brandSubtitle')}</Text>
              </View>
            </Surface>

            <Surface style={styles.card} elevation={2}>
              <View style={styles.cardTitleBlock}>
                <Text variant="headlineSmall" style={styles.cardHeader}>{t('Sign In')}</Text>
                <Text style={styles.cardSub}>
                  {loginMode === 'FLAT'
                    ? t('Residents sign in with their flat number and password.')
                    : t('Staff, President, and Suppliers sign in with username and password.')}
                </Text>
              </View>

              <View style={styles.modeToggleRow}>
                <Pressable
                  onPress={() => switchLoginMode('FLAT')}
                  style={[styles.modeToggleBtn, loginMode === 'FLAT' && styles.modeToggleBtnActive]}
                  testID="mode-flat-btn"
                >
                  <MaterialCommunityIcons name="home-outline" size={16} color={loginMode === 'FLAT' ? '#FFFFFF' : '#334155'}/>
                  <Text style={[styles.modeToggleText, loginMode === 'FLAT' && styles.modeToggleTextActive]}>
                    {t('Resident (Flat No.)')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchLoginMode('USERNAME')}
                  style={[styles.modeToggleBtn, loginMode === 'USERNAME' && styles.modeToggleBtnActive]}
                  testID="mode-username-btn"
                >
                  <MaterialCommunityIcons name="badge-account-outline" size={16} color={loginMode === 'USERNAME' ? '#FFFFFF' : '#334155'}/>
                  <Text style={[styles.modeToggleText, loginMode === 'USERNAME' && styles.modeToggleTextActive]}>
                    {t('Staff / Admin')}
                  </Text>
                </Pressable>
              </View>

              {!!formError && (<View style={styles.formAlertBox} accessibilityRole="alert">
                  <MaterialCommunityIcons name="alert-circle" size={20} color="#B91C1C"/>
                  <Text style={styles.formAlertText}>{formError}</Text>
                </View>)}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  {loginMode === 'FLAT' ? t('Flat Number') : t('login.username')}
                </Text>
                <View style={[
                    styles.inputShell,
                    focusedField === 'username' && styles.inputShellFocused,
                    !!identifierError && styles.inputShellError,
                ]}>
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
                    placeholder={loginMode === 'FLAT' ? t('e.g. A-102') : undefined}
                    disabled={isSubmitting}
                    textColor="#0F172A"
                    placeholderTextColor="#64748B"
                    left={<TextInput.Icon icon={loginMode === 'FLAT' ? 'home-outline' : 'account-outline'} color={identifierError ? '#DC2626' : focusedField === 'username' ? '#1D4ED8' : '#475569'}/>}
                    style={styles.input}
                    contentStyle={styles.inputContent}
                    error={!!identifierError}
                    testID="username-input"
                  />
                </View>
                {!!identifierError && (<View style={styles.inlineErrorRow}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#B91C1C"/>
                    <Text style={styles.inlineErrorText}>{identifierError}</Text>
                  </View>)}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('login.password')}</Text>
                <View style={[
                    styles.inputShell,
                    focusedField === 'password' && styles.inputShellFocused,
                    !!passwordError && styles.inputShellError,
                ]}>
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
                    disabled={isSubmitting}
                    textColor="#0F172A"
                    placeholderTextColor="#64748B"
                    left={<TextInput.Icon icon="lock-outline" color={passwordError ? '#DC2626' : focusedField === 'password' ? '#1D4ED8' : '#475569'}/>}
                    right={<TextInput.Icon icon={passwordVisible ? 'eye-off-outline' : 'eye-outline'} color="#334155" onPress={() => setPasswordVisible(!passwordVisible)}/>}
                    style={styles.input}
                    contentStyle={styles.inputContent}
                    error={!!passwordError}
                    testID="password-input"
                  />
                </View>
                {!!passwordError && (<View style={styles.inlineErrorRow}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#B91C1C"/>
                    <Text style={styles.inlineErrorText}>{passwordError}</Text>
                  </View>)}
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
                {isSubmitting ? (<>
                    <ActivityIndicator animating color="#FFFFFF" size="small"/>
                    <Text style={styles.signInBtnText}>{t('common.loading')}</Text>
                  </>) : (<>
                    <MaterialCommunityIcons name="login-variant" size={20} color="#FFFFFF"/>
                    <Text style={styles.signInBtnText}>{t('login.button')}</Text>
                  </>)}
              </Pressable>

              <Pressable
                disabled={isSubmitting}
                onPress={() => router.push('/(auth)/register')}
                style={({ pressed }) => [styles.registerLinkBtn, pressed && styles.pressedScale]}
                testID="create-resident-account-button"
              >
                <MaterialCommunityIcons name="account-plus-outline" size={18} color="#1D4ED8"/>
                <Text style={styles.registerLinkText}>{t('Create Account (Resident / President)')}</Text>
              </Pressable>
            </Surface>

            <Surface style={styles.personaSurface} elevation={1}>
              <View style={styles.personaTop}>
                <MaterialCommunityIcons name="badge-account-outline" size={18} color="#334155"/>
                <Text style={styles.personaHeader}>{t('QUICK DEMO ACCOUNTS')}</Text>
              </View>
              {demoAccountsQuery.isLoading ? (
                <View style={styles.demoLoading}>
                  <ActivityIndicator size="small" color="#1D4ED8"/>
                  <Text style={styles.personaRole}>{t('common.loading')}</Text>
                </View>
              ) : null}
              {!demoAccountsQuery.isLoading && demoAccountsQuery.isError ? (
                <Text style={styles.personaRole}>{t('login.error.network')}</Text>
              ) : null}
              {!demoAccountsQuery.isLoading && !demoAccountsQuery.isError && availablePersonas.length === 0 ? (
                <Text style={styles.personaRole}>{t('societySelection.noDemoAccounts')}</Text>
              ) : null}
              <View style={styles.personaGrid}>
                {availablePersonas.map((p) => {
                    const key = p.username ?? p.id;
                    const isServiceProviderGroup = p.id === 'service_provider';
                    const isSelected = !isServiceProviderGroup && selectedRoleKey === key;
                    const hovered = hoveredTarget === `persona-${key}`;
                    return (<Pressable
                        key={key}
                        disabled={isSubmitting}
                        onPress={() => {
                            if (isServiceProviderGroup) {
                                router.push('/(auth)/service-providers');
                            }
                            else {
                                selectPersona(p);
                            }
                        }}
                        onHoverIn={() => setHoveredTarget(`persona-${key}`)}
                        onHoverOut={() => setHoveredTarget((cur) => (cur === `persona-${key}` ? null : cur))}
                        style={({ pressed }) => [
                            styles.personaCard,
                            hovered && !isSelected && styles.personaCardHover,
                            isSelected && { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
                            pressed && styles.pressedScale,
                        ]}
                    >
                        <View style={[styles.personaIconBox, { backgroundColor: p.bg }]}>
                          <MaterialCommunityIcons name={p.icon} size={20} color={p.color}/>
                        </View>
                        <View style={styles.personaMeta}>
                          <Text style={[styles.personaTitle, isSelected && styles.personaTitleActive]} numberOfLines={1}>
                            {translateIfKnown(`login.persona.${p.label}`, p.label)}
                          </Text>
                          <Text style={styles.personaRole} numberOfLines={1}>
                            {translateIfKnown(`login.role.${p.role}`, p.role)}
                          </Text>
                        </View>
                        {isServiceProviderGroup ? (
                          <MaterialCommunityIcons name="chevron-right" size={18} color="#475569"/>
                        ) : isSelected ? (
                          <MaterialCommunityIcons name="check-circle" size={18} color="#1D4ED8"/>
                        ) : null}
                      </Pressable>);
                })}
              </View>
            </Surface>
          </View>
        </ScrollView>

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
    flex: { flex: 1, backgroundColor: '#F1F5F9' },
    container: { flexGrow: 1, justifyContent: 'center', padding: 18, paddingVertical: 28 },
    innerWrap: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: 16 },
    topUtilityBar: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
    langPillGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#E2E8F0',
        borderRadius: 12,
        padding: 4,
        gap: 4,
    },
    langChip: {
        minHeight: 38,
        paddingHorizontal: 14,
        borderRadius: 9,
        justifyContent: 'center',
        alignItems: 'center',
    },
    langChipHover: {
        backgroundColor: '#F8FAFC',
    },
    langChipActive: {
        backgroundColor: '#0F172A',
    },
    langChipText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#334155',
    },
    langChipTextActive: {
        color: '#FFFFFF',
    },
    heroBanner: {
        backgroundColor: '#0F172A',
        borderRadius: 18,
        paddingHorizontal: 20,
        paddingVertical: 18,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        borderWidth: 1,
        borderColor: '#1E293B',
    },
    logoBadge: {
        width: 54,
        height: 54,
        borderRadius: 14,
        backgroundColor: '#1D4ED8',
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroTextWrap: { flex: 1 },
    brandTitle: { fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.2 },
    brandSubtitle: { color: '#CBD5E1', fontSize: 13, fontWeight: '600', marginTop: 3, lineHeight: 18 },
    card: {
        borderRadius: 18,
        padding: 22,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        gap: 16,
    },
    cardTitleBlock: { gap: 4 },
    cardHeader: { fontWeight: '900', color: '#0F172A' },
    cardSub: { fontSize: 14, color: '#475569', lineHeight: 20 },
    formAlertBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1.5,
        borderColor: '#FCA5A5',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    formAlertText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#991B1B', lineHeight: 18 },
    fieldGroup: { gap: 6 },
    fieldLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    inputShell: {
        borderRadius: 12,
        borderWidth: 2,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
        overflow: 'hidden',
    },
    inputShellFocused: {
        borderColor: '#1D4ED8',
        backgroundColor: '#F8FAFC',
    },
    inputShellError: {
        borderColor: '#DC2626',
        backgroundColor: '#FEF2F2',
    },
    input: {
        backgroundColor: 'transparent',
        height: 54,
        fontSize: 16,
    },
    inputContent: {
        fontSize: 16,
        fontWeight: '600',
        color: '#0F172A',
    },
    inlineErrorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    inlineErrorText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#B91C1C',
        flex: 1,
    },
    signInBtn: {
        marginTop: 4,
        minHeight: 54,
        borderRadius: 12,
        backgroundColor: '#1D4ED8',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingHorizontal: 20,
    },
    signInBtnHover: {
        backgroundColor: '#1E40AF',
    },
    signInBtnPressed: {
        backgroundColor: '#1E3A8A',
        transform: [{ scale: 0.99 }],
    },
    signInBtnMuted: {
        backgroundColor: '#475569',
    },
    signInBtnDisabled: {
        backgroundColor: '#64748B',
        opacity: 0.85,
    },
    signInBtnText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.2 },
    modeToggleRow: {
        flexDirection: 'row',
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 4,
        gap: 4,
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    modeToggleBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 9,
        borderRadius: 9,
    },
    modeToggleBtnActive: {
        backgroundColor: '#1D4ED8',
    },
    modeToggleText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#334155',
    },
    modeToggleTextActive: {
        color: '#FFFFFF',
    },
    registerLinkBtn: {
        minHeight: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#BFDBFE',
        backgroundColor: '#EFF6FF',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 14,
    },
    registerLinkText: {
        fontSize: 14,
        fontWeight: '800',
        color: '#1D4ED8',
    },
    personaSurface: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        gap: 12,
    },
    personaTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    personaHeader: { fontSize: 12, fontWeight: '800', color: '#334155', letterSpacing: 0.8 },
    personaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    personaCard: {
        flexGrow: 1,
        flexBasis: '47%',
        minWidth: 196,
        minHeight: 58,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    personaCardHover: {
        backgroundColor: '#F1F5F9',
        borderColor: '#94A3B8',
    },
    personaIconBox: {
        width: 38,
        height: 38,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    personaMeta: { flex: 1 },
    personaTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    personaTitleActive: { color: '#1E3A8A' },
    personaRole: { fontSize: 12, fontWeight: '600', color: '#475569', marginTop: 1 },
    pressedScale: { opacity: 0.9 },
});
