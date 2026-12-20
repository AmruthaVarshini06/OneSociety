import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
    Alert,
    Image,
    Modal,
    Platform,
    Linking,
} from 'react-native';
import { Snackbar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import apiClient from '../../../src/api/client';
import { logManualVisitor, createVisitorRequest } from '../../../src/services/society-help';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime, formatLocaleNumber } from '../../../src/i18n/index';
import {
    validateTextField,
    validatePhoneField,
    validateFlatCodeField,
    validateIntegerRangeField,
    cleanPhone,
    extractApiError,
} from '../../../src/utils/validation';

export default function GuardManualLogScreen() {
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const [visitorType, setVisitorType] = useState('VISITOR');
    const [visitorName, setVisitorName] = useState('');
    const [phone, setPhone] = useState('');
    const [vehicleNumber, setVehicleNumber] = useState('');
    const [flatCode, setFlatCode] = useState('');
    const [purpose, setPurpose] = useState('');
    const [deliveryCompany, setDeliveryCompany] = useState('Amazon');
    const [peopleCount, setPeopleCount] = useState(1);
    const [acceptedParcelAtGate, setAcceptedParcelAtGate] = useState(false);
    const [notes, setNotes] = useState('');
    const [visitorPhoto, setVisitorPhoto] = useState(null);
    const [cameraPermissionError, setCameraPermissionError] = useState('');
    const [webCameraOpen, setWebCameraOpen] = useState(false);
    const [webCameraReady, setWebCameraReady] = useState(false);
    const [entryTimestamp, setEntryTimestamp] = useState(() => new Date());
    const [saving, setSaving] = useState(false);
    const [submittedRequest, setSubmittedRequest] = useState(null);
    const [formError, setFormError] = useState('');
    const [toastMessage, setToastMessage] = useState('');

    const scrollRef = useRef(null);
    const videoRef = useRef(null);
    const streamRef = useRef(null);

    useEffect(() => {
        const timer = setInterval(() => {
            setEntryTimestamp(new Date());
        }, 15000);
        return () => clearInterval(timer);
    }, []);

    const stopWebCamera = () => {
        if (streamRef.current) {
            try {
                streamRef.current.getTracks().forEach((tr) => tr.stop());
            }
            catch {
            }
            streamRef.current = null;
        }
        setWebCameraReady(false);
    };

    useEffect(() => {
        return () => stopWebCamera();
    }, []);

    const openWebWebcam = async () => {
        setCameraPermissionError('');
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            setCameraPermissionError(t('Live camera is unavailable in this browser. Use file/camera upload fallback below.'));
            openWebFileCaptureFallback();
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment' },
                audio: false,
            });
            streamRef.current = stream;
            setWebCameraOpen(true);
            setTimeout(() => {
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    videoRef.current.play?.().catch(() => {});
                    setWebCameraReady(true);
                }
            }, 150);
        }
        catch (err) {
            const deniedMsg = t('Camera permission was denied or unavailable. Please allow camera access in your browser settings to capture the visitor photo.');
            setCameraPermissionError(deniedMsg);
            Alert.alert(t('Camera Permission Denied'), deniedMsg);
        }
    };

    const captureWebSnapshot = () => {
        const video = videoRef.current;
        if (!video || typeof document === 'undefined')
            return;
        const rawW = video.videoWidth || 640;
        const rawH = video.videoHeight || 480;
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
        const width = Math.max(1, Math.round(rawW * scale));
        const height = Math.max(1, Math.round(rawH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.drawImage(video, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
            setVisitorPhoto(dataUrl);
            setCameraPermissionError('');
            setFormError('');
        }
        stopWebCamera();
        setWebCameraOpen(false);
    };

    const openWebFileCaptureFallback = () => {
        if (typeof document === 'undefined')
            return;
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.capture = 'environment';
        input.onchange = (e) => {
            const file = e.target?.files?.[0];
            if (!file)
                return;
            const reader = new FileReader();
            reader.onload = () => {
                const raw = String(reader.result || '');
                if (typeof window !== 'undefined' && window.Image) {
                    const img = new window.Image();
                    img.onload = () => {
                        const maxDim = 960;
                        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                        const canvas = document.createElement('canvas');
                        canvas.width = Math.max(1, Math.round(img.width * scale));
                        canvas.height = Math.max(1, Math.round(img.height * scale));
                        const ctx = canvas.getContext('2d');
                        if (ctx) {
                            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            setVisitorPhoto(canvas.toDataURL('image/jpeg', 0.8));
                        }
                        else {
                            setVisitorPhoto(raw);
                        }
                    };
                    img.onerror = () => setVisitorPhoto(raw);
                    img.src = raw;
                }
                else {
                    setVisitorPhoto(raw);
                }
            };
            reader.readAsDataURL(file);
        };
        input.click();
    };

    const handleCapturePhoto = async () => {
        setCameraPermissionError('');
        if (Platform.OS === 'web') {
            await openWebWebcam();
            return;
        }
        try {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (!perm.granted) {
                const msg = t('Camera permission denied. Please allow camera access in device settings to capture the visitor photograph.');
                setCameraPermissionError(msg);
                if (perm.canAskAgain === false) {
                    Alert.alert(t('Camera Permission Required'), msg, [
                        { text: t('Cancel'), style: 'cancel' },
                        { text: t('Open Settings'), onPress: () => Linking.openSettings() },
                    ]);
                }
                else {
                    Alert.alert(t('Camera Permission Required'), msg);
                }
                return;
            }
            const res = await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                quality: 0.72,
                base64: true,
                allowsEditing: false,
            });
            if (!res.canceled && res.assets?.[0]) {
                const asset = res.assets[0];
                const uri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
                setVisitorPhoto(uri);
                setCameraPermissionError('');
            }
        }
        catch (err) {
            const msg = err?.message || t('Unable to open device camera.');
            setCameraPermissionError(msg);
            Alert.alert(t('Camera Error'), msg);
        }
    };

    const resetVisitorForm = () => {
        setVisitorName('');
        setPhone('');
        setVehicleNumber('');
        setFlatCode('');
        setPurpose('');
        setPeopleCount(1);
        setNotes('');
        setVisitorPhoto(null);
        setCameraPermissionError('');
    };

    const uploadLocalUriIfNeeded = async (photoValue) => {
        if (!photoValue || String(photoValue).startsWith('data:') || String(photoValue).startsWith('/proofs/') || /^https?:\/\//i.test(String(photoValue))) {
            return photoValue;
        }
        const formData = new FormData();
        formData.append('folder', 'visitors');
        formData.append('file', {
            uri: photoValue,
            name: `visitor-${Date.now()}.jpg`,
            type: 'image/jpeg',
        });
        const uploadRes = await apiClient.post('/api/v1/uploads', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return uploadRes.data?.url || photoValue;
    };

    const showFeedbackAlert = (title, message) => {
        setToastMessage(`${title}: ${message}`);
        if (Platform.OS !== 'web') {
            Alert.alert(title, message);
        }
    };

    const handleSendApprovalRequest = async () => {
        setFormError('');
        const nameErr = validateTextField(visitorName, { required: true, label: 'Visitor full name', min: 2, max: 120 });
        if (nameErr) {
            const msg = t(nameErr);
            setFormError(msg);
            showFeedbackAlert(t('Invalid Name'), msg);
            return;
        }
        const phoneErr = validatePhoneField(phone, { required: true, label: 'Visitor phone number' });
        if (phoneErr) {
            const msg = t(phoneErr);
            setFormError(msg);
            showFeedbackAlert(t('Invalid Phone'), msg);
            return;
        }
        const flatErr = validateFlatCodeField(flatCode, { required: true, label: 'Flat number' });
        if (flatErr) {
            const msg = t(flatErr);
            setFormError(msg);
            showFeedbackAlert(t('Invalid Flat Number'), msg);
            return;
        }
        const purposeErr = validateTextField(purpose, { required: true, label: 'Purpose of visit', min: 2, max: 200 });
        if (purposeErr) {
            const msg = t(purposeErr);
            setFormError(msg);
            showFeedbackAlert(t('Required'), msg);
            return;
        }
        const peopleErr = validateIntegerRangeField(peopleCount, { required: true, label: 'People count', min: 1, max: 50 });
        if (peopleErr) {
            const msg = t(peopleErr);
            setFormError(msg);
            showFeedbackAlert(t('Invalid Count'), msg);
            return;
        }
        const cleanedPhone = cleanPhone(phone);
        if (!visitorPhoto) {
            const msg = t('Please capture the visitor photograph using the camera before sending the approval request.');
            setFormError(msg);
            showFeedbackAlert(t('Photo Required'), msg);
            return;
        }

        try {
            setSaving(true);
            const resolvedPhoto = await uploadLocalUriIfNeeded(visitorPhoto);
            const res = await createVisitorRequest({
                visitorName: visitorName.trim(),
                visitorPhone: cleanedPhone,
                flatCode: flatCode.trim().toUpperCase(),
                purpose: purpose.trim(),
                visitorPhoto: resolvedPhoto,
                peopleCount,
                vehicleNumber: vehicleNumber.trim() || undefined,
                guardNotes: notes.trim() || undefined,
            });
            const reqData = res.data?.request || res.data;
            setSubmittedRequest(reqData);
            setFormError('');
            resetVisitorForm();
            const residentLabel = reqData.primaryResidentName || t('Resident');
            const sentMsg = `${t('Approval request')} ${reqData.requestCode} ${t('sent to Flat')} ${reqData.flatCode} (${residentLabel}). ${t('Status: Pending Approval.')}`;
            showFeedbackAlert(t('Request Sent'), sentMsg);
            scrollRef.current?.scrollTo?.({ y: 0, animated: true });
        }
        catch (err) {
            const { message: errMsg } = extractApiError(err, t('Failed to send approval request.'));
            setFormError(errMsg);
            showFeedbackAlert(t('Request Failed'), errMsg);
        }
        finally {
            setSaving(false);
        }
    };

    const handleSaveDelivery = async () => {
        setFormError('');
        const nameErr = validateTextField(visitorName, { required: true, label: 'Delivery agent name', min: 2, max: 120 });
        if (nameErr) {
            const msg = t(nameErr);
            setFormError(msg);
            Alert.alert(t('Invalid Name'), msg);
            return;
        }
        const phoneErr = validatePhoneField(phone, { required: false, label: 'Phone number' });
        if (phoneErr) {
            const msg = t(phoneErr);
            setFormError(msg);
            Alert.alert(t('Invalid Phone'), msg);
            return;
        }
        const flatErr = validateFlatCodeField(flatCode, { required: true, label: 'Flat number' });
        if (flatErr) {
            const msg = t(flatErr);
            setFormError(msg);
            Alert.alert(t('Invalid Flat Number'), msg);
            return;
        }
        const peopleErr = validateIntegerRangeField(peopleCount, { required: true, label: 'People count', min: 1, max: 50 });
        if (peopleErr) {
            const msg = t(peopleErr);
            setFormError(msg);
            Alert.alert(t('Invalid Count'), msg);
            return;
        }
        try {
            setSaving(true);
            const cleanedPhone = cleanPhone(phone);
            const res = await logManualVisitor({
                visitorType: 'DELIVERY',
                visitorName: visitorName.trim(),
                phone: cleanedPhone || undefined,
                vehicleNumber: vehicleNumber.trim() || undefined,
                flatCode: flatCode.trim().toUpperCase(),
                purpose: `${t('Delivery')}: ${deliveryCompany}`,
                deliveryCompany,
                peopleCount,
                acceptedParcelAtGate,
                notes: notes.trim() || undefined,
            });
            const entry = res.data;
            if (entry.status === 'DENIED') {
                Alert.alert(t('Entry Denied'), entry.deniedReason || t('Entry not allowed.'));
            }
            else {
                Alert.alert(t('Delivery Logged'), `${visitorName} ${t('logged successfully for Flat')} ${flatCode}.`);
                router.push('/(app)/guard/currently-inside');
            }
        }
        catch (err) {
            Alert.alert(t('Save Failed'), err.response?.data?.error || t('Failed to log delivery.'));
        }
        finally {
            setSaving(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
        <ScrollView ref={scrollRef} style={styles.container} contentContainerStyle={styles.content}>
            <View style={styles.innerWrap}>
                <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.screenTitle}>{t('Visitor Notepad & Gate Registration')}</Text>
                        <Text style={styles.screenSubtitle}>
                            {t('Capture visitor photo and send real-time approval request to the resident.')}
                        </Text>
                    </View>
                    <TouchableOpacity
                        style={styles.trackerShortcutBtn}
                        onPress={() => router.push('/(app)/guard/visitor-requests')}
                    >
                        <MaterialCommunityIcons name="clipboard-list-outline" size={18} color="#1E3A8A" />
                        <Text style={styles.trackerShortcutText}>{t('Requests')}</Text>
                    </TouchableOpacity>
                </View>

                {submittedRequest ? (
                    <View style={styles.submittedBanner}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <MaterialCommunityIcons name="bell-ring-outline" size={22} color="#15803D" />
                            <Text style={styles.submittedTitle}>
                                {t('Request Sent')} • {submittedRequest.requestCode}
                            </Text>
                        </View>
                        <Text style={styles.submittedText}>
                            {`${t('Waiting for')} ${submittedRequest.primaryResidentName || t('Resident')} (${t('Flat')} ${submittedRequest.flatCode}) ${t('to approve')} ${submittedRequest.visitorName}. ${t('Auto-escalates in 2 minutes if unanswered.')}`}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                            <TouchableOpacity
                                style={styles.trackBtn}
                                onPress={() => router.push('/(app)/guard/visitor-requests')}
                            >
                                <Text style={styles.trackBtnText}>{t('Track Live Status')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.dismissBtn}
                                onPress={() => setSubmittedRequest(null)}
                            >
                                <Text style={styles.dismissBtnText}>{t('Dismiss')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : null}

                <View style={styles.toggleRow}>
                    <TouchableOpacity
                        style={[styles.toggleBtn, visitorType === 'VISITOR' && styles.toggleBtnActive]}
                        onPress={() => {
                            setVisitorType('VISITOR');
                            setAcceptedParcelAtGate(false);
                        }}
                    >
                        <MaterialCommunityIcons name="account" size={20} color={visitorType === 'VISITOR' ? '#FFFFFF' : '#475569'} />
                        <Text style={[styles.toggleBtnText, visitorType === 'VISITOR' && styles.toggleBtnTextActive]}>
                            {t('Visitor / Guest')}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.toggleBtn, visitorType === 'DELIVERY' && styles.toggleBtnActive]}
                        onPress={() => setVisitorType('DELIVERY')}
                    >
                        <MaterialCommunityIcons name="moped" size={20} color={visitorType === 'DELIVERY' ? '#FFFFFF' : '#475569'} />
                        <Text style={[styles.toggleBtnText, visitorType === 'DELIVERY' && styles.toggleBtnTextActive]}>
                            {t('Delivery Agent')}
                        </Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.autoStampCard}>
                    <MaterialCommunityIcons name="clock-check-outline" size={18} color="#1E3A8A" />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.autoStampLabel}>{t('Auto-Captured Entry Date & Time')}</Text>
                        <Text style={styles.autoStampVal}>
                            {formatLocaleDateTime(entryTimestamp, undefined, i18n.language)}
                        </Text>
                    </View>
                </View>

                {visitorType === 'DELIVERY' ? (
                    <View style={styles.formGroup}>
                        <Text style={styles.label}>{t('Delivery Company')}</Text>
                        <View style={styles.chipRow}>
                            {['Amazon', 'Flipkart', 'Swiggy', 'Zomato', 'Blinkit', 'Courier / Other'].map((co) => (
                                <TouchableOpacity
                                    key={co}
                                    style={[styles.chip, deliveryCompany === co && styles.chipActive]}
                                    onPress={() => setDeliveryCompany(co)}
                                >
                                    <Text style={[styles.chipText, deliveryCompany === co && styles.chipTextActive]}>
                                        {t(co)}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                ) : null}

                <View style={styles.formGroup}>
                    <Text style={styles.label}>
                        {visitorType === 'DELIVERY' ? t('Delivery Agent Name *') : t('Visitor Full Name *')}
                    </Text>
                    <TextInput
                        style={styles.input}
                        placeholder={t('e.g. Ramesh Kumar')}
                        value={visitorName}
                        onChangeText={setVisitorName}
                    />
                </View>

                <View style={styles.row}>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                        <Text style={styles.label}>
                            {visitorType === 'VISITOR' ? t('Visitor Mobile Number *') : t('Phone (Optional)')}
                        </Text>
                        <TextInput
                            style={styles.input}
                            placeholder={t('10-digit mobile')}
                            keyboardType="phone-pad"
                            value={phone}
                            onChangeText={setPhone}
                        />
                    </View>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                        <Text style={styles.label}>{t('Flat / Apartment No. *')}</Text>
                        <TextInput
                            style={styles.input}
                            placeholder={t('e.g. A-102')}
                            value={flatCode}
                            onChangeText={setFlatCode}
                            autoCapitalize="characters"
                        />
                    </View>
                </View>

                {visitorType === 'VISITOR' ? (
                    <>
                        <View style={styles.formGroup}>
                            <Text style={styles.label}>{t('Purpose of Visit *')}</Text>
                            <TextInput
                                style={styles.input}
                                placeholder={t('e.g. Family visit, dinner, plumbing repair')}
                                value={purpose}
                                onChangeText={setPurpose}
                            />
                        </View>

                        <View style={styles.photoCard}>
                            <View style={styles.photoCardHeader}>
                                <MaterialCommunityIcons name="camera" size={20} color="#1E3A8A" />
                                <Text style={styles.photoCardTitle}>{t('Visitor Photograph *')}</Text>
                            </View>
                            <Text style={styles.photoCardSub}>
                                {t('Capture a live photograph of the visitor using the device camera before sending approval.')}
                            </Text>

                            {cameraPermissionError ? (
                                <View style={styles.permErrorBox}>
                                    <MaterialCommunityIcons name="camera-off" size={18} color="#B91C1C" />
                                    <Text style={styles.permErrorText}>{cameraPermissionError}</Text>
                                </View>
                            ) : null}

                            {visitorPhoto ? (
                                <View style={styles.previewWrap}>
                                    <Image source={{ uri: visitorPhoto }} style={styles.photoPreview} resizeMode="cover" />
                                    <View style={styles.photoActionsRow}>
                                        <TouchableOpacity style={styles.retakeBtn} onPress={handleCapturePhoto}>
                                            <MaterialCommunityIcons name="camera-retake-outline" size={18} color="#1E3A8A" />
                                            <Text style={styles.retakeBtnText}>{t('Retake Photo')}</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.removeBtn} onPress={() => setVisitorPhoto(null)}>
                                            <MaterialCommunityIcons name="trash-can-outline" size={18} color="#DC2626" />
                                            <Text style={styles.removeBtnText}>{t('Remove Photo')}</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : (
                                <View style={{ gap: 8 }}>
                                    <TouchableOpacity style={styles.captureBtn} onPress={handleCapturePhoto}>
                                        <MaterialCommunityIcons name="camera" size={22} color="#FFFFFF" />
                                        <Text style={styles.captureBtnText}>{t('Capture Photo')}</Text>
                                    </TouchableOpacity>
                                    {Platform.OS === 'web' ? (
                                        <TouchableOpacity style={styles.fallbackPhotoBtn} onPress={openWebFileCaptureFallback}>
                                            <MaterialCommunityIcons name="image-plus" size={18} color="#1E3A8A" />
                                            <Text style={styles.fallbackPhotoText}>{t('Or Choose Camera / Image File')}</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>
                            )}
                        </View>
                    </>
                ) : (
                    <TouchableOpacity
                        style={[styles.gateDropCard, acceptedParcelAtGate && styles.gateDropCardActive]}
                        onPress={() => setAcceptedParcelAtGate(!acceptedParcelAtGate)}
                    >
                        <MaterialCommunityIcons
                            name={acceptedParcelAtGate ? 'checkbox-marked' : 'checkbox-blank-outline'}
                            size={24}
                            color={acceptedParcelAtGate ? '#1E3A8A' : '#64748B'}
                        />
                        <View style={{ flex: 1, marginLeft: 10 }}>
                            <Text style={styles.gateDropTitle}>{t('Accept Parcel at Gate')}</Text>
                            <Text style={styles.gateDropSubtitle}>
                                {t('Keep package securely at security desk. Delivery agent will NOT enter society.')}
                            </Text>
                        </View>
                    </TouchableOpacity>
                )}

                <View style={styles.row}>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                        <Text style={styles.label}>{t('Number of Visitors')}</Text>
                        <View style={styles.counterRow}>
                            <TouchableOpacity style={styles.counterBtn} onPress={() => setPeopleCount((p) => Math.max(1, p - 1))}>
                                <MaterialCommunityIcons name="minus" size={20} color="#1E3A8A" />
                            </TouchableOpacity>
                            <Text style={styles.counterText}>{formatLocaleNumber(peopleCount, i18n.language)}</Text>
                            <TouchableOpacity style={styles.counterBtn} onPress={() => setPeopleCount((p) => p + 1)}>
                                <MaterialCommunityIcons name="plus" size={20} color="#1E3A8A" />
                            </TouchableOpacity>
                        </View>
                    </View>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                        <Text style={styles.label}>{t('Vehicle No. (Optional)')}</Text>
                        <TextInput
                            style={styles.input}
                            placeholder={t('e.g. TS09AB1234')}
                            autoCapitalize="characters"
                            value={vehicleNumber}
                            onChangeText={setVehicleNumber}
                        />
                    </View>
                </View>

                <View style={styles.formGroup}>
                    <Text style={styles.label}>{t('Guard Notes (Optional)')}</Text>
                    <TextInput
                        style={styles.input}
                        placeholder={t('Any observation at gate...')}
                        value={notes}
                        onChangeText={setNotes}
                    />
                </View>

                {formError ? (
                    <View style={styles.errorBanner}>
                        <MaterialCommunityIcons name="alert-circle-outline" size={20} color="#B91C1C" />
                        <Text style={styles.errorBannerText}>{formError}</Text>
                    </View>
                ) : null}

                {visitorType === 'VISITOR' ? (
                    <>
                    <TouchableOpacity
                        style={[styles.submitBtn, saving && { opacity: 0.7 }]}
                        onPress={handleSendApprovalRequest}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <MaterialCommunityIcons name="send-check" size={20} color="#FFFFFF" />
                                <Text style={styles.submitBtnText}>{t('Send Approval Request')}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                    {submittedRequest ? (
                        <View style={styles.submittedBanner}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <MaterialCommunityIcons name="check-circle" size={22} color="#15803D" />
                                <Text style={styles.submittedTitle}>
                                    {t('Approval Request Sent!')} • {submittedRequest.requestCode}
                                </Text>
                            </View>
                        </View>
                    ) : null}
                    </>
                ) : (
                    <TouchableOpacity
                        style={[styles.submitBtn, saving && { opacity: 0.7 }]}
                        onPress={handleSaveDelivery}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.submitBtnText}>
                                {acceptedParcelAtGate
                                    ? t('Log Gate Parcel (Agent Stays at Gate)')
                                    : t('Allow Delivery Entry ({{count}})', { count: formatLocaleNumber(peopleCount, i18n.language) })}
                            </Text>
                        )}
                    </TouchableOpacity>
                )}
            </View>

            <Modal
                visible={webCameraOpen}
                transparent
                animationType="fade"
                onRequestClose={() => {
                    stopWebCamera();
                    setWebCameraOpen(false);
                }}
            >
                <View style={styles.webCamOverlay}>
                    <View style={styles.webCamCard}>
                        <View style={styles.webCamHeader}>
                            <Text style={styles.webCamTitle}>{t('Capture Visitor Photograph')}</Text>
                            <TouchableOpacity
                                onPress={() => {
                                    stopWebCamera();
                                    setWebCameraOpen(false);
                                }}
                            >
                                <MaterialCommunityIcons name="close" size={24} color="#475569" />
                            </TouchableOpacity>
                        </View>
                        {Platform.OS === 'web' ? (
                            <View style={styles.videoWrap}>
                                <video
                                    ref={videoRef}
                                    autoPlay
                                    playsInline
                                    muted
                                    style={{ width: '100%', height: 280, objectFit: 'cover', borderRadius: 12, backgroundColor: '#0F172A' }}
                                />
                            </View>
                        ) : null}
                        <TouchableOpacity
                            style={[styles.captureBtn, !webCameraReady && { opacity: 0.7 }]}
                            onPress={captureWebSnapshot}
                        >
                            <MaterialCommunityIcons name="camera-iris" size={22} color="#FFFFFF" />
                            <Text style={styles.captureBtnText}>{t('Snap Photo')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </ScrollView>
        <Snackbar
            visible={!!toastMessage}
            onDismiss={() => setToastMessage('')}
            duration={4000}
            style={{ backgroundColor: formError ? '#B91C1C' : '#15803D' }}
        >
            {toastMessage}
        </Snackbar>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 720, alignSelf: 'center' },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 12 },
    screenTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
    screenSubtitle: { fontSize: 13, color: '#64748B', marginTop: 3 },
    trackerShortcutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    trackerShortcutText: { fontSize: 12.5, fontWeight: '800', color: '#1E3A8A' },
    submittedBanner: {
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#86EFAC',
        borderRadius: 14,
        padding: 14,
        marginBottom: 14,
        gap: 4,
    },
    submittedTitle: { fontSize: 15, fontWeight: '800', color: '#15803D' },
    submittedText: { fontSize: 12.5, color: '#166534', lineHeight: 18 },
    trackBtn: { backgroundColor: '#15803D', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9 },
    trackBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12.5 },
    dismissBtn: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BBF7D0', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9 },
    dismissBtnText: { color: '#15803D', fontWeight: '700', fontSize: 12.5 },
    toggleRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
    toggleBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
    },
    toggleBtnActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    toggleBtnText: { fontSize: 14, fontWeight: '700', color: '#475569' },
    toggleBtnTextActive: { color: '#FFFFFF' },
    autoStampCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 14,
    },
    autoStampLabel: { fontSize: 11, fontWeight: '700', color: '#1E40AF' },
    autoStampVal: { fontSize: 13.5, fontWeight: '800', color: '#0F172A', marginTop: 1 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    chipActive: { backgroundColor: '#DBEAFE', borderColor: '#93C5FD' },
    chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    chipTextActive: { color: '#1E40AF' },
    formGroup: { marginBottom: 14 },
    row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 6 },
    input: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
        color: '#0F172A',
    },
    photoCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        padding: 14,
        marginBottom: 14,
        gap: 8,
    },
    photoCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    photoCardTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    photoCardSub: { fontSize: 12.5, color: '#64748B', lineHeight: 18 },
    permErrorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        padding: 10,
    },
    permErrorText: { fontSize: 12.5, color: '#991B1B', fontWeight: '600', flex: 1 },
    captureBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 13,
    },
    captureBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
    fallbackPhotoBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 10,
        paddingVertical: 10,
    },
    fallbackPhotoText: { color: '#1E3A8A', fontSize: 13, fontWeight: '700' },
    previewWrap: { gap: 10 },
    photoPreview: { width: '100%', height: 220, borderRadius: 12, backgroundColor: '#F8FAFC' },
    photoActionsRow: { flexDirection: 'row', gap: 10 },
    retakeBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 10,
        paddingVertical: 10,
    },
    retakeBtnText: { color: '#1E3A8A', fontWeight: '800', fontSize: 13 },
    removeBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        paddingVertical: 10,
    },
    removeBtnText: { color: '#DC2626', fontWeight: '800', fontSize: 13 },
    gateDropCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        padding: 12,
        marginBottom: 14,
    },
    gateDropCardActive: { backgroundColor: '#EFF6FF', borderColor: '#93C5FD' },
    gateDropTitle: { fontSize: 14, fontWeight: '700', color: '#1E293B' },
    gateDropSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
    counterRow: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 44 },
    counterBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    counterText: { fontSize: 19, fontWeight: '800', color: '#1E3A8A', minWidth: 24, textAlign: 'center' },
    submitBtn: {
        backgroundColor: '#15803D',
        borderRadius: 12,
        paddingVertical: 15,
        alignItems: 'center',
        marginTop: 6,
        marginBottom: 20,
    },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FCA5A5',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
    },
    errorBannerText: { flex: 1, color: '#B91C1C', fontSize: 13, fontWeight: '700' },
    webCamOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.7)',
        justifyContent: 'center',
        padding: 16,
    },
    webCamCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 16,
        maxWidth: 480,
        width: '100%',
        alignSelf: 'center',
        gap: 12,
    },
    webCamHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    webCamTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    videoWrap: { width: '100%', borderRadius: 12, overflow: 'hidden', backgroundColor: '#0F172A' },
});
