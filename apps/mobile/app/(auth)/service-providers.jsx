import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity } from 'react-native';
import { TextInput, Text, HelperText, Snackbar, ActivityIndicator, Surface } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { authService } from '../../src/services/auth';
import { useAuthStore } from '../../src/store/auth';

const WORKER_ROLES = ['plumber', 'electrician', 'security', 'housekeeping', 'other'];

const SERVICE_PROVIDER_TYPES = [
    {
        id: 'MAID',
        label: 'Maid',
        role: 'Domestic Help Login',
        icon: 'broom',
        color: '#D97706',
        bg: '#FFFBEB',
    },
    {
        id: 'TUTOR',
        label: 'Tutor',
        role: 'External Tutor Login',
        icon: 'school',
        color: '#15803D',
        bg: '#F0FDF4',
    },
    {
        id: 'PLUMBER',
        label: 'Plumber',
        role: 'Plumbing Login',
        icon: 'pipe-wrench',
        color: '#0284C7',
        bg: '#E0F2FE',
    },
    {
        id: 'ELECTRICIAN',
        label: 'Electrician',
        role: 'Electrical Login',
        icon: 'lightning-bolt',
        color: '#EA580C',
        bg: '#FFF7ED',
    },
    {
        id: 'SECURITY',
        label: 'Security',
        role: 'Security Staff Login',
        icon: 'shield-account',
        color: '#4F46E5',
        bg: '#EEF2FF',
    },
    {
        id: 'HOUSEKEEPING',
        label: 'Housekeeping',
        role: 'Cleaning & Waste Login',
        icon: 'spray-bottle',
        color: '#059669',
        bg: '#ECFDF5',
    },
    {
        id: 'OTHER',
        label: 'Other',
        role: 'General Maintenance',
        icon: 'wrench',
        color: '#475569',
        bg: '#F1F5F9',
    },
];

export default function ServiceProviderLoginScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { setTokens, setUser } = useAuthStore();
    const selectedSociety = useAuthStore((s) => s.selectedSociety);
    const [selectedType, setSelectedType] = useState('MAID');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [usernameError, setUsernameError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');

    const selectedMeta = SERVICE_PROVIDER_TYPES.find((item) => item.id === selectedType) || SERVICE_PROVIDER_TYPES[0];

    const loginMutation = useMutation({
        mutationFn: () => authService.login(username.trim().toLowerCase(), password.trim(), selectedType, selectedSociety?.id),
        onSuccess: (data) => {
            setTokens(data.accessToken, data.refreshToken);
            setUser(data.user);
            if (data.user.mustChangePassword) {
                router.replace('/(auth)/change-password');
            }
            else if (WORKER_ROLES.includes(data.user.role)) {
                router.replace('/(app)/home/worker');
            }
            else {
                router.replace('/(app)/home/provider');
            }
        },
        onError: (error) => {
            const message = !error.response
                ? 'Cannot reach server. Make sure the backend is running on port 3000.'
                : (error.response?.data?.message || error.response?.data?.error || t('login.error.invalidCredentials'));
            setSnackbarMessage(message);
            setSnackbarVisible(true);
        },
    });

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

    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.innerWrap}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
              <MaterialCommunityIcons name="arrow-left" size={20} color="#1E3A8A"/>
              <Text style={styles.backText}>{t('Back to Roles')}</Text>
            </TouchableOpacity>

            <Surface style={styles.heroBanner} elevation={2}>
              <View style={styles.logoBadge}>
                <MaterialCommunityIcons name="briefcase-account" size={30} color="#FFFFFF"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="headlineSmall" style={styles.brandTitle}>{t('Service Providers')}</Text>
                <Text style={styles.brandSubtitle}>{t('Maid, Tutor & Maintenance Sign In')}</Text>
              </View>
            </Surface>

            <Surface style={styles.personaSurface} elevation={1}>
              <View style={styles.personaTop}>
                <MaterialCommunityIcons name="account-switch" size={16} color="#475569"/>
                <Text style={styles.personaHeader}>{t('SELECT SERVICE PROVIDER TYPE')}</Text>
              </View>
              <View style={styles.personaGrid}>
                {SERVICE_PROVIDER_TYPES.map((sp) => {
                    const isSelected = selectedType === sp.id;
                    return (
                      <TouchableOpacity
                        key={sp.id}
                        onPress={() => setSelectedType(sp.id)}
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
                            {t(sp.label)}
                          </Text>
                          <Text style={styles.personaRole} numberOfLines={1}>{t(sp.role)}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                })}
              </View>
            </Surface>

            <Surface style={styles.card} elevation={2}>
              <Text variant="titleLarge" style={styles.cardHeader}>
                {t(`${selectedMeta.label} Sign In`)}
              </Text>
              <Text style={styles.cardSub}>
                {t('Enter the username and password created by the Society President.')}
              </Text>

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
    backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
    backText: { fontSize: 14, fontWeight: '700', color: '#1E3A8A' },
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
        flexBasis: '47%',
        minWidth: 145,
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
});
