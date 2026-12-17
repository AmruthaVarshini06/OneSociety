import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Modal,
    Image,
    ActivityIndicator,
    Alert,
    Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { scanPass, confirmScan } from '../../../src/services/society-help';
import { useTranslation } from 'react-i18next';

const DEMO_PASSES = [
    { label: 'Family (A-101)', code: 'PASS-0001', icon: 'home-account', color: '#1D4ED8', bg: '#EFF6FF' },
    { label: 'Visitor (B-201)', code: 'PASS-VIS-01', icon: 'account-clock-outline', color: '#B45309', bg: '#FEF3C7' },
    { label: 'Maid (Lakshmi)', code: 'PASS-PROV-01', icon: 'hammer-wrench', color: '#0F766E', bg: '#CCFBF1' },
    { label: 'Guest Pass', code: 'PASS-GUEST-01', icon: 'ticket-account', color: '#7C3AED', bg: '#F3E8FF' },
];

export default function GuardScanScreen() {
    const { t } = useTranslation();
    const [passCodeInput, setPassCodeInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [scanResult, setScanResult] = useState(null);
    const [modalVisible, setModalVisible] = useState(false);
    const [cameraVisible, setCameraVisible] = useState(false);
    const [scannedLock, setScannedLock] = useState(false);
    const [permission, requestPermission] = useCameraPermissions();
    const [direction, setDirection] = useState('ENTRY');
    const [count, setCount] = useState(1);
    const [guardNotes, setGuardNotes] = useState('');
    const [confirming, setConfirming] = useState(false);
    const [confirmationSummary, setConfirmationSummary] = useState(null);
    const [scanError, setScanError] = useState('');

    const openCameraScanner = async () => {
        if (Platform.OS === 'web') {
            Alert.alert(
                t('Desktop Mode'),
                t('Camera QR scanning is available on mobile devices. Use manual token entry below.')
            );
            return;
        }
        if (!permission?.granted) {
            const res = await requestPermission();
            if (!res.granted) {
                Alert.alert(
                    t('Camera Permission Required'),
                    t('Please allow camera access to scan QR passes, or use manual entry below.')
                );
                return;
            }
        }
        setScannedLock(false);
        setCameraVisible(true);
    };

    const handleBarCodeScanned = ({ data }) => {
        if (scannedLock) return;
        setScannedLock(true);
        setCameraVisible(false);
        let code = String(data || '').trim();
        try {
            const parsed = JSON.parse(code);
            code = parsed.passCode || parsed.code || parsed.token || code;
        } catch {
        }
        setPassCodeInput(code);
        handleScan(code);
    };

    const handleScan = async (codeToVerify) => {
        const code = (codeToVerify || passCodeInput).trim().toUpperCase();
        setScanError('');
        if (!code) {
            setScanError(t('Please enter or scan a pass code.'));
            return;
        }
        try {
            setLoading(true);
            setConfirmationSummary(null);
            const res = await scanPass(code);
            const data = res.data;
            setScanResult(data);
            setDirection(data.suggestedDirection || 'ENTRY');
            setCount(1);
            setGuardNotes('');
            setModalVisible(true);
        } catch (err) {
            const msg = err.response?.data?.error || t('Invalid QR pass code or pass not found.');
            setScanError(msg);
            if (Platform.OS !== 'web') Alert.alert(t('Scan Error'), msg);
        } finally {
            setLoading(false);
        }
    };

    const incrementCount = () => {
        if (direction === 'EXIT') {
            const inside = scanResult?.pass?.peopleCurrentlyInside || 0;
            if (count >= inside) {
                Alert.alert(
                    t('Limit Reached'),
                    t('Only {{inside}} person(s) currently recorded inside on this pass.', { inside })
                );
                return;
            }
        }
        setCount((prev) => prev + 1);
    };

    const decrementCount = () => {
        if (count > 1) {
            setCount((prev) => prev - 1);
        }
    };

    const handleConfirm = async () => {
        if (!scanResult) return;
        if (direction === 'EXIT') {
            const inside = scanResult.pass.peopleCurrentlyInside || 0;
            if (count > inside) {
                Alert.alert(
                    t('Error'),
                    t('Exit count ({{count}}) cannot be greater than people inside ({{inside}}).', { count, inside })
                );
                return;
            }
        }
        if (
            direction === 'ENTRY' &&
            scanResult.pass.passType === 'VISITOR' &&
            scanResult.flatPresence &&
            !scanResult.flatPresence.isAtHome
        ) {
            Alert.alert(
                t('Entry Blocked'),
                t('Nobody is at home in this flat. Society rule prohibits visitor entry when flat is empty.')
            );
            return;
        }
        try {
            setConfirming(true);
            const res = await confirmScan({
                passId: scanResult.pass._id,
                direction,
                count,
                notes: guardNotes,
            });
            setModalVisible(false);
            setPassCodeInput('');
            const p = res.data.pass;
            const summary = t('{{entered}} entered, {{exited}} exited, {{inside}} currently inside.', {
                entered: p.peopleEnteredTotal,
                exited: p.peopleExitedTotal,
                inside: p.peopleCurrentlyInside,
            });
            setConfirmationSummary(
                t('Scan Confirmed! ({{direction}} of {{count}}): {{summary}}', {
                    direction: t(direction),
                    count,
                    summary,
                })
            );
            if (Platform.OS !== 'web') Alert.alert(t('Scan Confirmed'), summary);
        } catch (err) {
            Alert.alert(t('Confirmation Failed'), err.response?.data?.error || t('Failed to record entry/exit.'));
        } finally {
            setConfirming(false);
        }
    };

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroIconWrap}>
                        <MaterialCommunityIcons name="qrcode-scan" size={26} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroEyebrow}>{t('GATE SECURITY • PASS VERIFICATION')}</Text>
                        <Text style={styles.heroTitle}>{t('Scan Pass / Verify')}</Text>
                        <Text style={styles.heroSub}>
                            {t('Verify resident, visitor, or service provider passes before granting gate entry or exit.')}
                        </Text>
                    </View>
                    {Platform.OS !== 'web' ? (
                        <TouchableOpacity style={styles.camHeroBtn} activeOpacity={0.85} onPress={openCameraScanner}>
                            <MaterialCommunityIcons name="camera-outline" size={18} color="#1E3A8A" />
                            <Text style={styles.camHeroBtnText}>{t('Camera')}</Text>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.modePill}>
                            <MaterialCommunityIcons name="monitor" size={14} color="#DBEAFE" />
                            <Text style={styles.modePillText}>{t('Manual Token')}</Text>
                        </View>
                    )}
                </View>

                <View style={styles.card}>
                    <Text style={styles.cardTitle}>{t('Enter Pass Code')}</Text>
                    <Text style={styles.cardSubtitle}>
                        {t('Type or paste the pass token (e.g. PASS-0001-A9F2) to inspect pass validity and headcount.')}
                    </Text>

                    <View style={styles.inputRow}>
                        <View style={styles.inputWrap}>
                            <MaterialCommunityIcons name="ticket-confirmation-outline" size={19} color="#64748B" />
                            <TextInput
                                style={styles.input}
                                placeholder="PASS-XXXX-XXXX"
                                placeholderTextColor="#94A3B8"
                                value={passCodeInput}
                                onChangeText={(val) => {
                                    setPassCodeInput(val);
                                    if (scanError) setScanError('');
                                }}
                                autoCapitalize="characters"
                                onSubmitEditing={() => handleScan()}
                            />
                            {passCodeInput ? (
                                <TouchableOpacity onPress={() => setPassCodeInput('')}>
                                    <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8" />
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        <TouchableOpacity
                            style={[styles.verifyBtn, loading && { opacity: 0.7 }]}
                            activeOpacity={0.85}
                            onPress={() => handleScan()}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#FFFFFF" size="small" />
                            ) : (
                                <>
                                    <MaterialCommunityIcons name="shield-check-outline" size={18} color="#FFFFFF" />
                                    <Text style={styles.verifyBtnText}>{t('Verify')}</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>

                    {scanError ? (
                        <View style={styles.errorBox}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={17} color="#DC2626" />
                            <Text style={styles.errorText}>{scanError}</Text>
                        </View>
                    ) : null}

                    <View style={styles.divider} />

                    <Text style={styles.quickLabel}>{t('QUICK TEST PASSES')}</Text>
                    <View style={styles.quickGrid}>
                        {DEMO_PASSES.map((item) => (
                            <TouchableOpacity
                                key={item.code}
                                style={styles.quickCard}
                                activeOpacity={0.85}
                                onPress={() => {
                                    setPassCodeInput(item.code);
                                    handleScan(item.code);
                                }}
                            >
                                <View style={[styles.quickIcon, { backgroundColor: item.bg }]}>
                                    <MaterialCommunityIcons name={item.icon} size={18} color={item.color} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.quickTitle}>{t(item.label)}</Text>
                                    <Text style={styles.quickCode}>{item.code}</Text>
                                </View>
                                <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {confirmationSummary ? (
                    <View style={styles.successBox}>
                        <MaterialCommunityIcons name="check-circle" size={22} color="#15803D" />
                        <Text style={styles.successText}>{confirmationSummary}</Text>
                    </View>
                ) : null}
            </View>

            <Modal visible={cameraVisible} animationType="slide" onRequestClose={() => setCameraVisible(false)}>
                <View style={{ flex: 1, backgroundColor: '#000000' }}>
                    <CameraView
                        style={{ flex: 1 }}
                        facing="back"
                        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                        onBarcodeScanned={scannedLock ? undefined : handleBarCodeScanned}
                    />
                    <View style={styles.camOverlayBar}>
                        <Text style={styles.camOverlayTitle}>{t('Point camera at Visitor / Gate QR Pass')}</Text>
                        <TouchableOpacity onPress={() => setCameraVisible(false)}>
                            <MaterialCommunityIcons name="close" size={26} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        {scanResult ? (
                            <ScrollView showsVerticalScrollIndicator={false}>
                                <View style={styles.modalHeader}>
                                    <Text style={styles.modalTitle}>{t('Pass Verification')}</Text>
                                    <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setModalVisible(false)}>
                                        <MaterialCommunityIcons name="close" size={20} color="#475569" />
                                    </TouchableOpacity>
                                </View>

                                <View style={styles.passDetailsCard}>
                                    <View style={styles.passHeaderRow}>
                                        <View style={styles.avatar}>
                                            {scanResult.pass.servicePhotoUrl ? (
                                                <Image
                                                    source={{ uri: scanResult.pass.servicePhotoUrl }}
                                                    style={styles.avatarImg}
                                                />
                                            ) : (
                                                <MaterialCommunityIcons
                                                    name={
                                                        scanResult.pass.passType === 'FAMILY'
                                                            ? 'home-account'
                                                            : scanResult.pass.passType === 'SERVICE_PROVIDER'
                                                              ? 'hammer-wrench'
                                                              : 'account'
                                                    }
                                                    size={26}
                                                    color="#1E3A8A"
                                                />
                                            )}
                                        </View>
                                        <View style={{ flex: 1, marginLeft: 12 }}>
                                            <Text style={styles.passName}>
                                                {scanResult.pass.visitorName || scanResult.pass.ownerName}
                                            </Text>
                                            <View style={styles.badgeRow}>
                                                <View style={styles.typePill}>
                                                    <Text style={styles.typePillText}>
                                                        {scanResult.pass.passType.replace('_', ' ')}
                                                    </Text>
                                                </View>
                                                {scanResult.pass.flatCode ? (
                                                    <View style={styles.flatPill}>
                                                        <Text style={styles.flatPillText}>
                                                            {t('Flat')} {scanResult.pass.flatCode}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                        </View>
                                    </View>

                                    {scanResult.serviceHubDetails ? (
                                        <View style={styles.providerInfoBox}>
                                            <Text style={styles.providerInfoTitle}>
                                                {t('ServiceHub Verified Provider')}
                                            </Text>
                                            <Text style={styles.providerInfoText}>
                                                {t('Category: {{category}}', {
                                                    category: scanResult.serviceHubDetails.category,
                                                })}
                                            </Text>
                                            <Text style={styles.providerInfoText}>
                                                {t('Scheduled: Flat {{flat}} ({{slot}})', {
                                                    flat: scanResult.serviceHubDetails.scheduledFlat,
                                                    slot: scanResult.serviceHubDetails.timeSlot,
                                                })}
                                            </Text>
                                        </View>
                                    ) : null}

                                    {scanResult.flatPresence && !scanResult.flatPresence.isAtHome ? (
                                        <View style={styles.redAlertBox}>
                                            <MaterialCommunityIcons name="alert-octagon" size={20} color="#DC2626" />
                                            <View style={{ flex: 1, marginLeft: 8 }}>
                                                <Text style={styles.redAlertTitle}>{t('NOBODY AT HOME')}</Text>
                                                <Text style={styles.redAlertDesc}>
                                                    {t('Resident marked flat empty at {{time}}. Visitor entry cannot be allowed!', {
                                                        time: scanResult.flatPresence.lastUpdated,
                                                    })}
                                                </Text>
                                            </View>
                                        </View>
                                    ) : null}

                                    <View style={styles.statsRow}>
                                        <View style={styles.statBox}>
                                            <Text style={styles.statNum}>{scanResult.pass.peopleEnteredTotal}</Text>
                                            <Text style={styles.statLabel}>{t('Entered')}</Text>
                                        </View>
                                        <View style={styles.statBox}>
                                            <Text style={styles.statNum}>{scanResult.pass.peopleExitedTotal}</Text>
                                            <Text style={styles.statLabel}>{t('Exited')}</Text>
                                        </View>
                                        <View style={[styles.statBox, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                                            <Text style={[styles.statNum, { color: '#1E3A8A' }]}>
                                                {scanResult.pass.peopleCurrentlyInside}
                                            </Text>
                                            <Text style={styles.statLabel}>{t('Inside')}</Text>
                                        </View>
                                    </View>
                                </View>

                                <Text style={styles.sectionHeader}>{t('Select Direction')}</Text>
                                <View style={styles.directionToggle}>
                                    <TouchableOpacity
                                        style={[styles.dirBtn, direction === 'ENTRY' && styles.dirBtnActiveEntry]}
                                        onPress={() => {
                                            setDirection('ENTRY');
                                            setCount(1);
                                        }}
                                    >
                                        <MaterialCommunityIcons
                                            name="arrow-right-bold-circle"
                                            size={20}
                                            color={direction === 'ENTRY' ? '#FFFFFF' : '#16A34A'}
                                        />
                                        <Text
                                            style={[
                                                styles.dirBtnText,
                                                direction === 'ENTRY' && styles.dirBtnTextActive,
                                            ]}
                                        >
                                            {t('ENTRY')}
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[styles.dirBtn, direction === 'EXIT' && styles.dirBtnActiveExit]}
                                        onPress={() => {
                                            setDirection('EXIT');
                                            setCount(1);
                                        }}
                                    >
                                        <MaterialCommunityIcons
                                            name="arrow-left-bold-circle"
                                            size={20}
                                            color={direction === 'EXIT' ? '#FFFFFF' : '#DC2626'}
                                        />
                                        <Text
                                            style={[
                                                styles.dirBtnText,
                                                direction === 'EXIT' && styles.dirBtnTextActive,
                                            ]}
                                        >
                                            {t('EXIT')}
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                <Text style={styles.sectionHeader}>{t('How many people?')}</Text>
                                <View style={styles.counterRow}>
                                    <TouchableOpacity
                                        style={styles.counterBtn}
                                        onPress={decrementCount}
                                        disabled={count <= 1}
                                    >
                                        <MaterialCommunityIcons name="minus" size={22} color="#1E3A8A" />
                                    </TouchableOpacity>
                                    <Text style={styles.countText}>{count}</Text>
                                    <TouchableOpacity style={styles.counterBtn} onPress={incrementCount}>
                                        <MaterialCommunityIcons name="plus" size={22} color="#1E3A8A" />
                                    </TouchableOpacity>
                                </View>
                                {direction === 'EXIT' ? (
                                    <Text style={styles.hintText}>
                                        {t('Max allowed exit: {{inside}} (currently inside)', {
                                            inside: scanResult.pass.peopleCurrentlyInside,
                                        })}
                                    </Text>
                                ) : null}

                                <TextInput
                                    style={styles.notesInput}
                                    placeholder={t('Guard notes / vehicle number (optional)...')}
                                    placeholderTextColor="#94A3B8"
                                    value={guardNotes}
                                    onChangeText={setGuardNotes}
                                />

                                <TouchableOpacity
                                    style={[
                                        styles.confirmBtn,
                                        direction === 'ENTRY'
                                            ? { backgroundColor: '#15803D' }
                                            : { backgroundColor: '#DC2626' },
                                    ]}
                                    onPress={handleConfirm}
                                    disabled={confirming}
                                >
                                    {confirming ? (
                                        <ActivityIndicator color="#FFFFFF" />
                                    ) : (
                                        <Text style={styles.confirmBtnText}>
                                            {count > 1
                                                ? t('Confirm {{direction}} ({{count}} persons)', {
                                                      direction: t(direction),
                                                      count,
                                                  })
                                                : t('Confirm {{direction}} ({{count}} person)', {
                                                      direction: t(direction),
                                                      count,
                                                  })}
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            </ScrollView>
                        ) : null}
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 14,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 12,
        elevation: 4,
    },
    heroIconWrap: {
        width: 50,
        height: 50,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 2, lineHeight: 18 },
    camHeroBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    camHeroBtnText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    modePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.26)',
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
    },
    modePillText: { fontSize: 12, fontWeight: '700', color: '#DBEAFE' },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    cardTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    cardSubtitle: { fontSize: 13, color: '#64748B', lineHeight: 18 },

    inputRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    inputWrap: {
        flex: 1,
        minWidth: 220,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 12,
        minHeight: 48,
    },
    input: {
        flex: 1,
        fontSize: 15,
        fontFamily: 'monospace',
        fontWeight: '700',
        color: '#0F172A',
        paddingVertical: 10,
    },
    verifyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingHorizontal: 22,
        minHeight: 48,
    },
    verifyBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },

    errorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        padding: 10,
    },
    errorText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#B91C1C' },

    divider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 4 },
    quickLabel: { fontSize: 11, fontWeight: '800', color: '#64748B', letterSpacing: 0.8 },
    quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    quickCard: {
        flexGrow: 1,
        flexBasis: 175,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 11,
    },
    quickIcon: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
    quickTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    quickCode: { fontSize: 11, fontFamily: 'monospace', color: '#64748B', marginTop: 1 },

    successBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#DCFCE7',
        padding: 14,
        borderRadius: 13,
        borderWidth: 1,
        borderColor: '#86EFAC',
        gap: 10,
    },
    successText: { color: '#15803D', fontWeight: '700', fontSize: 13, flex: 1 },

    camOverlayBar: {
        position: 'absolute',
        top: 48,
        left: 16,
        right: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: 'rgba(15,23,42,0.78)',
        padding: 12,
        borderRadius: 12,
    },
    camOverlayTitle: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        padding: 16,
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        maxWidth: 520,
        width: '100%',
        alignSelf: 'center',
        maxHeight: '90%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    modalTitle: { fontSize: 19, fontWeight: '800', color: '#0F172A' },
    modalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },

    passDetailsCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: 14,
    },
    passHeaderRow: { flexDirection: 'row', alignItems: 'center' },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    avatarImg: { width: 48, height: 48 },
    passName: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
    typePill: { backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
    typePillText: { fontSize: 10, fontWeight: '800', color: '#1D4ED8' },
    flatPill: { backgroundColor: '#E2E8F0', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
    flatPillText: { fontSize: 10, fontWeight: '800', color: '#334155' },

    providerInfoBox: { backgroundColor: '#FEF3C7', padding: 10, borderRadius: 10, marginTop: 10 },
    providerInfoTitle: { fontSize: 13, fontWeight: '800', color: '#92400E' },
    providerInfoText: { fontSize: 12, color: '#78350F', marginTop: 2 },
    redAlertBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 10,
        padding: 10,
        marginTop: 10,
    },
    redAlertTitle: { fontSize: 13, fontWeight: '800', color: '#991B1B' },
    redAlertDesc: { fontSize: 12, color: '#7F1D1D', marginTop: 2 },

    statsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    statBox: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        padding: 10,
        borderRadius: 10,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    statNum: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
    statLabel: { fontSize: 11, color: '#64748B', marginTop: 2 },

    sectionHeader: { fontSize: 13, fontWeight: '800', color: '#334155', marginVertical: 6 },
    directionToggle: { flexDirection: 'row', gap: 12, marginBottom: 12 },
    dirBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#F8FAFC',
    },
    dirBtnActiveEntry: { backgroundColor: '#15803D', borderColor: '#15803D' },
    dirBtnActiveExit: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
    dirBtnText: { fontSize: 14, fontWeight: '800', color: '#475569' },
    dirBtnTextActive: { color: '#FFFFFF' },

    counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, marginVertical: 10 },
    counterBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    countText: { fontSize: 24, fontWeight: '900', color: '#1E3A8A', minWidth: 36, textAlign: 'center' },
    hintText: { fontSize: 12, color: '#DC2626', textAlign: 'center', marginBottom: 8 },
    notesInput: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: '#0F172A',
        marginBottom: 14,
    },
    confirmBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
    confirmBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
