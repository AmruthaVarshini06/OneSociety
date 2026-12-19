import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert } from 'react-native';
import { Card, Text, Button, TextInput, SegmentedButtons, Dialog, Portal } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createExternalAccount } from '../../../../src/services/service-hub-admin';
import { useTranslation } from 'react-i18next';
<<<<<<< Updated upstream
=======

const PROVIDER_CATEGORIES = [
    { key: 'MAID', label: 'Maid / Domestic Help', shortLabel: 'Maid', icon: 'broom', placeholder: 'e.g. lakshmi_maid', role: 'maid_external', color: '#D97706' },
    { key: 'TUTOR', label: 'Tutor / Educator', shortLabel: 'Tutor', icon: 'school-outline', placeholder: 'e.g. ravi_tutor', role: 'tutor_external', color: '#15803D' },
    { key: 'PLUMBER', label: 'Plumber', shortLabel: 'Plumber', icon: 'pipe-wrench', placeholder: 'e.g. raju_plumber', role: 'plumber', color: '#0284C7' },
    { key: 'ELECTRICIAN', label: 'Electrician', shortLabel: 'Electrician', icon: 'lightning-bolt', placeholder: 'e.g. kiran_electrician', role: 'electrician', color: '#EA580C' },
    { key: 'SECURITY', label: 'Security', shortLabel: 'Security', icon: 'shield-account', placeholder: 'e.g. vikram_security', role: 'security', color: '#4F46E5' },
    { key: 'HOUSEKEEPING', label: 'Housekeeping', shortLabel: 'Housekeeping', icon: 'spray-bottle', placeholder: 'e.g. latha_cleaning', role: 'housekeeping', color: '#059669' },
    { key: 'OTHER', label: 'Other Maintenance', shortLabel: 'Other', icon: 'wrench', placeholder: 'e.g. suresh_maint', role: 'other', color: '#475569' },
];

>>>>>>> Stashed changes
export default function CreateExternalProviderScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [name, setName] = useState('');
<<<<<<< Updated upstream
=======
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [gender, setGender] = useState('');
    const [address, setAddress] = useState('');
    const [emergencyContact, setEmergencyContact] = useState('');

    const [serviceCategory, setServiceCategory] = useState('MAID');
    const [experienceYears, setExperienceYears] = useState('2');
    const [availableDays, setAvailableDays] = useState('Mon - Sat');
    const [workingHours, setWorkingHours] = useState('08:00 - 18:00');
    const [description, setDescription] = useState('');
    const [householdServices, setHouseholdServices] = useState('Cleaning, Utensils Washing, Cooking');
    const [subjectsTaught, setSubjectsTaught] = useState('Mathematics, Science');
    const [classesHandled, setClassesHandled] = useState('Classes 1 - 10');
    const [qualifications, setQualifications] = useState('B.Sc / B.Ed');
    const [sessionDuration, setSessionDuration] = useState('60 mins');
    const [plumbingSkills, setPlumbingSkills] = useState('Pipe Leaks, Tap & Valve Repair, Bathroom Fittings, Water Tank');
    const [electricalSkills, setElectricalSkills] = useState('Short Circuit Repair, Switchboard & Wiring, MCB / Inverter, Appliances');
    const [maintenanceSkills, setMaintenanceSkills] = useState('General Repairs & Support');
    const [licenseInfo, setLicenseInfo] = useState('');

    const [aadhaarPhotoUri, setAadhaarPhotoUri] = useState(null);
    const [aadhaarBase64, setAadhaarBase64] = useState(null);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const cameraRef = useRef(null);
    const [cameraPermission, requestCameraPermission] = useCameraPermissions();

>>>>>>> Stashed changes
    const [username, setUsername] = useState('');
    const [phone, setPhone] = useState('');
    const [categorySlug, setCategorySlug] = useState('domestic-help');
    const [optionsStr, setOptionsStr] = useState('Cleaning + Washing Utensils, Cooking');
    const [accountType, setAccountType] = useState('TEMPORARY');
    const [expiryDays, setExpiryDays] = useState('30');
    const [oneTimePass, setOneTimePass] = useState(() => 'OnePass#' + Math.floor(1000 + Math.random() * 9000));
    const [credentialsDialog, setCredentialsDialog] = useState(false);
    const [issuedCreds, setIssuedCreds] = useState(null);
    const createMutation = useMutation({
        mutationFn: async () => {
<<<<<<< Updated upstream
            const accessExpiresAt = accountType === 'TEMPORARY'
                ? new Date(Date.now() + parseInt(expiryDays, 10) * 86400000)
                : undefined;
            const optionsOffered = optionsStr.split(',').map((s) => s.trim()).filter(Boolean);
=======
            setErrorMsg('');
            if (!name.trim() || !phone.trim() || !username.trim() || !oneTimePass.trim()) {
                throw new Error(t('Full name, phone number, username, and password are required.'));
            }
            if (username.trim().length < 3) {
                throw new Error(t('Username must be at least 3 characters.'));
            }
            if (oneTimePass.trim().length < 6) {
                throw new Error(t('Password must be at least 6 characters.'));
            }
            let serviceDetails;
            if (serviceCategory === 'MAID') {
                serviceDetails = { householdServices, availableDays, workingHours, description };
            }
            else if (serviceCategory === 'TUTOR') {
                serviceDetails = { subjectsTaught, classesHandled, qualifications, sessionDuration, availableDays, workingHours };
            }
            else if (serviceCategory === 'PLUMBER') {
                serviceDetails = { specializations: plumbingSkills, licenseInfo, availableDays, workingHours, description };
            }
            else if (serviceCategory === 'ELECTRICIAN') {
                serviceDetails = { specializations: electricalSkills, licenseInfo, availableDays, workingHours, description };
            }
            else {
                serviceDetails = { specializations: maintenanceSkills, licenseInfo, availableDays, workingHours, description };
            }

            const documents = aadhaarPhotoUri
                ? [{ docType: 'AADHAAR_PHOTO', title: 'Aadhaar Card Photo', fileUrl: aadhaarBase64 || aadhaarPhotoUri }]
                : [];

>>>>>>> Stashed changes
            const res = await createExternalAccount({
                name,
                username: username.toLowerCase().trim(),
                oneTimePassword: oneTimePass,
                phone,
                categorySlug,
                optionsOffered,
                accountType,
                accessExpiresAt,
            });
            return res.data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            setIssuedCreds({
                username: username.toLowerCase().trim(),
                oneTimePass,
            });
            setCredentialsDialog(true);
        },
        onError: (err) => {
            Alert.alert(t('Account Creation Failed'), err.response?.data?.message || err.message);
        },
    });
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.card} mode="elevated">
        <Card.Title title={t('Create External Provider Account')} subtitle={t('Issue temporary or permanent access credentials')}/>
        <Card.Content style={{ gap: 12 }}>
          
          <View style={styles.ruleBanner}>
            <Text variant="labelSmall" style={{ color: '#E65100', fontWeight: '700' }}>
              {t('⚠️ SYSTEM RULES:')}
            </Text>
            <Text variant="bodySmall" style={{ color: '#E65100', marginTop: 2 }}>
              {t('1. Domestic Help providers are EXTERNAL ONLY. Residents cannot register as domestic help.')}
            </Text>
            <Text variant="bodySmall" style={{ color: '#E65100', marginTop: 2 }}>
              {t('2. ONE-WAY CONVERSION: Once set or converted to PERMANENT, an account can NEVER revert to TEMPORARY.')}
            </Text>
            <Text variant="bodySmall" style={{ color: '#E65100', marginTop: 2 }}>
              {t('3. External providers see ONLY the Provider Portal and have zero access to resident society modules.')}
            </Text>
          </View>

<<<<<<< Updated upstream
          <TextInput label={t('Full Name')} value={name} onChangeText={setName} mode="outlined" placeholder={t('e.g. Lakshmi Devi')}/>
=======
    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <Text style={styles.heroEyebrow}>{t('SERVICEHUB • PROVIDER ONBOARDING')}</Text>
                    <Text style={styles.heroTitle}>{t('Add Service Provider')}</Text>
                    <Text style={styles.heroSub}>
                        {t('Register a Maid, Tutor, Plumber, Electrician, Security, Housekeeping, or Maintenance worker with dedicated login and society verification.')}
                    </Text>
                </View>
>>>>>>> Stashed changes

          <TextInput label={t('Initial Username')} value={username} onChangeText={setUsername} mode="outlined" placeholder={t('e.g. lakshmi_maid')}/>

          <TextInput label={t('Initial One-Time Password')} value={oneTimePass} onChangeText={setOneTimePass} mode="outlined"/>

          <TextInput label={t('Phone Number')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" mode="outlined" placeholder={t('10-digit mobile number')}/>

<<<<<<< Updated upstream
          <TextInput label={t('Category Slug')} value={categorySlug} onChangeText={setCategorySlug} mode="outlined" placeholder={t('e.g. domestic-help, home-repair, education-tutoring')}/>

          <TextInput label={t('Options Offered (comma separated)')} value={optionsStr} onChangeText={setOptionsStr} mode="outlined" placeholder={t('e.g. Cleaning + Utensils, Cooking')}/>
=======
                    <View style={styles.categoryRow}>
                        {PROVIDER_CATEGORIES.map((cat) => {
                            const active = serviceCategory === cat.key;
                            return (
                                <TouchableOpacity
                                    key={cat.key}
                                    style={[styles.categoryPill, active && { backgroundColor: cat.color, borderColor: cat.color }]}
                                    activeOpacity={0.85}
                                    onPress={() => setServiceCategory(cat.key)}
                                >
                                    <MaterialCommunityIcons
                                        name={cat.icon}
                                        size={18}
                                        color={active ? '#FFFFFF' : cat.color}
                                    />
                                    <Text style={[styles.categoryPillText, active && styles.categoryPillTextActive]}>
                                        {t(cat.label)}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {serviceCategory === 'MAID' ? (
                        <>
                            <TextInput
                                label={t('Household Services Offered')}
                                value={householdServices}
                                onChangeText={setHouseholdServices}
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                            <TextInput
                                label={t('Service Description')}
                                value={description}
                                onChangeText={setDescription}
                                mode="outlined"
                                multiline
                                numberOfLines={2}
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                        </>
                    ) : serviceCategory === 'TUTOR' ? (
                        <>
                            <TextInput
                                label={t('Subjects Taught')}
                                value={subjectsTaught}
                                onChangeText={setSubjectsTaught}
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                            <TextInput
                                label={t('Classes / Grades Handled')}
                                value={classesHandled}
                                onChangeText={setClassesHandled}
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                            <View style={styles.row}>
                                <TextInput
                                    label={t('Qualifications')}
                                    value={qualifications}
                                    onChangeText={setQualifications}
                                    mode="outlined"
                                    outlineStyle={styles.inputOutline}
                                    style={[styles.input, styles.halfField]}
                                />
                                <TextInput
                                    label={t('Session Duration')}
                                    value={sessionDuration}
                                    onChangeText={setSessionDuration}
                                    mode="outlined"
                                    outlineStyle={styles.inputOutline}
                                    style={[styles.input, styles.halfField]}
                                />
                            </View>
                        </>
                    ) : serviceCategory === 'PLUMBER' ? (
                        <>
                            <TextInput
                                label={t('Plumbing Specializations')}
                                value={plumbingSkills}
                                onChangeText={setPlumbingSkills}
                                mode="outlined"
                                placeholder={t('Pipe leaks, taps, drainage, water tanks')}
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                            <TextInput
                                label={t('License / Certification (Optional)')}
                                value={licenseInfo}
                                onChangeText={setLicenseInfo}
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                            <TextInput
                                label={t('Service Description')}
                                value={description}
                                onChangeText={setDescription}
                                mode="outlined"
                                multiline
                                numberOfLines={2}
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                        </>
                    ) : serviceCategory === 'ELECTRICIAN' ? (
                        <>
                            <TextInput
                                label={t('Electrical Specializations')}
                                value={electricalSkills}
                                onChangeText={setElectricalSkills}
                                mode="outlined"
                                placeholder={t('Wiring, switchboards, short circuits, MCB')}
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                            <TextInput
                                label={t('License / Certification (Optional)')}
                                value={licenseInfo}
                                onChangeText={setLicenseInfo}
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                            <TextInput
                                label={t('Service Description')}
                                value={description}
                                onChangeText={setDescription}
                                mode="outlined"
                                multiline
                                numberOfLines={2}
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                        </>
                    ) : (
                        <>
                            <TextInput
                                label={t('Skills / Services Offered')}
                                value={maintenanceSkills}
                                onChangeText={setMaintenanceSkills}
                                mode="outlined"
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                            <TextInput
                                label={t('Service Description')}
                                value={description}
                                onChangeText={setDescription}
                                mode="outlined"
                                multiline
                                numberOfLines={2}
                                outlineStyle={styles.inputOutline}
                                style={styles.input}
                            />
                        </>
                    )}
>>>>>>> Stashed changes

          <Text variant="labelMedium" style={{ fontWeight: '600', color: '#37474F' }}>
            {t('Account Type')}
          </Text>
          <SegmentedButtons value={accountType} onValueChange={(v) => setAccountType(v)} buttons={[
            { value: 'TEMPORARY', label: t('Temporary (Expiring)') },
            { value: 'PERMANENT', label: t('Permanent') },
        ]}/>

          {accountType === 'TEMPORARY' && (<TextInput label={t('Access Validity (Days from today)')} value={expiryDays} onChangeText={setExpiryDays} keyboardType="numeric" mode="outlined"/>)}

          <Button mode="contained" buttonColor="#512DA8" loading={createMutation.isPending} disabled={!name || !username || !phone || !oneTimePass} onPress={() => createMutation.mutate()} style={{ marginTop: 8 }}>
            {t('Create External Account')}
          </Button>
        </Card.Content>
      </Card>

<<<<<<< Updated upstream
      
      <Portal>
        <Dialog visible={credentialsDialog} dismissable={false}>
          <Dialog.Title>{t('Credentials Issued Successfully!')}</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <Text variant="bodyMedium">
              {t('Provide these initial login credentials to the external service provider:')}
            </Text>
            <View style={styles.credBox}>
              <Text variant="labelMedium" style={{ fontWeight: '700' }}>
                {t('Username: {{username}}', { username: issuedCreds?.username })}
              </Text>
              <Text variant="labelMedium" style={{ fontWeight: '700', color: '#C2185B' }}>
                {t('One-Time Password: {{password}}', { password: issuedCreds?.oneTimePass })}
              </Text>
=======
                    {aadhaarPhotoUri ? (
                        <View style={styles.previewWrap}>
                            <Image source={{ uri: aadhaarPhotoUri }} style={styles.previewImg} resizeMode="contain" />
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <MaterialCommunityIcons name="check-circle" size={18} color="#15803D" />
                                <Text style={{ fontWeight: '700', color: '#15803D', fontSize: 13 }}>
                                    {t('Aadhaar photo attached')}
                                </Text>
                            </View>
                        </View>
                    ) : null}
                </View>

                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <View style={[styles.stepBadge, { backgroundColor: '#FAF5FF' }]}>
                            <MaterialCommunityIcons name="shield-key-outline" size={20} color="#6D28D9" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.sectionTitle}>{t('4. Login Credentials')}</Text>
                            <Text style={styles.sectionSub}>{t('Separate login for the External Provider portal')}</Text>
                        </View>
                    </View>

                    <TextInput
                        label={t('Username *')}
                        value={username}
                        onChangeText={setUsername}
                        mode="outlined"
                        autoCapitalize="none"
                        placeholder={t((PROVIDER_CATEGORIES.find((c) => c.key === serviceCategory) || PROVIDER_CATEGORIES[0]).placeholder)}
                        outlineStyle={styles.inputOutline}
                        style={styles.input}
                    />
                    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                        <TextInput
                            label={t('Password *')}
                            value={oneTimePass}
                            onChangeText={setOneTimePass}
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            style={[styles.input, { flex: 1 }]}
                        />
                        <TouchableOpacity
                            style={styles.genBtn}
                            activeOpacity={0.85}
                            onPress={() => setOneTimePass('OnePass#' + Math.floor(1000 + Math.random() * 9000))}
                        >
                            <MaterialCommunityIcons name="refresh" size={16} color="#1E3A8A" />
                            <Text style={styles.genBtnText}>{t('Generate')}</Text>
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.helperText}>
                        {t('The provider can log in immediately using this username and password under the matching category on the Service Providers sign-in screen. Maintenance workers (Plumber, Electrician, Security, Housekeeping, Other) will also automatically receive AI-routed complaints.')}
                    </Text>

                    {!!errorMsg && (
                        <View style={styles.errorBanner}>
                            <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626" />
                            <Text style={styles.errorText}>{errorMsg}</Text>
                        </View>
                    )}

                    <TouchableOpacity
                        style={[styles.submitBtn, createMutation.isPending && { opacity: 0.7 }]}
                        activeOpacity={0.85}
                        disabled={createMutation.isPending}
                        onPress={() => createMutation.mutate()}
                    >
                        {createMutation.isPending ? (
                            <ActivityIndicator size={18} color="#FFFFFF" />
                        ) : (
                            <>
                                <MaterialCommunityIcons name="account-check-outline" size={19} color="#FFFFFF" />
                                <Text style={styles.submitBtnText}>{t('Create Provider Account')}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
>>>>>>> Stashed changes
            </View>
            <Text variant="bodySmall" style={{ color: '#616161' }}>
              {t('The provider will be required to change their password on first login.')}
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button mode="contained" onPress={() => {
            setCredentialsDialog(false);
            router.replace('/(app)/services/admin/providers');
        }}>
              {t('Done & View Providers')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>);
}
const styles = StyleSheet.create({
<<<<<<< Updated upstream
    container: { flex: 1, backgroundColor: '#f8f9fa' },
    content: { padding: 16 },
    card: { borderRadius: 12, backgroundColor: '#ffffff', elevation: 2 },
    ruleBanner: { backgroundColor: '#FFF3E0', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#FFE082' },
    credBox: { backgroundColor: '#ECEFF1', padding: 12, borderRadius: 8, gap: 4 },
=======
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 6,
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: '#BFDBFE' },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', lineHeight: 19 },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
    stepBadge: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 12.5, color: '#64748B', marginTop: 1 },
    row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    halfField: { flex: 1, minWidth: 220 },
    input: { backgroundColor: '#F8FAFC', fontSize: 14 },
    inputOutline: { borderRadius: 12, borderColor: '#CBD5E1' },
    categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    categoryPill: {
        flexGrow: 1,
        flexBasis: '46%',
        minWidth: 145,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
    },
    categoryPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    categoryPillText: { fontSize: 13.5, fontWeight: '700', color: '#475569' },
    categoryPillTextActive: { color: '#FFFFFF', fontWeight: '800' },
    camBtn: {
        flex: 1,
        minWidth: 180,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#0369A1',
        borderRadius: 12,
        paddingVertical: 12,
    },
    camBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
    galleryBtn: {
        flex: 1,
        minWidth: 180,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 12,
        paddingVertical: 12,
    },
    galleryBtnText: { color: '#1E3A8A', fontWeight: '800', fontSize: 13.5 },
    previewWrap: {
        gap: 8,
        backgroundColor: '#F8FAFC',
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    previewImg: { width: '100%', height: 180, borderRadius: 8, backgroundColor: '#E2E8F0' },
    genBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 14,
        marginTop: 4,
    },
    genBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    helperText: { fontSize: 12.5, color: '#64748B', lineHeight: 18 },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FCA5A5',
    },
    errorText: { flex: 1, color: '#B91C1C', fontSize: 13, fontWeight: '700' },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 14,
        marginTop: 4,
    },
    submitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14.5 },
    cameraFooter: {
        padding: 20,
        backgroundColor: 'rgba(15,23,42,0.85)',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    credsBox: { backgroundColor: '#F1F5F9', padding: 12, borderRadius: 10, gap: 4 },
>>>>>>> Stashed changes
});
