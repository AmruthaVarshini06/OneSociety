import React, { useEffect, useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Pressable } from 'react-native';
import { TextInput, Text, Snackbar, ActivityIndicator, Surface } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { authService } from '../../src/services/auth';
import { useAuthStore } from '../../src/store/auth';
import { translateServerMessage } from '../../src/i18n';
import TranslatedText from '../../src/components/TranslatedText';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FLAT_NUMBER_REGEX = /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/;
const USERNAME_REGEX = /^[A-Za-z0-9._-]{3,50}$/;
const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

export function validateResidentRegistrationForm(fields) {
    const errors = {};
    const fullName = String(fields.fullName || '').trim();
    const flatNumber = String(fields.flatNumber || '').trim().replace(/\s+/g, '');
    const email = String(fields.email || '').trim().toLowerCase();
    const phone = String(fields.phone || '').trim().replace(/[\s()-]/g, '');
    const password = String(fields.password || '');

    if (fullName.length < 2) {
        errors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!flatNumber) {
        errors.flatNumber = 'Flat number is required (e.g. A-102).';
    }
    else if (!FLAT_NUMBER_REGEX.test(flatNumber)) {
        errors.flatNumber = 'Use letters, numbers, and hyphens only (e.g. A-102).';
    }
    if (!email || !EMAIL_REGEX.test(email)) {
        errors.email = 'Please enter a valid email address.';
    }
    if (!phone || !PHONE_REGEX.test(phone)) {
        errors.phone = 'Please enter a valid phone number (10 to 15 digits).';
    }
    if (
        password.length < 8
        || !/[A-Z]/.test(password)
        || !/[a-z]/.test(password)
        || !/[0-9]/.test(password)
        || !/[^A-Za-z0-9]/.test(password)
    ) {
        errors.password = 'Use 8+ chars with uppercase, lowercase, number, and special character.';
    }
    return {
        valid: Object.keys(errors).length === 0,
        errors,
        normalized: {
            fullName,
            flatNumber: flatNumber.toUpperCase(),
            email,
            phone,
            password,
        },
    };
}

export function validatePresidentRegistrationForm(fields) {
    const errors = {};
    const fullName = String(fields.fullName || '').trim();
    const username = String(fields.username || '').trim().toLowerCase();
    const email = String(fields.email || '').trim().toLowerCase();
    const phone = String(fields.phone || '').trim().replace(/[\s()-]/g, '');
    const password = String(fields.password || '');

    if (fullName.length < 2) {
        errors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!username || !USERNAME_REGEX.test(username)) {
        errors.username = 'Username must be 3–50 chars (letters, numbers, ., _, -).';
    }
    if (!email || !EMAIL_REGEX.test(email)) {
        errors.email = 'Please enter a valid email address.';
    }
    if (!phone || !PHONE_REGEX.test(phone)) {
        errors.phone = 'Please enter a valid phone number (10 to 15 digits).';
    }
    if (
        password.length < 8
        || !/[A-Z]/.test(password)
        || !/[a-z]/.test(password)
        || !/[0-9]/.test(password)
        || !/[^A-Za-z0-9]/.test(password)
    ) {
        errors.password = 'Use 8+ chars with uppercase, lowercase, number, and special character.';
    }
    return {
        valid: Object.keys(errors).length === 0,
        errors,
        normalized: {
            fullName,
            username,
            email,
            phone,
            password,
        },
    };
}

export default function ResidentRegisterScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const selectedSociety = useAuthStore((s) => s.selectedSociety);

    const [accountRole, setAccountRole] = useState('RESIDENT');
    const [fullName, setFullName] = useState('');
    const [flatNumber, setFlatNumber] = useState('');
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});
    const [formError, setFormError] = useState('');
    const [submittedRequest, setSubmittedRequest] = useState(null);
    const [createdPresident, setCreatedPresident] = useState(null);
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');

    const societyStatusQuery = useQuery({
        queryKey: ['login-demo-accounts', selectedSociety?.id],
        queryFn: () => authService.getDemoAccounts(selectedSociety.id),
        enabled: !!selectedSociety?.id,
    });
    const societyHasPresident = societyStatusQuery.data?.hasPresident === true;

    useEffect(() => {
        if (!selectedSociety?.id) {
            router.replace('/(auth)/society-selection');
        }
    }, [router, selectedSociety?.id]);

    const registerMutation = useMutation({
        mutationFn: (payload) => (
            accountRole === 'PRESIDENT'
                ? authService.registerPresident(payload)
                : authService.registerResident(payload)
        ),
        onSuccess: (data) => {
            setFormError('');
            queryClient.invalidateQueries({ queryKey: ['login-demo-accounts', selectedSociety?.id] });
            if (accountRole === 'PRESIDENT') {
                setCreatedPresident(data?.user || {
                    fullName: fullName.trim(),
                    username: username.trim().toLowerCase(),
                    email: email.trim().toLowerCase(),
                    phone: phone.trim(),
                });
            }
            else {
                setSubmittedRequest(data?.request || {
                    fullName: fullName.trim(),
                    flatNumber: flatNumber.trim().toUpperCase(),
                    email: email.trim().toLowerCase(),
                    phone: phone.trim(),
                    approvalStatus: 'PENDING',
                });
            }
        },
        onError: (error) => {
            const apiErrors = error.response?.data?.errors;
            if (Array.isArray(apiErrors) && apiErrors.length > 0) {
                const nextErrors = {};
                for (const item of apiErrors) {
                    if (item.path && !nextErrors[item.path]) {
                        nextErrors[item.path] = item.message;
                    }
                }
                setFieldErrors(nextErrors);
            }
            const rawMessage = error.response?.data?.message || error.response?.data?.error;
            const message = !error.response
                ? t('login.error.network')
                : rawMessage
                    ? translateServerMessage(rawMessage)
                    : t('Could not submit registration. Please check your details.');
            setFormError(message);
            setSnackbarMessage(message);
            setSnackbarVisible(true);
        },
    });

    const handleSubmit = () => {
        setFormError('');
        if (accountRole === 'PRESIDENT') {
            if (societyHasPresident) {
                setFormError(t('A president account already exists for this society. Only one president is allowed per society.'));
                return;
            }
            const validation = validatePresidentRegistrationForm({
                fullName,
                username,
                email,
                phone,
                password,
            });
            setFieldErrors(validation.errors);
            if (!validation.valid || !selectedSociety?.id) {
                return;
            }
            registerMutation.mutate({
                ...validation.normalized,
                societyId: selectedSociety.id,
            });
            return;
        }
        const validation = validateResidentRegistrationForm({
            fullName,
            flatNumber,
            email,
            phone,
            password,
        });
        setFieldErrors(validation.errors);
        if (!validation.valid || !selectedSociety?.id) {
            return;
        }
        registerMutation.mutate({
            ...validation.normalized,
            societyId: selectedSociety.id,
        });
    };

    const switchAccountRole = (role) => {
        if (accountRole === role)
            return;
        setAccountRole(role);
        setFieldErrors({});
        setFormError('');
    };

    const clearFieldError = (key) => {
        if (fieldErrors[key]) {
            setFieldErrors((prev) => ({ ...prev, [key]: '' }));
        }
        if (formError) {
            setFormError('');
        }
    };

    if (createdPresident) {
        return (
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView contentContainerStyle={styles.container}>
              <View style={styles.innerWrap}>
                <Surface style={styles.card} elevation={2}>
                  <View style={[styles.successIconWrap, { backgroundColor: '#DCFCE7' }]}>
                    <MaterialCommunityIcons name="crown" size={38} color="#15803D"/>
                  </View>
                  <Text variant="headlineSmall" style={styles.successTitle}>
                    {t('President Account Created')}
                  </Text>
                  <Text style={styles.successSub}>
                    {t('Your Society President account for {{society}} is active. Sign in under Staff / Family using your username and password.', {
                        society: selectedSociety?.name || t('this society'),
                    })}
                  </Text>

                  <View style={styles.summaryBox}>
                    <Text style={styles.summaryLine}>{t('Name')}: {createdPresident.fullName}</Text>
                    <Text style={styles.summaryLine}>{t('Username')}: {createdPresident.username}</Text>
                    <Text style={styles.summaryLine}>{t('Email')}: {createdPresident.email}</Text>
                    <Text style={styles.summaryLine}>{t('Phone')}: {createdPresident.phone}</Text>
                    <Text style={[styles.summaryStatus, { color: '#15803D' }]}>{t('Status: ACTIVE PRESIDENT')}</Text>
                  </View>

                  <Pressable
                    onPress={() => router.replace({
                        pathname: '/(auth)/login',
                        params: { mode: 'staff', username: createdPresident.username },
                    })}
                    style={({ pressed }) => [styles.submitBtn, pressed && styles.pressedScale]}
                  >
                    <MaterialCommunityIcons name="login-variant" size={20} color="#FFFFFF"/>
                    <Text style={styles.submitBtnText}>{t('Sign In as President')}</Text>
                  </Pressable>
                </Surface>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        );
    }

    if (submittedRequest) {
        return (
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView contentContainerStyle={styles.container}>
              <View style={styles.innerWrap}>
                <Surface style={styles.card} elevation={2}>
                  <View style={styles.successIconWrap}>
                    <MaterialCommunityIcons name="clock-check-outline" size={38} color="#B45309"/>
                  </View>
                  <Text variant="headlineSmall" style={styles.successTitle}>
                    {t('Registration Pending Approval')}
                  </Text>
                  <Text style={styles.successSub}>
                    {t('Your resident account for Flat {{flat}} has been created and sent to the Society President for approval. You can sign in using your flat number once approved.', {
                        flat: submittedRequest.flatNumber,
                    })}
                  </Text>

                  <View style={styles.summaryBox}>
                    <Text style={styles.summaryLine}>{t('Name')}: {submittedRequest.fullName}</Text>
                    <Text style={styles.summaryLine}>{t('Flat Number')}: {submittedRequest.flatNumber}</Text>
                    <Text style={styles.summaryLine}>{t('Email')}: {submittedRequest.email}</Text>
                    <Text style={styles.summaryLine}>{t('Phone')}: {submittedRequest.phone}</Text>
                    <Text style={styles.summaryStatus}>{t('Status: PENDING APPROVAL')}</Text>
                  </View>

                  <Pressable
                    onPress={() => router.replace('/(auth)/login')}
                    style={({ pressed }) => [styles.submitBtn, pressed && styles.pressedScale]}
                  >
                    <MaterialCommunityIcons name="login-variant" size={20} color="#FFFFFF"/>
                    <Text style={styles.submitBtnText}>{t('Back to Sign In')}</Text>
                  </Pressable>
                </Surface>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        );
    }

    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.innerWrap}>
            <Pressable onPress={() => router.back()} style={styles.backBtn}>
              <MaterialCommunityIcons name="arrow-left" size={20} color="#1E3A8A"/>
              <Text style={styles.backBtnText}>{t('Back to Sign In')}</Text>
            </Pressable>

            <Surface style={styles.heroBanner} elevation={2}>
              <View style={styles.logoBadge}>
                <MaterialCommunityIcons name={accountRole === 'PRESIDENT' ? 'crown' : 'home-plus-outline'} size={28} color="#FFFFFF"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="headlineSmall" style={styles.brandTitle}>
                  {accountRole === 'PRESIDENT' ? t('Create President Account') : t('Create Resident Account')}
                </Text>
                <TranslatedText style={styles.brandSubtitle}>
                  {selectedSociety?.name || t('OneSociety Account Registration')}
                </TranslatedText>
              </View>
            </Surface>

            <Surface style={styles.card} elevation={2}>
              <View style={styles.roleToggleRow}>
                <Pressable
                  onPress={() => switchAccountRole('RESIDENT')}
                  style={[styles.roleToggleBtn, accountRole === 'RESIDENT' && styles.roleToggleBtnActive]}
                  testID="register-role-resident"
                >
                  <MaterialCommunityIcons name="home-account" size={16} color={accountRole === 'RESIDENT' ? '#FFFFFF' : '#334155'}/>
                  <Text style={[styles.roleToggleText, accountRole === 'RESIDENT' && styles.roleToggleTextActive]}>
                    {t('Resident')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchAccountRole('PRESIDENT')}
                  style={[styles.roleToggleBtn, accountRole === 'PRESIDENT' && styles.roleToggleBtnActive]}
                  testID="register-role-president"
                >
                  <MaterialCommunityIcons name="crown" size={16} color={accountRole === 'PRESIDENT' ? '#FFFFFF' : '#334155'}/>
                  <Text style={[styles.roleToggleText, accountRole === 'PRESIDENT' && styles.roleToggleTextActive]}>
                    {t('President')}
                  </Text>
                </Pressable>
              </View>

              {accountRole === 'PRESIDENT' ? (
                societyHasPresident ? (
                  <View style={styles.formAlertBox} accessibilityRole="alert">
                    <MaterialCommunityIcons name="shield-alert-outline" size={20} color="#B91C1C"/>
                    <Text style={styles.formAlertText}>
                      {t('A president account already exists for this society. Only one president is allowed per society.')}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.cardNotice}>
                    {t('Only one President account can be created per society. You will sign in using your username and password.')}
                  </Text>
                )
              ) : (
                <Text style={styles.cardNotice}>
                  {t('New resident accounts require Society President approval before login.')}
                </Text>
              )}

              {!!formError && (
                <View style={styles.formAlertBox} accessibilityRole="alert">
                  <MaterialCommunityIcons name="alert-circle" size={20} color="#B91C1C"/>
                  <Text style={styles.formAlertText}>{formError}</Text>
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('Full Name *')}</Text>
                <TextInput
                  mode="outlined"
                  value={fullName}
                  onChangeText={(text) => {
                      setFullName(text);
                      clearFieldError('fullName');
                  }}
                  placeholder={t('e.g. Ananya Sharma')}
                  autoComplete="name"
                  textContentType="name"
                  outlineColor={fieldErrors.fullName ? '#DC2626' : '#CBD5E1'}
                  activeOutlineColor="#1D4ED8"
                  style={styles.input}
                  testID="register-fullname-input"
                />
                {!!fieldErrors.fullName && <Text style={styles.errorText}>{t(fieldErrors.fullName)}</Text>}
              </View>

              {accountRole === 'PRESIDENT' ? (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{t('Username *')}</Text>
                  <TextInput
                    mode="outlined"
                    value={username}
                    onChangeText={(text) => {
                        setUsername(text);
                        clearFieldError('username');
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="off"
                    textContentType="none"
                    placeholder={t('e.g. president.sunrise')}
                    outlineColor={fieldErrors.username ? '#DC2626' : '#CBD5E1'}
                    activeOutlineColor="#1D4ED8"
                    style={styles.input}
                    testID="register-username-input"
                  />
                  {!!fieldErrors.username && <Text style={styles.errorText}>{t(fieldErrors.username)}</Text>}
                </View>
              ) : (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{t('Flat Number *')}</Text>
                  <TextInput
                    mode="outlined"
                    value={flatNumber}
                    onChangeText={(text) => {
                        setFlatNumber(text);
                        clearFieldError('flatNumber');
                    }}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    autoComplete="off"
                    textContentType="none"
                    placeholder={t('e.g. A-104')}
                    outlineColor={fieldErrors.flatNumber ? '#DC2626' : '#CBD5E1'}
                    activeOutlineColor="#1D4ED8"
                    style={styles.input}
                    testID="register-flat-input"
                  />
                  {!!fieldErrors.flatNumber && <Text style={styles.errorText}>{t(fieldErrors.flatNumber)}</Text>}
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('Email ID *')}</Text>
                <TextInput
                  mode="outlined"
                  value={email}
                  onChangeText={(text) => {
                      setEmail(text);
                      clearFieldError('email');
                  }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  placeholder={t('e.g. ananya@example.com')}
                  outlineColor={fieldErrors.email ? '#DC2626' : '#CBD5E1'}
                  activeOutlineColor="#1D4ED8"
                  style={styles.input}
                  testID="register-email-input"
                />
                {!!fieldErrors.email && <Text style={styles.errorText}>{t(fieldErrors.email)}</Text>}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('Phone Number *')}</Text>
                <TextInput
                  mode="outlined"
                  value={phone}
                  onChangeText={(text) => {
                      setPhone(text);
                      clearFieldError('phone');
                  }}
                  keyboardType="phone-pad"
                  inputMode="tel"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  placeholder={t('e.g. 9876543210')}
                  outlineColor={fieldErrors.phone ? '#DC2626' : '#CBD5E1'}
                  activeOutlineColor="#1D4ED8"
                  style={styles.input}
                  testID="register-phone-input"
                />
                {!!fieldErrors.phone && <Text style={styles.errorText}>{t(fieldErrors.phone)}</Text>}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('Password *')}</Text>
                <TextInput
                  mode="outlined"
                  value={password}
                  onChangeText={(text) => {
                      setPassword(text);
                      clearFieldError('password');
                  }}
                  secureTextEntry={!passwordVisible}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  placeholder={t('Min 8 chars, upper, lower, digit & symbol')}
                  outlineColor={fieldErrors.password ? '#DC2626' : '#CBD5E1'}
                  activeOutlineColor="#1D4ED8"
                  right={
                    <TextInput.Icon
                      icon={passwordVisible ? 'eye-off-outline' : 'eye-outline'}
                      onPress={() => setPasswordVisible(!passwordVisible)}
                    />
                  }
                  style={styles.input}
                  testID="register-password-input"
                />
                <Text style={styles.helperText}>
                  {t('Must be 8+ characters with uppercase, lowercase, number, and special character.')}
                </Text>
                {!!fieldErrors.password && <Text style={styles.errorText}>{t(fieldErrors.password)}</Text>}
              </View>

              <Pressable
                disabled={registerMutation.isPending || (accountRole === 'PRESIDENT' && societyHasPresident)}
                onPress={handleSubmit}
                style={({ pressed }) => [
                    styles.submitBtn,
                    (registerMutation.isPending || (accountRole === 'PRESIDENT' && societyHasPresident)) && styles.submitBtnDisabled,
                    pressed && !registerMutation.isPending && !(accountRole === 'PRESIDENT' && societyHasPresident) && styles.pressedScale,
                ]}
                testID="register-submit-button"
              >
                {registerMutation.isPending ? (
                  <ActivityIndicator animating color="#FFFFFF" size="small"/>
                ) : (
                  <>
                    <MaterialCommunityIcons name={accountRole === 'PRESIDENT' ? 'crown' : 'account-check-outline'} size={20} color="#FFFFFF"/>
                    <Text style={styles.submitBtnText}>
                      {accountRole === 'PRESIDENT' ? t('Create President Account') : t('Submit for President Approval')}
                    </Text>
                  </>
                )}
              </Pressable>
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
    container: { flexGrow: 1, justifyContent: 'center', padding: 18, paddingVertical: 24 },
    innerWrap: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: 14 },
    backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
    backBtnText: { fontSize: 14, fontWeight: '700', color: '#1E3A8A' },
    heroBanner: {
        backgroundColor: '#0F172A',
        borderRadius: 18,
        paddingHorizontal: 18,
        paddingVertical: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    logoBadge: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#1D4ED8',
        justifyContent: 'center',
        alignItems: 'center',
    },
    brandTitle: { fontWeight: '900', color: '#FFFFFF' },
    brandSubtitle: { color: '#CBD5E1', fontSize: 13, fontWeight: '600', marginTop: 2 },
    card: {
        borderRadius: 18,
        padding: 20,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        gap: 12,
    },
    cardNotice: {
        backgroundColor: '#EFF6FF',
        color: '#1E40AF',
        fontSize: 13,
        fontWeight: '600',
        padding: 10,
        borderRadius: 10,
    },
    formAlertBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1.5,
        borderColor: '#FCA5A5',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    formAlertText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#991B1B' },
    fieldGroup: { gap: 4 },
    fieldLabel: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
    input: { backgroundColor: '#FFFFFF' },
    helperText: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
    errorText: { fontSize: 12, fontWeight: '700', color: '#B91C1C', marginTop: 2 },
    submitBtn: {
        marginTop: 6,
        minHeight: 50,
        borderRadius: 12,
        backgroundColor: '#1D4ED8',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 16,
    },
    submitBtnDisabled: { backgroundColor: '#64748B', opacity: 0.85 },
    submitBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
    pressedScale: { opacity: 0.9 },
    successIconWrap: {
        width: 68,
        height: 68,
        borderRadius: 34,
        backgroundColor: '#FEF3C7',
        justifyContent: 'center',
        alignItems: 'center',
        alignSelf: 'center',
    },
    successTitle: { fontWeight: '900', color: '#0F172A', textAlign: 'center' },
    successSub: { fontSize: 13.5, color: '#475569', textAlign: 'center', lineHeight: 20 },
    summaryBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 14,
        gap: 6,
    },
    summaryLine: { fontSize: 13, color: '#1E293B', fontWeight: '600' },
    summaryStatus: { fontSize: 12.5, color: '#B45309', fontWeight: '800', marginTop: 4 },
    roleToggleRow: {
        flexDirection: 'row',
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 4,
        gap: 4,
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    roleToggleBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 9,
        borderRadius: 9,
    },
    roleToggleBtnActive: {
        backgroundColor: '#1D4ED8',
    },
    roleToggleText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#334155',
    },
    roleToggleTextActive: {
        color: '#FFFFFF',
    },
});
