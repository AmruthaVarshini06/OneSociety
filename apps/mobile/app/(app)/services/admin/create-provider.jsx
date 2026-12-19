import React, { useState, useRef } from 'react';
import { StyleSheet, ScrollView, View, Alert, Image, Modal, TouchableOpacity } from 'react-native';
import { Text, Button, TextInput, Dialog, Portal, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createExternalAccount } from '../../../../src/services/service-hub-admin';
import { useTranslation } from 'react-i18next';
import {
    USERNAME_REGEX,
    validateTextField,
    validatePhoneField,
    validateEmailField,
    validateIntegerRangeField,
    cleanPhone,
    extractApiError,
} from '../../../../src/utils/validation';

export default function CreateExternalProviderScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();

    const [name, setName] = useState('');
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

    const [aadhaarPhotoUri, setAadhaarPhotoUri] = useState(null);
    const [aadhaarBase64, setAadhaarBase64] = useState(null);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const cameraRef = useRef(null);
    const [cameraPermission, requestCameraPermission] = useCameraPermissions();

    const [username, setUsername] = useState('');
    const [oneTimePass, setOneTimePass] = useState(() => 'OnePass#' + Math.floor(1000 + Math.random() * 9000));
    const [errorMsg, setErrorMsg] = useState('');
    const [credentialsDialog, setCredentialsDialog] = useState(false);
    const [issuedCreds, setIssuedCreds] = useState(null);

    const handleOpenCamera = async () => {
        try {
            setErrorMsg('');
            if (!cameraPermission?.granted) {
                const perm = await requestCameraPermission();
                if (!perm.granted) {
                    const msg = t('Camera permission is required to capture Aadhaar card.');
                    setErrorMsg(msg);
                    Alert.alert(t('Permission Needed'), msg);
                    return;
                }
            }
            setCameraOpen(true);
        } catch (err) {
            const msg = err.message || t('Could not open camera');
            setErrorMsg(msg);
            Alert.alert(t('Camera Error'), msg);
        }
    };

    const handleSnapPhoto = async () => {
        if (!cameraRef.current || capturing) return;
        try {
            setCapturing(true);
            const photo = await cameraRef.current.takePictureAsync({
                base64: true,
                quality: 0.75,
            });
            if (photo?.uri) {
                setAadhaarPhotoUri(photo.uri);
                setAadhaarBase64(photo.base64 ? `data:image/jpeg;base64,${photo.base64}` : photo.uri);
                setCameraOpen(false);
            }
        } catch (err) {
            Alert.alert(t('Capture Failed'), err.message || t('Could not take photo'));
        } finally {
            setCapturing(false);
        }
    };

    const handlePickFromGallery = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                quality: 0.75,
                base64: true,
            });
            if (result.canceled || !result.assets?.[0]) return;
            const asset = result.assets[0];
            setAadhaarPhotoUri(asset.uri);
            setAadhaarBase64(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri);
        } catch (err) {
            Alert.alert(t('Upload Error'), err.message || t('Could not select photo'));
        }
    };

    const createMutation = useMutation({
        mutationFn: async () => {
            setErrorMsg('');
            const nameErr = validateTextField(name, { required: true, label: 'Full name', min: 2, max: 120 });
            if (nameErr) throw new Error(t(nameErr));
            const phoneErr = validatePhoneField(phone, { required: true, label: 'Phone number' });
            if (phoneErr) throw new Error(t(phoneErr));
            const emailErr = validateEmailField(email, { required: false, label: 'Email' });
            if (emailErr) throw new Error(t(emailErr));
            const expErr = validateIntegerRangeField(experienceYears || '0', { required: false, label: 'Experience years', min: 0, max: 60 });
            if (expErr) throw new Error(t(expErr));
            const cleanUser = username.trim().toLowerCase();
            if (!cleanUser || !USERNAME_REGEX.test(cleanUser)) {
                throw new Error(t('Username must be 3–50 characters (letters, numbers, ., _, -).'));
            }
            if (oneTimePass.trim().length < 6) {
                throw new Error(t('Password must be at least 6 characters.'));
            }
            const serviceDetails = serviceCategory === 'MAID'
                ? { householdServices, availableDays, workingHours, description }
                : { subjectsTaught, classesHandled, qualifications, sessionDuration, availableDays, workingHours };

            const documents = aadhaarPhotoUri
                ? [{ docType: 'AADHAAR_PHOTO', title: 'Aadhaar Card Photo', fileUrl: aadhaarBase64 || aadhaarPhotoUri }]
                : [];

            const res = await createExternalAccount({
                name: name.trim(),
                phone: cleanPhone(phone),
                email: email.trim() || undefined,
                gender: gender.trim() || undefined,
                address: address.trim() || undefined,
                emergencyContact: emergencyContact.trim() || undefined,
                serviceCategory,
                experienceYears: parseInt(experienceYears || '0', 10) || 0,
                availability: availableDays.trim(),
                workingHours: workingHours.trim(),
                description: description.trim(),
                serviceDetails,
                verificationStatus: 'VERIFIED',
                documents,
                username: cleanUser,
                oneTimePassword: oneTimePass.trim(),
            });
            return res.data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            setIssuedCreds({
                username: data?.user?.username || username.toLowerCase().trim(),
                oneTimePass: data?.initialPassword || oneTimePass,
                category: serviceCategory,
            });
            setCredentialsDialog(true);
        },
        onError: (err) => {
            const { message: msg } = extractApiError(err, t('Failed to create provider account'));
            setErrorMsg(msg);
            Alert.alert(t('Creation Failed'), msg);
        },
    });

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <Text style={styles.heroEyebrow}>{t('SERVICEHUB • PROVIDER ONBOARDING')}</Text>
                    <Text style={styles.heroTitle}>{t('Add External Service Provider')}</Text>
                    <Text style={styles.heroSub}>
                        {t('Register a Maid or Tutor with separate provider login and society verification.')}
                    </Text>
                </View>

                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <View style={[styles.stepBadge, { backgroundColor: '#EFF6FF' }]}>
                            <MaterialCommunityIcons name="account-outline" size={20} color="#1E3A8A" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.sectionTitle}>{t('1. Personal Details')}</Text>
                            <Text style={styles.sectionSub}>{t('Basic identity and contact information')}</Text>
                        </View>
                    </View>

                    <TextInput
                        label={t('Full Name *')}
                        value={name}
                        onChangeText={setName}
                        mode="outlined"
                        placeholder={t('e.g. Lakshmi Devi')}
                        outlineStyle={styles.inputOutline}
                        style={styles.input}
                    />
                    <View style={styles.row}>
                        <TextInput
                            label={t('Phone Number *')}
                            value={phone}
                            onChangeText={setPhone}
                            keyboardType="phone-pad"
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            style={[styles.input, styles.halfField]}
                        />
                        <TextInput
                            label={t('Email (Optional)')}
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            style={[styles.input, styles.halfField]}
                        />
                    </View>
                    <View style={styles.row}>
                        <TextInput
                            label={t('Gender (Optional)')}
                            value={gender}
                            onChangeText={setGender}
                            mode="outlined"
                            placeholder={t('Female / Male / Other')}
                            outlineStyle={styles.inputOutline}
                            style={[styles.input, styles.halfField]}
                        />
                        <TextInput
                            label={t('Emergency Contact')}
                            value={emergencyContact}
                            onChangeText={setEmergencyContact}
                            keyboardType="phone-pad"
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            style={[styles.input, styles.halfField]}
                        />
                    </View>
                    <TextInput
                        label={t('Address')}
                        value={address}
                        onChangeText={setAddress}
                        mode="outlined"
                        multiline
                        numberOfLines={2}
                        outlineStyle={styles.inputOutline}
                        style={styles.input}
                    />
                </View>

                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <View style={[styles.stepBadge, { backgroundColor: '#DCFCE7' }]}>
                            <MaterialCommunityIcons name="briefcase-outline" size={20} color="#15803D" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.sectionTitle}>{t('2. Service Details')}</Text>
                            <Text style={styles.sectionSub}>{t('Choose service type, skills, and availability')}</Text>
                        </View>
                    </View>

                    <View style={styles.categoryRow}>
                        {[
                            { key: 'MAID', label: t('Maid / Domestic Help'), icon: 'broom' },
                            { key: 'TUTOR', label: t('Tutor / Educator'), icon: 'school-outline' },
                        ].map((cat) => {
                            const active = serviceCategory === cat.key;
                            return (
                                <TouchableOpacity
                                    key={cat.key}
                                    style={[styles.categoryPill, active && styles.categoryPillActive]}
                                    activeOpacity={0.85}
                                    onPress={() => setServiceCategory(cat.key)}
                                >
                                    <MaterialCommunityIcons
                                        name={cat.icon}
                                        size={18}
                                        color={active ? '#FFFFFF' : '#475569'}
                                    />
                                    <Text style={[styles.categoryPillText, active && styles.categoryPillTextActive]}>
                                        {cat.label}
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
                    ) : (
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
                    )}

                    <View style={styles.row}>
                        <TextInput
                            label={t('Experience (Years)')}
                            value={experienceYears}
                            onChangeText={setExperienceYears}
                            keyboardType="numeric"
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            style={[styles.input, styles.halfField]}
                        />
                        <TextInput
                            label={t('Available Days')}
                            value={availableDays}
                            onChangeText={setAvailableDays}
                            mode="outlined"
                            outlineStyle={styles.inputOutline}
                            style={[styles.input, styles.halfField]}
                        />
                    </View>
                    <TextInput
                        label={t('Available Working Hours')}
                        value={workingHours}
                        onChangeText={setWorkingHours}
                        mode="outlined"
                        outlineStyle={styles.inputOutline}
                        style={styles.input}
                    />
                </View>

                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <View style={[styles.stepBadge, { backgroundColor: '#E0F2FE' }]}>
                            <MaterialCommunityIcons name="card-account-details-outline" size={20} color="#0369A1" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.sectionTitle}>{t('3. Aadhaar Verification Photo')}</Text>
                            <Text style={styles.sectionSub}>{t('Capture or upload ID proof for society gate verification')}</Text>
                        </View>
                    </View>

                    <View style={styles.row}>
                        <TouchableOpacity style={styles.camBtn} activeOpacity={0.85} onPress={handleOpenCamera}>
                            <MaterialCommunityIcons name="camera-outline" size={18} color="#FFFFFF" />
                            <Text style={styles.camBtnText}>{t('Take Aadhaar Photo')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.galleryBtn} activeOpacity={0.85} onPress={handlePickFromGallery}>
                            <MaterialCommunityIcons name="image-outline" size={18} color="#1E3A8A" />
                            <Text style={styles.galleryBtnText}>{t('Upload Photo')}</Text>
                        </TouchableOpacity>
                    </View>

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
                        placeholder={t('e.g. lakshmi_maid')}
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
                        {t('The Maid or Tutor can log in immediately using this username and password on the external provider login.')}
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
                                <Text style={styles.submitBtnText}>{t('Create External Provider Account')}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </View>

            <Modal visible={cameraOpen} animationType="slide" onRequestClose={() => setCameraOpen(false)}>
                <View style={{ flex: 1, backgroundColor: '#000000' }}>
                    <CameraView ref={cameraRef} style={{ flex: 1 }} facing="back" />
                    <View style={styles.cameraFooter}>
                        <Button mode="outlined" textColor="#FFFFFF" style={{ borderColor: '#FFFFFF' }} onPress={() => setCameraOpen(false)}>
                            {t('Cancel')}
                        </Button>
                        <Button mode="contained" buttonColor="#0369A1" icon="camera" loading={capturing} disabled={capturing} onPress={handleSnapPhoto}>
                            {t('Capture')}
                        </Button>
                    </View>
                </View>
            </Modal>

            <Portal>
                <Dialog visible={credentialsDialog} onDismiss={() => setCredentialsDialog(false)}>
                    <Dialog.Title>{t('Provider Account Created')}</Dialog.Title>
                    <Dialog.Content style={{ gap: 10 }}>
                        <Text variant="bodyMedium">
                            {`${t('Share these credentials securely with the')} ${issuedCreds?.category || t('Provider')}:`}
                        </Text>
                        <View style={styles.credsBox}>
                            <Text variant="labelMedium">
                                {t('Username')}: <Text style={{ fontWeight: '800' }}>{issuedCreds?.username}</Text>
                            </Text>
                            <Text variant="labelMedium">
                                {t('Password')}: <Text style={{ fontWeight: '800' }}>{issuedCreds?.oneTimePass}</Text>
                            </Text>
                        </View>
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={() => { setCredentialsDialog(false); router.replace('/(app)/services/admin/providers'); }}>
                            {t('Done')}
                        </Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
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
        flex: 1,
        minWidth: 180,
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
});
