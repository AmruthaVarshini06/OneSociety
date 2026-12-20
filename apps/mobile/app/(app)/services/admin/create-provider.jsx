import React, { useState, useRef } from 'react';
import { StyleSheet, ScrollView, View, Alert, Image, Modal, TouchableOpacity, Platform, Share } from 'react-native';
import { Text, Button, TextInput, ActivityIndicator } from 'react-native-paper';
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

const PROVIDER_CATEGORIES = [
    { key: 'MAID', label: 'Maid / Domestic Help', shortLabel: 'Maid', icon: 'broom', namePlaceholder: 'e.g. Lakshmi Devi', placeholder: 'e.g. lakshmi_maid', role: 'maid_external', color: '#D97706' },
    { key: 'TUTOR', label: 'Tutor / Educator', shortLabel: 'Tutor', icon: 'school-outline', namePlaceholder: 'e.g. Ravi Shankar', placeholder: 'e.g. ravi_tutor', role: 'tutor_external', color: '#15803D' },
    { key: 'PLUMBER', label: 'Plumber', shortLabel: 'Plumber', icon: 'pipe-wrench', namePlaceholder: 'e.g. Raju Kumar', placeholder: 'e.g. raju_plumber', role: 'plumber', color: '#0284C7' },
    { key: 'ELECTRICIAN', label: 'Electrician', shortLabel: 'Electrician', icon: 'lightning-bolt', namePlaceholder: 'e.g. Kiran Babu', placeholder: 'e.g. kiran_electrician', role: 'electrician', color: '#EA580C' },
    { key: 'SECURITY', label: 'Security', shortLabel: 'Security', icon: 'shield-account', namePlaceholder: 'e.g. Vikram Singh', placeholder: 'e.g. vikram_security', role: 'security', color: '#4F46E5' },
    { key: 'HOUSEKEEPING', label: 'Housekeeping', shortLabel: 'Housekeeping', icon: 'spray-bottle', namePlaceholder: 'e.g. Latha Devi', placeholder: 'e.g. latha_housekeeping', role: 'housekeeping', color: '#059669' },
    { key: 'OTHER', label: 'Other Maintenance', shortLabel: 'Other', icon: 'wrench', namePlaceholder: 'e.g. Mahesh Sharma', placeholder: 'e.g. mahesh_carpenter', role: 'other', color: '#475569' },
];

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

    const [username, setUsername] = useState('');
    const [oneTimePass, setOneTimePass] = useState(() => 'OnePass#' + Math.floor(1000 + Math.random() * 9000));
    const [errorMsg, setErrorMsg] = useState('');
    const [credentialsDialog, setCredentialsDialog] = useState(false);
    const [issuedCreds, setIssuedCreds] = useState(null);
    const [copiedCreds, setCopiedCreds] = useState(false);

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
            const matchedCat = PROVIDER_CATEGORIES.find((c) => c.key === serviceCategory) || PROVIDER_CATEGORIES[0];
            setCopiedCreds(false);
            setIssuedCreds({
                name: name.trim(),
                username: data?.user?.username || username.toLowerCase().trim(),
                oneTimePass: data?.initialPassword || oneTimePass,
                category: serviceCategory,
                categoryLabel: matchedCat.shortLabel || serviceCategory,
                categoryColor: matchedCat.color || '#1E3A8A',
                categoryIcon: matchedCat.icon || 'account-check-outline',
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
                    <Text style={styles.heroTitle}>{t('Add Service Provider')}</Text>
                    <Text style={styles.heroSub}>
                        {t('Register a Maid, Tutor, Plumber, Electrician, Security, Housekeeping, or Maintenance worker with dedicated login and society verification.')}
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
                        placeholder={t((PROVIDER_CATEGORIES.find((c) => c.key === serviceCategory) || PROVIDER_CATEGORIES[0]).namePlaceholder)}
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
                        autoCorrect={false}
                        autoComplete="off"
                        textContentType="none"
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
                            autoComplete="new-password"
                            textContentType="newPassword"
                            placeholder={t('e.g. OnePass#1234')}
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

            <Modal
                visible={credentialsDialog}
                transparent
                animationType="fade"
                onRequestClose={() => setCredentialsDialog(false)}
            >
                <View style={styles.credsBackdrop}>
                    <View style={styles.credsModalCard}>
                        <View style={styles.credsModalHero}>
                            <View style={styles.credsSuccessCircle}>
                                <MaterialCommunityIcons name="shield-check" size={26} color="#15803D" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.credsHeroEyebrow}>{t('ONESOCIETY • STAFF ONBOARDED')}</Text>
                                <Text style={styles.credsHeroTitle}>{t('Provider Account Ready')}</Text>
                            </View>
                        </View>

                        <View style={styles.credsMetaRow}>
                            <Text style={styles.credsProviderName} numberOfLines={1}>
                                {issuedCreds?.name || issuedCreds?.username}
                            </Text>
                            <View style={[styles.credsCatPill, { backgroundColor: `${issuedCreds?.categoryColor || '#1E3A8A'}18` }]}>
                                <MaterialCommunityIcons
                                    name={issuedCreds?.categoryIcon || 'account-check-outline'}
                                    size={14}
                                    color={issuedCreds?.categoryColor || '#1E3A8A'}
                                />
                                <Text style={[styles.credsCatText, { color: issuedCreds?.categoryColor || '#1E3A8A' }]}>
                                    {t(issuedCreds?.categoryLabel || issuedCreds?.category || 'Provider')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.credsCardBox}>
                            <View style={styles.credsFieldRow}>
                                <Text style={styles.credsFieldLabel}>{t('Login Portal')}</Text>
                                <Text style={styles.credsPortalVal}>
                                    {t('Service Providers')} → {t(issuedCreds?.categoryLabel || issuedCreds?.category || 'Provider')}
                                </Text>
                            </View>
                            <View style={styles.credsDivider} />
                            <View style={styles.credsFieldRow}>
                                <Text style={styles.credsFieldLabel}>{t('Username')}</Text>
                                <View style={styles.credsValuePill}>
                                    <Text style={styles.credsValueText} selectable>{issuedCreds?.username}</Text>
                                </View>
                            </View>
                            <View style={styles.credsFieldRow}>
                                <Text style={styles.credsFieldLabel}>{t('Temporary Password')}</Text>
                                <View style={styles.credsValuePill}>
                                    <Text style={styles.credsValueText} selectable>{issuedCreds?.oneTimePass}</Text>
                                </View>
                            </View>
                        </View>

                        <TouchableOpacity
                            style={[styles.credsCopyBtn, copiedCreds && styles.credsCopyBtnDone]}
                            activeOpacity={0.85}
                            onPress={async () => {
                                const catText = issuedCreds?.categoryLabel ? t(issuedCreds.categoryLabel) : t(issuedCreds?.category);
                                const text = `${t('OneSociety Provider Login')} (${catText})\n${t('Portal: Service Providers ->')} ${catText}\n${t('Username')}: ${issuedCreds?.username}\n${t('Password')}: ${issuedCreds?.oneTimePass}`;
                                if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                                    try {
                                        await navigator.clipboard.writeText(text);
                                        setCopiedCreds(true);
                                        setTimeout(() => setCopiedCreds(false), 2500);
                                        return;
                                    } catch {
                                    }
                                }
                                if (Platform.OS !== 'web') {
                                    try {
                                        await Share.share({ message: text });
                                        return;
                                    } catch {
                                    }
                                }
                                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                                    window.prompt(t('Copy credentials:'), text);
                                }
                            }}
                        >
                            <MaterialCommunityIcons
                                name={copiedCreds ? 'check-circle-outline' : 'content-copy'}
                                size={16}
                                color={copiedCreds ? '#15803D' : '#1E3A8A'}
                            />
                            <Text style={[styles.credsCopyText, copiedCreds && { color: '#15803D' }]}>
                                {copiedCreds ? t('Credentials Copied!') : t('Copy Login Credentials')}
                            </Text>
                        </TouchableOpacity>

                        <View style={styles.credsHintBox}>
                            <MaterialCommunityIcons name="information-outline" size={16} color="#475569" />
                            <Text style={styles.credsHintText}>
                                {t('Share these details securely with the provider. They can sign in immediately and set a personal password on first login.')}
                            </Text>
                        </View>

                        <View style={styles.credsActionsRow}>
                            <TouchableOpacity
                                style={styles.credsSecondaryBtn}
                                activeOpacity={0.85}
                                onPress={() => {
                                    setCredentialsDialog(false);
                                    setName('');
                                    setPhone('');
                                    setEmail('');
                                    setUsername('');
                                    setOneTimePass('OnePass#' + Math.floor(1000 + Math.random() * 9000));
                                }}
                            >
                                <Text style={styles.credsSecondaryText}>{t('Add Another')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.credsPrimaryBtn}
                                activeOpacity={0.85}
                                onPress={() => {
                                    setCredentialsDialog(false);
                                    router.replace('/(app)/services/admin/providers');
                                }}
                            >
                                <Text style={styles.credsPrimaryText}>{t('View Providers')}</Text>
                                <MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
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
    credsBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.58)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 18,
    },
    credsModalCard: {
        width: '100%',
        maxWidth: 460,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
        shadowColor: '#0F172A',
        shadowOpacity: 0.2,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
    },
    credsModalHero: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#1E3A8A',
        borderRadius: 14,
        padding: 14,
    },
    credsSuccessCircle: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#DCFCE7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    credsHeroEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: '#BFDBFE' },
    credsHeroTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF', marginTop: 1 },
    credsMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    credsProviderName: { fontSize: 16, fontWeight: '800', color: '#0F172A', flex: 1 },
    credsCatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    credsCatText: { fontSize: 12, fontWeight: '800' },
    credsCardBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 14,
        padding: 14,
        gap: 10,
    },
    credsFieldRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    credsFieldLabel: { fontSize: 12.5, fontWeight: '700', color: '#64748B' },
    credsPortalVal: { fontSize: 12.5, fontWeight: '800', color: '#1E3A8A', textAlign: 'right', flexShrink: 1 },
    credsDivider: { height: 1, backgroundColor: '#E2E8F0' },
    credsValuePill: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    credsValueText: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
    credsCopyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 12,
        paddingVertical: 11,
    },
    credsCopyBtnDone: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    credsCopyText: { fontSize: 13.5, fontWeight: '800', color: '#1E3A8A' },
    credsHintBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: '#F1F5F9',
        borderRadius: 10,
        padding: 10,
    },
    credsHintText: { flex: 1, fontSize: 12, color: '#475569', lineHeight: 17 },
    credsActionsRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
    credsSecondaryBtn: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    credsSecondaryText: { fontSize: 13.5, fontWeight: '800', color: '#475569' },
    credsPrimaryBtn: {
        flex: 1.3,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#1E3A8A',
    },
    credsPrimaryText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
});
