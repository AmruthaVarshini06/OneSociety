import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity } from 'react-native';
import { TextInput, Text, HelperText, Snackbar, ActivityIndicator, Surface } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { authService } from '../../src/services/auth';
import { useAuthStore } from '../../src/store/auth';

const QUICK_PERSONAS = [
    {
        label: 'Resident (Suresh)',
        role: 'Flat A-102',
        username: 'suresh.kumar',
        pass: 'Demo@1234',
        icon: 'home-account',
        color: '#1E3A8A',
        bg: '#EFF6FF',
    },
    {
        label: 'President (Ramesh)',
        role: 'Flat A-101 • Admin',
        username: 'ramesh.naidu',
        pass: 'Demo@1234',
        icon: 'crown',
        color: '#6D28D9',
        bg: '#F5F3FF',
    },
    {
        label: 'Security Guard',
        role: 'Gate 1 • Ramu',
        username: 'guard.gate1',
        pass: 'Guard@1234',
        icon: 'shield-account',
        color: '#0369A1',
        bg: '#F0F9FF',
    },
    {
        id: 'service_provider',
        label: 'Service Provider',
        role: 'Maid • Tutor',
        icon: 'briefcase-account',
        color: '#D97706',
        bg: '#FFFBEB',
    },
    {
        label: 'Delivery Agent',
        role: 'Delivery Partner',
        username: 'delivery.1',
        pass: 'Delivery@1',
        icon: 'truck-delivery',
        color: '#475569',
        bg: '#F8FAFC',
    },
];

const SERVICE_PROVIDER_OPTIONS = [
    {
        label: 'Maid (Sunita)',
        role: 'Domestic Help',
        username: 'sunita_maid',
        pass: 'Provider#123',
        icon: 'broom',
        color: '#D97706',
        bg: '#FFFBEB',
    },
    {
        label: 'Tutor (Priya)',
        role: 'Resident Tutor',
        username: 'priya_a202',
        pass: 'Provider#123',
        icon: 'school',
        color: '#15803D',
        bg: '#F0FDF4',
    },
];

export default function LoginScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { setTokens, setUser } = useAuthStore();
    const [username, setUsername] = useState('suresh.kumar');
    const [password, setPassword] = useState('Demo@1234');
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [usernameError, setUsernameError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');
    const [showServiceProviders, setShowServiceProviders] = useState(false);

    const loginMutation = useMutation({
        mutationFn: () => authService.login(username, password),
        onSuccess: (data) => {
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
            const message = !error.response
                ? 'Cannot reach server. Make sure the backend is running on port 3000.'
                : (error.response?.data?.message ?? t('login.error.invalidCredentials'));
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
            case 'delivery_partner': return 'delivery';
            default: return 'resident';
        }
    }

    function validate() {
        let valid = true;
        if (!username.trim()) {
            setUsernameError(t('login.error.required'));
            valid = false;
        }
        else {
            setUsernameError('');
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
        if (!validate())
            return;
        loginMutation.mutate();
    }

    function selectPersona(p) {
        setUsername(p.username);
        setPassword(p.pass);
        setUsernameError('');
        setPasswordError('');
    }

    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.innerWrap}>
            <Surface style={styles.heroBanner} elevation={2}>
              <View style={styles.logoBadge}>
                <MaterialCommunityIcons name="office-building" size={30} color="#FFFFFF"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="headlineSmall" style={styles.brandTitle}>OneSociety</Text>
                <Text style={styles.brandSubtitle}>Green Valley Apartments • Smart Living</Text>
              </View>
            </Surface>

            <Surface style={styles.card} elevation={2}>
              <Text variant="titleLarge" style={styles.cardHeader}>{t('Sign In')}</Text>
              <Text style={styles.cardSub}>{t('Sign in with your society account or choose a demo role below.')}</Text>

              <TextInput
                label={t('login.username')}
                value={username}
                onChangeText={(text) => {
                    setUsername(text);
                    if (usernameError)
                        setUsernameError('');
                }}
                mode="outlined"
                autoCapitalize="none"
                autoCorrect={false}
                outlineColor="#CBD5E1"
                activeOutlineColor="#1E3A8A"
                left={<TextInput.Icon icon="account"/>}
                style={styles.input}
                error={!!usernameError}
                testID="username-input"
              />
              {!!usernameError && (
                <HelperText type="error" visible={!!usernameError}>
                  {usernameError}
                </HelperText>
              )}

              <TextInput
                label={t('login.password')}
                value={password}
                onChangeText={(text) => {
                    setPassword(text);
                    if (passwordError)
                        setPasswordError('');
                }}
                mode="outlined"
                secureTextEntry={!passwordVisible}
                outlineColor="#CBD5E1"
                activeOutlineColor="#1E3A8A"
                left={<TextInput.Icon icon="lock"/>}
                right={<TextInput.Icon icon={passwordVisible ? 'eye-off' : 'eye'} onPress={() => setPasswordVisible(!passwordVisible)}/>}
                style={styles.input}
                error={!!passwordError}
                testID="password-input"
              />
              {!!passwordError && (
                <HelperText type="error" visible={!!passwordError}>
                  {passwordError}
                </HelperText>
              )}

              <TouchableOpacity
                activeOpacity={0.85}
                disabled={loginMutation.isPending}
                style={[styles.signInBtn, loginMutation.isPending && { opacity: 0.7 }]}
                onPress={handleLogin}
                testID="login-button"
              >
                {loginMutation.isPending ? (
                  <ActivityIndicator animating color="#FFFFFF" size="small"/>
                ) : (
                  <>
                    <MaterialCommunityIcons name="login" size={18} color="#FFFFFF"/>
                    <Text style={styles.signInBtnText}>{t('login.button')}</Text>
                  </>
                )}
              </TouchableOpacity>
            </Surface>

            <Surface style={styles.personaSurface} elevation={1}>
              <View style={styles.personaTop}>
                <MaterialCommunityIcons name="account-switch" size={16} color="#475569"/>
                <Text style={styles.personaHeader}>{t('QUICK DEMO ACCOUNTS')}</Text>
              </View>
              <View style={styles.personaGrid}>
                {QUICK_PERSONAS.map((p) => {
                    const isServiceProviderGroup = p.id === 'service_provider';
                    const isSelected = isServiceProviderGroup
                        ? showServiceProviders || SERVICE_PROVIDER_OPTIONS.some((sp) => sp.username === username)
                        : username === p.username;
                    return (
                      <TouchableOpacity
                        key={p.username ?? p.id}
                        onPress={() => {
                            if (isServiceProviderGroup) {
                                setShowServiceProviders((prev) => !prev);
                            }
                            else {
                                setShowServiceProviders(false);
                                selectPersona(p);
                            }
                        }}
                        style={[
                            styles.personaCard,
                            isSelected && { borderColor: p.color, backgroundColor: p.bg },
                        ]}
                        activeOpacity={0.75}
                      >
                        <View style={[styles.personaIconBox, { backgroundColor: p.bg }]}>
                          <MaterialCommunityIcons name={p.icon} size={18} color={p.color}/>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.personaTitle, isSelected && { color: p.color }]} numberOfLines={1}>
                            {p.label}
                          </Text>
                          <Text style={styles.personaRole} numberOfLines={1}>{p.role}</Text>
                        </View>
                        {isServiceProviderGroup && (
                          <MaterialCommunityIcons
                            name={showServiceProviders ? 'chevron-up' : 'chevron-down'}
                            size={18}
                            color={isSelected ? p.color : '#64748B'}
                          />
                        )}
                      </TouchableOpacity>
                    );
                })}
              </View>
              {showServiceProviders && (
                <View style={styles.subPersonaWrap}>
                  <Text style={styles.subPersonaHeader}>SELECT SERVICE PROVIDER</Text>
                  <View style={styles.personaGrid}>
                    {SERVICE_PROVIDER_OPTIONS.map((sp) => {
                        const isSelected = username === sp.username;
                        return (
                          <TouchableOpacity
                            key={sp.username}
                            onPress={() => selectPersona(sp)}
                            style={[
                                styles.personaCard,
                                isSelected && { borderColor: sp.color, backgroundColor: sp.bg },
                            ]}
                            activeOpacity={0.75}
                          >
                            <View style={[styles.personaIconBox, { backgroundColor: sp.bg }]}>
                              <MaterialCommunityIcons name={sp.icon} size={18} color={sp.color}/>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.personaTitle, isSelected && { color: sp.color }]} numberOfLines={1}>
                                {sp.label}
                              </Text>
                              <Text style={styles.personaRole} numberOfLines={1}>{sp.role}</Text>
                            </View>
                          </TouchableOpacity>
                        );
                    })}
                  </View>
                </View>
              )}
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
    container: { flexGrow: 1, justifyContent: 'center', padding: 16, paddingVertical: 28 },
    innerWrap: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 14 },
    heroBanner: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 18,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    logoBadge: {
        width: 52,
        height: 52,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    brandTitle: { fontWeight: '900', color: '#FFFFFF' },
    brandSubtitle: { color: '#BFDBFE', fontSize: 13, fontWeight: '500', marginTop: 2 },
    card: {
        borderRadius: 18,
        padding: 22,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    cardHeader: { fontWeight: '900', color: '#0F172A' },
    cardSub: { fontSize: 13, color: '#64748B', marginBottom: 6 },
    input: { backgroundColor: '#FFFFFF' },
    signInBtn: {
        marginTop: 8,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#1E3A8A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    signInBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
    personaSurface: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    personaTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    personaHeader: { fontSize: 11, fontWeight: '800', color: '#475569', letterSpacing: 0.7 },
    personaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    personaCard: {
        flexGrow: 1,
        flexBasis: '48%',
        minWidth: 200,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 10,
    },
    personaIconBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    personaTitle: { fontSize: 12, fontWeight: '700', color: '#1E293B' },
    personaRole: { fontSize: 11, color: '#64748B', marginTop: 1 },
    subPersonaWrap: {
        marginTop: 4,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
        gap: 8,
    },
    subPersonaHeader: { fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.7 },
});
