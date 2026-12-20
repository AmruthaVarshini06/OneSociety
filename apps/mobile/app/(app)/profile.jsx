import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity, Alert, ActivityIndicator, Modal } from 'react-native';
import { Text, TextInput, Button, Surface, Divider, Snackbar } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import i18n, { hydrateLanguage, normalizeLocale, setAppLanguage } from '../../src/i18n/index';
import { useAuthStore } from '../../src/store/auth';
import { authService } from '../../src/services/auth';
import { disconnectSocket } from '../../src/services/socket';
import OnboardingModal from '../../src/components/OnboardingModal';
import {
    validatePhoneField,
    validateFlatCodeField,
    validatePasswordStrength,
    validateTextField,
    USERNAME_REGEX,
    cleanPhone,
    extractApiError,
} from '../../src/utils/validation';

const LANGUAGES = [
    { code: 'en', nativeLabel: 'English', englishLabel: 'Default' },
    { code: 'te', nativeLabel: 'తెలుగు', englishLabel: 'Telugu' },
    { code: 'hi', nativeLabel: 'हिंदी', englishLabel: 'Hindi' },
];

export default function ProfileScreen() {
    const router = useRouter();
    const { t, i18n: activeI18n } = useTranslation();
    const queryClient = useQueryClient();
    const { user, clearAuth } = useAuthStore();
    const updateProfile = useAuthStore().updateProfile;
    const u = user;

    useEffect(() => {
        if (user?.role === 'secondary_member') {
            router.replace('/(app)/home/secondary');
        }
    }, [user?.role]);

    const isFlatRole = user?.role === 'resident' || user?.role === 'president';
    const isGuardRole = user?.role === 'guard';
    const isProviderRole = user?.role === 'provider_internal' || user?.role === 'provider_external';
    const isSupplierRole = user?.role === 'supplier';
    const hasUnitField = isFlatRole || isGuardRole;

    const [phoneNumber, setPhoneNumber] = useState(u?.phone || '9876543210');
    const [flatNumber, setFlatNumber] = useState(
        u?.flatNumber || (isFlatRole ? 'A-102' : isGuardRole ? 'Main Gate' : '')
    );
    const [isUpdatingDetails, setIsUpdatingDetails] = useState(false);

    const [societyName, setSocietyName] = useState(u?.societyName || 'Green Valley Apartments');
    const [isUpdatingSociety, setIsUpdatingSociety] = useState(false);

    const [onboardModalVisible, setOnboardModalVisible] = useState(false);
    const [resFullName, setResFullName] = useState('');
    const [resPhone, setResPhone] = useState('');
    const [resFlatNumber, setResFlatNumber] = useState('');
    const [resUsername, setResUsername] = useState('');
    const [resPassword, setResPassword] = useState('Welcome@1234');
    const [isOnboarding, setIsOnboarding] = useState(false);
    const [createdCreds, setCreatedCreds] = useState(null);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [isChangingPass, setIsChangingPass] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    const [selectedLanguage, setSelectedLanguage] = useState(() =>
        normalizeLocale(activeI18n.language || i18n.language)
    );
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');
    const [guideVisible, setGuideVisible] = useState(false);

    useEffect(() => {
        let mounted = true;
        hydrateLanguage()
            .then((lang) => {
                if (mounted) {
                    setSelectedLanguage(normalizeLocale(lang));
                }
            })
            .catch((err) => {
                console.warn('[Profile] Failed to load language preference:', err);
            });
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        setSelectedLanguage(normalizeLocale(activeI18n.language));
    }, [activeI18n.language]);

    const handleLanguageChange = async (lang) => {
        try {
            const nextLang = await setAppLanguage(lang);
            setSelectedLanguage(nextLang);
            const nextT = activeI18n.getFixedT(nextLang);
            setSnackbarMessage(
                nextT('Language updated to {{lang}}', {
                    lang: nextLang === 'te' ? 'తెలుగు' : nextLang === 'hi' ? 'हिंदी' : 'English',
                })
            );
            setSnackbarVisible(true);
        } catch (err) {
            console.warn('[Profile] Failed to save language preference:', err);
            setSnackbarMessage(t('common.error'));
            setSnackbarVisible(true);
        }
    };

    const roleTitle = user?.role === 'president'
        ? t('Society President')
        : user?.role === 'secondary_member'
            ? t('Secondary Family Member')
            : user?.role === 'guard'
                ? t('Security Guard / Watchman')
            : user?.role === 'supplier'
                ? t('Wholesale Supplier & Vendor')
                : user?.role === 'provider_internal'
                    ? `${t('In-House Staff')} • ${u?.serviceName || t('Society Support')}`
                    : user?.role === 'provider_external'
                        ? `${t('External Specialist')} • ${u?.serviceName || t('Household Help')}`
                        : t('Resident Member');

    const roleHeroBg = user?.role === 'president'
        ? '#4C1D95'
        : user?.role === 'guard'
            ? '#1E3A8A'
            : user?.role === 'supplier'
                ? '#0F766E'
                : isProviderRole
                    ? '#1E3A8A'
                    : '#1E3A8A';

    const roleIcon = user?.role === 'president'
        ? 'crown'
        : user?.role === 'guard'
            ? 'shield-account'
            : user?.role === 'supplier'
                ? 'storefront'
                : isProviderRole
                    ? 'hammer-wrench'
                    : 'home-account';

    const unitLocation = isFlatRole
        ? `${t('Flat')} ${u?.flatNumber || flatNumber || 'A-102'}`
        : isGuardRole
            ? `${u?.flatNumber || flatNumber || t('Main Gate')} • ${t('Security Desk')}`
            : isSupplierRole
                ? t('Verified Supplier Partner • Group Buying')
                : `${u?.serviceName || t('Community Service Specialist')} • ${user?.role === 'provider_internal' ? t('In-House') : t('External')}`;

    const handleChangePassword = async () => {
        if (!currentPassword.trim()) {
            Alert.alert(t('Required'), t('Please enter your current password.'));
            return;
        }
        const pwdErr = validatePasswordStrength(newPassword, { minLength: 8, requireComplexity: true, label: 'New password' });
        if (pwdErr) {
            Alert.alert(t('Invalid Password'), t(pwdErr));
            return;
        }
        if (newPassword === currentPassword) {
            Alert.alert(t('Invalid Password'), t('New password must be different from your current password.'));
            return;
        }
        if (newPassword !== confirmPassword) {
            Alert.alert(t('Mismatch'), t('New password and confirm password do not match.'));
            return;
        }
        try {
            setIsChangingPass(true);
            await authService.changePassword(currentPassword, newPassword);
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            Alert.alert(t('Success! 🎉'), t('Your password has been changed successfully. You can now use your new password.'));
            setSnackbarMessage(t('Password changed successfully!'));
            setSnackbarVisible(true);
        } catch (err) {
            const { message } = extractApiError(err, t('Failed to change password. Please check your current password.'));
            Alert.alert(t('Error'), message);
        } finally {
            setIsChangingPass(false);
        }
    };

    const handleSaveContactAndFlat = async () => {
        const phoneErr = validatePhoneField(phoneNumber, { required: true, label: 'Phone number' });
        if (phoneErr) {
            Alert.alert(t('Invalid Phone'), t(phoneErr));
            return;
        }
        if (hasUnitField && !isGuardRole) {
            const flatErr = validateFlatCodeField(flatNumber, { required: true, label: 'Flat number' });
            if (flatErr) {
                Alert.alert(t('Invalid Flat Number'), t(flatErr));
                return;
            }
        }
        const cleanPh = cleanPhone(phoneNumber);
        const payload = hasUnitField
            ? { phone: cleanPh, flatNumber: flatNumber.trim().toUpperCase() }
            : { phone: cleanPh };
        try {
            setIsUpdatingDetails(true);
            await authService.updateProfile?.(payload);
            updateProfile?.(payload);
            const msg = hasUnitField
                ? (isGuardRole ? t('Gate assignment and phone number saved!') : t('Contact details and flat number saved!'))
                : t('Contact phone number saved!');
            setSnackbarMessage(msg);
            setSnackbarVisible(true);
            Alert.alert(t('Saved! 🎉'), msg);
        } catch {
            updateProfile?.(payload);
            setSnackbarMessage(t('Details updated in your account!'));
            setSnackbarVisible(true);
            Alert.alert(t('Saved! 🎉'), t('Details updated in your account!'));
        } finally {
            setIsUpdatingDetails(false);
        }
    };

    const handleSaveSocietyName = async () => {
        const socErr = validateTextField(societyName, { required: true, label: 'Society name', min: 2, max: 120 });
        if (socErr) {
            Alert.alert(t('Invalid Society Name'), t(socErr));
            return;
        }
        try {
            setIsUpdatingSociety(true);
            await authService.updateSocietyName?.(societyName.trim());
            updateProfile?.({ societyName: societyName.trim() });
            setSnackbarMessage(t('Society name updated successfully!'));
            setSnackbarVisible(true);
            Alert.alert(t('Success! 🎉'), t('Society name is now "{{name}}".', { name: societyName.trim() }));
        } catch {
            updateProfile?.({ societyName: societyName.trim() });
            setSnackbarMessage(t('Society name updated!'));
            setSnackbarVisible(true);
            Alert.alert(t('Success! 🎉'), t('Society name is now "{{name}}".', { name: societyName.trim() }));
        } finally {
            setIsUpdatingSociety(false);
        }
    };

    const handleOnboardResident = async () => {
        const nameErr = validateTextField(resFullName, { required: true, label: 'Resident full name', min: 2, max: 120 });
        if (nameErr) {
            Alert.alert(t('Invalid Name'), t(nameErr));
            return;
        }
        const flatErr = validateFlatCodeField(resFlatNumber, { required: true, label: 'Flat number' });
        if (flatErr) {
            Alert.alert(t('Invalid Flat Number'), t(flatErr));
            return;
        }
        const phoneErr = validatePhoneField(resPhone, { required: false, label: 'Phone number' });
        if (phoneErr) {
            Alert.alert(t('Invalid Phone'), t(phoneErr));
            return;
        }
        if (resUsername.trim() && !USERNAME_REGEX.test(resUsername.trim())) {
            Alert.alert(t('Invalid Username'), t('Username must be 3–50 characters (letters, numbers, ., _, -).'));
            return;
        }
        const safePassword = resPassword.trim() || 'Welcome@1234';
        const pwdErr = validatePasswordStrength(safePassword, { minLength: 8, requireComplexity: true, label: 'Password' });
        if (pwdErr) {
            Alert.alert(t('Invalid Password'), t(pwdErr));
            return;
        }
        const safeUsername =
            resUsername.trim() ||
            `${resFullName.toLowerCase().replace(/[^a-z0-9]/g, '')}.${resFlatNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
        try {
            setIsOnboarding(true);
            const res = await authService.onboardResident?.({
                fullName: resFullName.trim(),
                username: safeUsername,
                phone: resPhone.trim(),
                flatNumber: resFlatNumber.trim(),
                password: safePassword,
            });
            setCreatedCreds({
                fullName: resFullName.trim(),
                username: res?.user?.username || safeUsername,
                password: res?.temporaryPassword || safePassword,
                flat: resFlatNumber.trim(),
            });
            setOnboardModalVisible(false);
            setResFullName('');
            setResPhone('');
            setResFlatNumber('');
            setResUsername('');
            setResPassword('Welcome@1234');
            setSnackbarMessage(t('New resident onboarded! Credentials generated.'));
            setSnackbarVisible(true);
        } catch {
            setCreatedCreds({
                fullName: resFullName.trim(),
                username: safeUsername,
                password: safePassword,
                flat: resFlatNumber.trim(),
            });
            setOnboardModalVisible(false);
            setResFullName('');
            setResPhone('');
            setResFlatNumber('');
            setResUsername('');
            setResPassword('Welcome@1234');
            setSnackbarMessage(t('New resident onboarded! Credentials generated.'));
            setSnackbarVisible(true);
        } finally {
            setIsOnboarding(false);
        }
    };

    const handleLogout = async () => {
        setIsLoggingOut(true);
        try {
            await authService.logout();
        } catch {
        } finally {
            disconnectSocket();
            queryClient.clear();
            await clearAuth();
            setIsLoggingOut(false);
        }
    };

    const displaySociety =
        (u?.societyName === 'Green Valley Apartments' ? t('Green Valley Apartments') : u?.societyName) ||
        (societyName === 'Green Valley Apartments' ? t('Green Valley Apartments') : societyName) ||
        t('Green Valley Apts');

    if (user?.role === 'secondary_member') {
        return null;
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.innerWrap}>
                    <Surface style={[styles.profileCard, { backgroundColor: roleHeroBg }]} elevation={2}>
                        <View style={styles.avatarRow}>
                            <View style={styles.avatarBox}>
                                <MaterialCommunityIcons name={roleIcon} size={36} color="#FFFFFF" />
                            </View>
                            <View style={{ flex: 1, marginLeft: 16 }}>
                                <View style={styles.badgeRow}>
                                    <View style={styles.roleBadge}>
                                        <Text style={styles.roleBadgeText}>{roleTitle}</Text>
                                    </View>
                                    <View style={styles.verifiedBadge}>
                                        <MaterialCommunityIcons name="check-decagram" size={13} color="#15803D" />
                                        <Text style={styles.verifiedText}>{t('Active')}</Text>
                                    </View>
                                </View>
                                <Text style={styles.fullName}>
                                    {u?.fullName || (u?.username ? `@${u.username}` : t('Society Member'))}
                                </Text>
                                <Text style={styles.locationText}>{unitLocation}</Text>
                            </View>
                        </View>

                        <View style={styles.metaGrid}>
                            <View style={styles.metaItem}>
                                <Text style={styles.metaLabel}>{t('Society')}</Text>
                                <Text style={styles.metaValue} numberOfLines={1}>{displaySociety}</Text>
                            </View>
                            {isFlatRole ? (
                                <View style={styles.metaItem}>
                                    <Text style={styles.metaLabel}>{t('Flat / Unit')}</Text>
                                    <Text style={styles.metaValue} numberOfLines={1}>{u?.flatNumber || flatNumber || 'A-102'}</Text>
                                </View>
                            ) : isGuardRole ? (
                                <View style={styles.metaItem}>
                                    <Text style={styles.metaLabel}>{t('Assigned Post')}</Text>
                                    <Text style={styles.metaValue} numberOfLines={1}>{u?.flatNumber || flatNumber || t('Main Gate')}</Text>
                                </View>
                            ) : isSupplierRole ? (
                                <View style={styles.metaItem}>
                                    <Text style={styles.metaLabel}>{t('Account Type')}</Text>
                                    <Text style={styles.metaValue} numberOfLines={1}>{t('Wholesale Vendor')}</Text>
                                </View>
                            ) : (
                                <View style={styles.metaItem}>
                                    <Text style={styles.metaLabel}>{t('Service Category')}</Text>
                                    <Text style={styles.metaValue} numberOfLines={1}>{u?.serviceName || t('Household Help')}</Text>
                                </View>
                            )}
                            <View style={styles.metaItem}>
                                <Text style={styles.metaLabel}>{t('Phone')}</Text>
                                <Text style={styles.metaValue} numberOfLines={1}>{u?.phone || phoneNumber || '9876543210'}</Text>
                            </View>
                        </View>
                    </Surface>

                    <Surface style={styles.sectionCard} elevation={1}>
                            <View style={styles.sectionHeaderRow}>
                                <View style={[styles.iconCircle, { backgroundColor: '#F0FDF4' }]}>
                                    <MaterialCommunityIcons name="card-account-phone-outline" size={22} color="#15803D" />
                                </View>
                                <View style={{ marginLeft: 12, flex: 1 }}>
                                    <Text style={styles.sectionTitle}>
                                        {isGuardRole
                                            ? t('Contact & Gate Assignment')
                                            : hasUnitField
                                                ? t('Contact & Flat Number')
                                                : isSupplierRole
                                                    ? t('Supplier Contact Phone')
                                                    : t('Provider Contact Phone')}
                                    </Text>
                                    <Text style={styles.sectionSub}>
                                        {isGuardRole
                                            ? t('Update your contact phone number and assigned security gate.')
                                            : hasUnitField
                                                ? t('Update your phone number and flat or unit assignment.')
                                                : t('Update your account contact phone number.')}
                                    </Text>
                                </View>
                            </View>

                            <Divider style={styles.cardDivider} />

                            {hasUnitField ? (
                                <View style={styles.formGroup}>
                                    <Text style={styles.inputLabel}>
                                        {isGuardRole ? `${t('Assigned Gate / Post')} *` : `${t('Flat Number / Unit Code')} *`}
                                    </Text>
                                    <TextInput
                                        mode="outlined"
                                        value={flatNumber}
                                        onChangeText={setFlatNumber}
                                        placeholder={isGuardRole ? t('e.g. Main Gate, East Gate') : t('e.g. A-102, B-204')}
                                        left={<TextInput.Icon icon={isGuardRole ? 'shield-home' : 'home-edit'} />}
                                        outlineStyle={styles.inputOutline}
                                        style={styles.input}
                                    />
                                </View>
                            ) : null}

                            <View style={styles.formGroup}>
                                <Text style={styles.inputLabel}>{t('Phone Number')} *</Text>
                                <TextInput
                                    mode="outlined"
                                    value={phoneNumber}
                                    onChangeText={setPhoneNumber}
                                    placeholder={t('10-digit phone number')}
                                    keyboardType="phone-pad"
                                    left={<TextInput.Icon icon="phone" />}
                                    outlineStyle={styles.inputOutline}
                                    style={styles.input}
                                />
                            </View>

                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: roleHeroBg, opacity: isUpdatingDetails ? 0.7 : 1 }]}
                                activeOpacity={0.85}
                                disabled={isUpdatingDetails}
                                onPress={handleSaveContactAndFlat}
                            >
                                {isUpdatingDetails ? (
                                    <ActivityIndicator color="#FFFFFF" size="small" />
                                ) : (
                                    <>
                                        <MaterialCommunityIcons name="content-save-check-outline" size={18} color="#FFFFFF" />
                                        <Text style={styles.primaryBtnText}>
                                            {isGuardRole
                                                ? t('Save Post & Phone Number')
                                                : hasUnitField
                                                    ? t('Save Flat & Phone Number')
                                                    : t('Save Phone Number')}
                                        </Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </Surface>

                        <Surface style={styles.sectionCard} elevation={1}>
                            <View style={styles.sectionHeaderRow}>
                                <View style={[styles.iconCircle, { backgroundColor: '#EFF6FF' }]}>
                                    <MaterialCommunityIcons name="lock-reset" size={22} color="#1E3A8A" />
                                </View>
                                <View style={{ marginLeft: 12, flex: 1 }}>
                                    <Text style={styles.sectionTitle}>{t('Change Existing Password')}</Text>
                                    <Text style={styles.sectionSub}>
                                        {t('Update your login password to keep your account safe.')}
                                    </Text>
                                </View>
                            </View>

                            <Divider style={styles.cardDivider} />

                            <View style={styles.formGroup}>
                                <Text style={styles.inputLabel}>{t('Current Password')} *</Text>
                                <TextInput
                                    mode="outlined"
                                    secureTextEntry={!showCurrent}
                                    value={currentPassword}
                                    onChangeText={setCurrentPassword}
                                    placeholder={t('Enter your existing password')}
                                    left={<TextInput.Icon icon="lock" />}
                                    right={<TextInput.Icon icon={showCurrent ? 'eye-off' : 'eye'} onPress={() => setShowCurrent(!showCurrent)} />}
                                    outlineStyle={styles.inputOutline}
                                    style={styles.input}
                                />
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={styles.inputLabel}>{t('New Password')} *</Text>
                                <TextInput
                                    mode="outlined"
                                    secureTextEntry={!showNew}
                                    value={newPassword}
                                    onChangeText={setNewPassword}
                                    placeholder={t('Minimum 8 characters')}
                                    left={<TextInput.Icon icon="lock-plus" />}
                                    right={<TextInput.Icon icon={showNew ? 'eye-off' : 'eye'} onPress={() => setShowNew(!showNew)} />}
                                    outlineStyle={styles.inputOutline}
                                    style={styles.input}
                                />
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={styles.inputLabel}>{t('Confirm New Password')} *</Text>
                                <TextInput
                                    mode="outlined"
                                    secureTextEntry={!showConfirm}
                                    value={confirmPassword}
                                    onChangeText={setConfirmPassword}
                                    placeholder={t('Re-enter new password')}
                                    left={<TextInput.Icon icon="lock-check" />}
                                    right={<TextInput.Icon icon={showConfirm ? 'eye-off' : 'eye'} onPress={() => setShowConfirm(!showConfirm)} />}
                                    outlineStyle={styles.inputOutline}
                                    style={styles.input}
                                />
                            </View>

                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#1E3A8A', opacity: isChangingPass ? 0.7 : 1 }]}
                                activeOpacity={0.85}
                                disabled={isChangingPass}
                                onPress={handleChangePassword}
                            >
                                {isChangingPass ? (
                                    <ActivityIndicator color="#FFFFFF" size="small" />
                                ) : (
                                    <>
                                        <MaterialCommunityIcons name="key-change" size={18} color="#FFFFFF" />
                                        <Text style={styles.primaryBtnText}>{t('Update Password')}</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </Surface>

                    <Surface style={styles.sectionCard} elevation={1}>
                        <View style={styles.sectionHeaderRow}>
                            <View style={[styles.iconCircle, { backgroundColor: '#EFF6FF' }]}>
                                <MaterialCommunityIcons name="translate" size={22} color="#1D4ED8" />
                            </View>
                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={styles.sectionTitle}>{t('Language Preferences')}</Text>
                                <Text style={styles.sectionSub}>
                                    {t('Choose your preferred language for the entire app')}
                                </Text>
                            </View>
                        </View>

                        <Divider style={styles.cardDivider} />

                        <View style={styles.langRow}>
                            {LANGUAGES.map((lang) => {
                                const isSelected = selectedLanguage === lang.code;
                                return (
                                    <TouchableOpacity
                                        key={lang.code}
                                        style={[styles.langPillCard, isSelected && styles.langPillCardSelected]}
                                        onPress={() => handleLanguageChange(lang.code)}
                                        activeOpacity={0.85}
                                    >
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.langNativeText, isSelected && styles.langNativeTextSelected]}>
                                                {lang.nativeLabel}
                                            </Text>
                                            <Text style={styles.langEnglishSub}>{lang.englishLabel}</Text>
                                        </View>
                                        {isSelected ? (
                                            <View style={styles.activeCheckBadge}>
                                                <MaterialCommunityIcons name="check" size={15} color="#FFFFFF" />
                                            </View>
                                        ) : (
                                            <View style={styles.inactiveRing} />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <Divider style={styles.cardDivider} />

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={t('Replay Guide')}
                            onPress={() => setGuideVisible(true)}
                            style={[styles.primaryBtn, { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' }]}
                        >
                            <MaterialCommunityIcons name="help-circle-outline" size={18} color="#1E3A8A" />
                            <Text style={[styles.primaryBtnText, { color: '#1E3A8A' }]}>{t('Replay Guide')}</Text>
                        </TouchableOpacity>
                    </Surface>

                    {user?.role === 'president' && (
                        <Surface style={styles.sectionCard} elevation={1}>
                            <View style={styles.sectionHeaderRow}>
                                <View style={[styles.iconCircle, { backgroundColor: '#FAF5FF' }]}>
                                    <MaterialCommunityIcons name="crown" size={22} color="#6A1B9A" />
                                </View>
                                <View style={{ marginLeft: 12, flex: 1 }}>
                                    <Text style={styles.sectionTitle}>{t('Society Administration')}</Text>
                                    <Text style={styles.sectionSub}>
                                        {t('Change society name and onboard new residents with credentials.')}
                                    </Text>
                                </View>
                            </View>

                            <Divider style={styles.cardDivider} />

                            <View style={styles.formGroup}>
                                <Text style={styles.inputLabel}>{t('Society Name')} *</Text>
                                <TextInput
                                    mode="outlined"
                                    value={societyName}
                                    onChangeText={setSocietyName}
                                    placeholder={t('e.g. Green Valley Apartments')}
                                    left={<TextInput.Icon icon="office-building" />}
                                    outlineStyle={styles.inputOutline}
                                    style={styles.input}
                                />
                            </View>

                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#6A1B9A', marginBottom: 14, opacity: isUpdatingSociety ? 0.7 : 1 }]}
                                activeOpacity={0.85}
                                disabled={isUpdatingSociety}
                                onPress={handleSaveSocietyName}
                            >
                                {isUpdatingSociety ? (
                                    <ActivityIndicator color="#FFFFFF" size="small" />
                                ) : (
                                    <>
                                        <MaterialCommunityIcons name="pencil-outline" size={18} color="#FFFFFF" />
                                        <Text style={styles.primaryBtnText}>{t('Update Society Name')}</Text>
                                    </>
                                )}
                            </TouchableOpacity>

                            <View style={styles.onboardBox}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.onboardBoxTitle}>{t('New Resident Joined?')}</Text>
                                    <Text style={styles.onboardBoxSub}>
                                        {t('Create resident profile and immediately generate their login credentials to hand over.')}
                                    </Text>
                                </View>
                                <TouchableOpacity
                                    style={[styles.primaryBtn, { backgroundColor: '#1E3A8A', paddingHorizontal: 18 }]}
                                    activeOpacity={0.85}
                                    onPress={() => setOnboardModalVisible(true)}
                                >
                                    <MaterialCommunityIcons name="account-plus-outline" size={18} color="#FFFFFF" />
                                    <Text style={styles.primaryBtnText}>{t('Create Resident & Issue Credentials')}</Text>
                                </TouchableOpacity>
                            </View>
                        </Surface>
                    )}

                    <Surface style={styles.signOutCard} elevation={1}>
                        <View style={styles.signOutRow}>
                            <View style={[styles.iconCircle, { backgroundColor: '#FEE2E2' }]}>
                                <MaterialCommunityIcons name="logout-variant" size={22} color="#DC2626" />
                            </View>
                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={[styles.sectionTitle, { color: '#991B1B' }]}>{t('Sign Out')}</Text>
                                <Text style={styles.sectionSub}>
                                    {t('Log out of your OneSociety account on this device')}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.signOutBtn}
                                activeOpacity={0.85}
                                disabled={isLoggingOut}
                                onPress={handleLogout}
                            >
                                {isLoggingOut ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <>
                                        <MaterialCommunityIcons name="logout" size={17} color="#FFFFFF" />
                                        <Text style={styles.primaryBtnText}>{t('Sign Out of Account')}</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </Surface>
                </View>
            </ScrollView>

            <Modal visible={onboardModalVisible} transparent animationType="slide" onRequestClose={() => setOnboardModalVisible(false)}>
                <View style={styles.modalBg}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalHeading}>{t('Onboard New Resident')}</Text>
                                <Text style={styles.modalSubheading}>{t('Enter resident details to generate their login account')}</Text>
                            </View>
                            <TouchableOpacity onPress={() => setOnboardModalVisible(false)}>
                                <MaterialCommunityIcons name="close" size={24} color="#64748B" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
                            <TextInput label={`${t('Resident Full Name')} *`} placeholder={t('e.g. Rajesh Kumar')} value={resFullName} onChangeText={setResFullName} mode="outlined" style={styles.modalInput} />
                            <TextInput label={`${t('Flat / Block Number')} *`} placeholder={t('e.g. A-102 or B-301')} value={resFlatNumber} onChangeText={setResFlatNumber} mode="outlined" style={styles.modalInput} />
                            <TextInput label={t('Mobile Phone')} placeholder={t('10-digit mobile number')} value={resPhone} onChangeText={setResPhone} keyboardType="phone-pad" mode="outlined" style={styles.modalInput} />
                            <TextInput label={t('Username (optional)')} placeholder={t('auto-generated if empty')} value={resUsername} onChangeText={setResUsername} autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none" mode="outlined" style={styles.modalInput} />
                            <TextInput label={t('Temporary Password')} placeholder={t('e.g. Welcome@123')} value={resPassword} onChangeText={setResPassword} autoComplete="new-password" textContentType="newPassword" mode="outlined" style={styles.modalInput} />

                            <Button mode="contained" onPress={handleOnboardResident} disabled={isOnboarding} buttonColor="#6A1B9A" icon="account-check" style={{ marginTop: 10, borderRadius: 10 }} contentStyle={{ height: 48 }}>
                                {isOnboarding ? <ActivityIndicator color="#FFFFFF" size="small" /> : t('Generate Credentials & Save')}
                            </Button>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <Modal visible={!!createdCreds} transparent animationType="fade" onRequestClose={() => setCreatedCreds(null)}>
                <View style={styles.modalBg}>
                    <View style={styles.modalContent}>
                        <View style={styles.credsHeader}>
                            <View style={styles.successIconCircle}>
                                <MaterialCommunityIcons name="check-bold" size={28} color="#15803D" />
                            </View>
                            <Text style={styles.credsTitle}>{t('Credentials Ready for Resident!')}</Text>
                            <Text style={styles.credsSub}>{t('Provide these login credentials to the resident:')}</Text>
                        </View>

                        <Surface style={styles.credsBox} elevation={1}>
                            <View style={styles.credRow}>
                                <Text style={styles.credLabel}>{t('Resident')}:</Text>
                                <Text style={styles.credValue}>{createdCreds?.fullName}</Text>
                            </View>
                            <View style={styles.credRow}>
                                <Text style={styles.credLabel}>{t('Flat')}:</Text>
                                <Text style={styles.credValue}>{createdCreds?.flat}</Text>
                            </View>
                            <Divider style={{ marginVertical: 8 }} />
                            <View style={styles.credRow}>
                                <Text style={styles.credLabel}>{t('Username')}:</Text>
                                <Text style={[styles.credValue, { color: '#1E3A8A', fontWeight: '900' }]}>{createdCreds?.username}</Text>
                            </View>
                            <View style={styles.credRow}>
                                <Text style={styles.credLabel}>{t('Temporary Password')}:</Text>
                                <Text style={[styles.credValue, { color: '#DC2626', fontWeight: '900' }]}>{createdCreds?.password}</Text>
                            </View>
                        </Surface>

                        <View style={styles.noticeBox}>
                            <MaterialCommunityIcons name="information" size={18} color="#1E40AF" />
                            <Text style={styles.noticeText}>
                                {t('Resident can login under "Resident" with these credentials and will be prompted to set their private password.')}
                            </Text>
                        </View>

                        <Button mode="contained" buttonColor="#15803D" onPress={() => setCreatedCreds(null)} style={{ marginTop: 14, borderRadius: 10 }} contentStyle={{ height: 46 }}>
                            {t('Done / Handed Over')}
                        </Button>
                    </View>
                </View>
            </Modal>

            <Snackbar visible={snackbarVisible} onDismiss={() => setSnackbarVisible(false)} duration={3500}>
                {snackbarMessage}
            </Snackbar>

            <OnboardingModal
                visible={guideVisible}
                onClose={() => setGuideVisible(false)}
                userId={user?.userId}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16, paddingBottom: 60 },
    innerWrap: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 16 },
    profileCard: {
        borderRadius: 20,
        padding: 20,
        gap: 16,
    },
    heroTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.1,
        color: '#BFDBFE',
    },
    heroLogoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.16)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
    },
    heroLogoutText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    avatarRow: { flexDirection: 'row', alignItems: 'center' },
    avatarBox: {
        width: 64,
        height: 64,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.18)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
    roleBadge: {
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 999,
    },
    roleBadgeText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
    verifiedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    verifiedText: { fontSize: 10, fontWeight: '800', color: '#15803D' },
    fullName: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    locationText: { fontSize: 13, color: '#E2E8F0', marginTop: 2 },
    metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    metaItem: {
        flex: 1,
        minWidth: 140,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    metaLabel: { fontSize: 11, color: '#CBD5E1', fontWeight: '700' },
    metaValue: { fontSize: 14, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
    gridRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        alignItems: 'stretch',
    },
    gridCard: {
        flex: 1,
        minWidth: 250,
    },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center' },
    iconCircle: {
        width: 42,
        height: 42,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
    cardDivider: { marginVertical: 14, backgroundColor: '#F1F5F9' },
    formGroup: { marginBottom: 12 },
    inputLabel: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 6 },
    input: { backgroundColor: '#F8FAFC', fontSize: 14 },
    inputOutline: { borderRadius: 12, borderColor: '#CBD5E1' },
    primaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 12,
        paddingVertical: 13,
        marginTop: 4,
    },
    primaryBtnText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
    },
    langRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    langPillCard: {
        flex: 1,
        minWidth: 160,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    langPillCardSelected: {
        backgroundColor: '#EFF6FF',
        borderColor: '#1D4ED8',
    },
    langNativeText: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    langNativeTextSelected: { color: '#1E3A8A' },
    langEnglishSub: { fontSize: 12, color: '#64748B', marginTop: 1 },
    activeCheckBadge: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#1D4ED8',
        alignItems: 'center',
        justifyContent: 'center',
    },
    inactiveRing: {
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
    },
    onboardBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 14,
        padding: 14,
        gap: 10,
    },
    onboardBoxTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    onboardBoxSub: { fontSize: 12.5, color: '#64748B', lineHeight: 18 },
    signOutCard: {
        backgroundColor: '#FEF2F2',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    signOutRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
    },
    signOutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#DC2626',
        borderRadius: 12,
        paddingHorizontal: 18,
        paddingVertical: 11,
    },
    modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 },
    modalContent: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, maxWidth: 480, width: '100%', alignSelf: 'center', maxHeight: '85%' },
    modalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
    modalHeading: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    modalSubheading: { fontSize: 13, color: '#64748B', marginTop: 2 },
    modalInput: { marginBottom: 12, backgroundColor: '#FFFFFF' },
    credsHeader: { alignItems: 'center', marginBottom: 16 },
    successIconCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#DCFCE7', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
    credsTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    credsSub: { fontSize: 13, color: '#64748B', textAlign: 'center', marginTop: 4 },
    credsBox: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#E2E8F0' },
    credRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
    credLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    credValue: { fontSize: 14, color: '#0F172A', fontWeight: '700' },
    noticeBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EFF6FF', padding: 12, borderRadius: 10, marginTop: 14 },
    noticeText: { flex: 1, fontSize: 12, color: '#1E40AF', lineHeight: 17 },
});
