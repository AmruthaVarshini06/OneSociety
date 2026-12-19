import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Modal, Image, ActivityIndicator, Alert, Platform, Linking } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { scanPass, confirmScan, getGateScanLogs } from '../../../src/services/society-help';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber, formatLocaleTime } from '../../../src/i18n/index';

function unwrapScannedCode(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed)
        return '';
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
            const parsed = JSON.parse(trimmed);
            const candidate = parsed?.qrPayload || parsed?.token || parsed?.passCode || parsed?.code;
            if (typeof candidate === 'string' && candidate.trim()) {
                return candidate.trim();
            }
        }
        catch {
            return trimmed;
        }
    }
    return trimmed;
}

function getStatusMeta(status, t) {
    switch (status) {
        case 'VALID':
        case 'ADMITTED':
            return {
                title: t('Valid Resident / Pass Verified'),
                bg: '#F0FDF4',
                border: '#86EFAC',
                color: '#15803D',
                icon: 'shield-check',
            };
        case 'EXPIRED':
        case 'EXPIRED_EXIT_ONLY':
            return {
                title: t('Expired QR Code'),
                bg: '#FFFBEB',
                border: '#FCD34D',
                color: '#B45309',
                icon: 'clock-alert-outline',
            };
        case 'NOT_YET_VALID':
            return {
                title: t('Scheduled Time Window Not Started'),
                bg: '#FFFBEB',
                border: '#FCD34D',
                color: '#B45309',
                icon: 'calendar-clock',
            };
        case 'TAMPERED':
            return {
                title: t('Tampered or Invalid QR Code'),
                bg: '#FEF2F2',
                border: '#FCA5A5',
                color: '#B91C1C',
                icon: 'shield-alert',
            };
        case 'REUSED':
            return {
                title: t('QR Code Already Used'),
                bg: '#FEF2F2',
                border: '#FCA5A5',
                color: '#B91C1C',
                icon: 'repeat-off',
            };
        case 'REVOKED':
            return {
                title: t('Revoked Pass — Entry Denied'),
                bg: '#FEF2F2',
                border: '#FCA5A5',
                color: '#B91C1C',
                icon: 'cancel',
            };
        case 'UNKNOWN':
            return {
                title: t('Unknown Entry / Pass Not Found'),
                bg: '#FEF2F2',
                border: '#CBD5E1',
                color: '#991B1B',
                icon: 'help-circle-outline',
            };
        default:
            return {
                title: t('Invalid QR Code'),
                bg: '#FEF2F2',
                border: '#FCA5A5',
                color: '#B91C1C',
                icon: 'alert-circle-outline',
            };
    }
}

export default function GuardScanScreen() {
    const { t, i18n } = useTranslation();
    const translateKnown = (val) => (val && i18n.exists(val) ? t(val) : val);
    const [passCodeInput, setPassCodeInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [scanResult, setScanResult] = useState(null);
    const [verificationBanner, setVerificationBanner] = useState(null);
    const [modalVisible, setModalVisible] = useState(false);
    const [cameraVisible, setCameraVisible] = useState(false);
    const [scannedLock, setScannedLock] = useState(false);
    const [permission, requestPermission] = useCameraPermissions();
    const [direction, setDirection] = useState('ENTRY');
    const [count, setCount] = useState(1);
    const [guardNotes, setGuardNotes] = useState('');
    const [confirming, setConfirming] = useState(false);
    const [confirmationSummary, setConfirmationSummary] = useState(null);
    const [scanLogs, setScanLogs] = useState([]);
    const [logFilter, setLogFilter] = useState('ALL');
    const [logsLoading, setLogsLoading] = useState(false);

    const loadScanLogs = useCallback(async (filter = logFilter) => {
        try {
            setLogsLoading(true);
            const res = await getGateScanLogs(filter, 20);
            setScanLogs(res.data?.logs || []);
        }
        catch {
            setScanLogs((prev) => prev);
        }
        finally {
            setLogsLoading(false);
        }
    }, [logFilter]);

    useFocusEffect(useCallback(() => {
        loadScanLogs(logFilter);
    }, [loadScanLogs, logFilter]));

    const openCameraScanner = async () => {
        if (Platform.OS === 'web') {
            Alert.alert(t('Desktop Mode'), t('Camera QR scanning is available on mobile devices. Use manual token entry below.'));
            return;
        }
        if (!permission?.granted) {
            const res = await requestPermission();
            if (!res.granted) {
                if (res.canAskAgain === false) {
                    Alert.alert(t('Camera Permission Required'), t('Please allow camera access to scan QR passes, or use manual entry below.'), [
                        { text: t('Cancel'), style: 'cancel' },
                        { text: t('Open Settings'), onPress: () => Linking.openSettings() },
                    ]);
                }
                else {
                    Alert.alert(t('Camera Permission Required'), t('Please allow camera access to scan QR passes, or use manual entry below.'));
                }
                return;
            }
        }
        setScannedLock(false);
        setCameraVisible(true);
    };

    const handleBarCodeScanned = ({ data }) => {
        if (scannedLock)
            return;
        setScannedLock(true);
        setCameraVisible(false);
        const code = unwrapScannedCode(data);
        setPassCodeInput(code);
        handleScan(code);
    };

    const handleScan = async (codeToVerify) => {
        const code = unwrapScannedCode(codeToVerify || passCodeInput);
        if (!code) {
            Alert.alert(t('Required'), t('Please enter or scan a pass code'));
            return;
        }
        try {
            setLoading(true);
            setConfirmationSummary(null);
            setVerificationBanner(null);
            const res = await scanPass(code);
            const data = res.data;
            setScanResult(data);
            setVerificationBanner({
                status: data.verificationStatus || 'VALID',
                message: data.resident
                    ? t('Verified resident {{name}} ({{flat}}). Tap Admit to log entry.', {
                        name: data.resident.name,
                        flat: data.resident.flatCode || t('Resident'),
                    })
                    : t('Pass verified. Review details and confirm gate action.'),
                pass: data.pass,
                resident: data.resident,
            });
            setDirection(data.suggestedDirection || 'ENTRY');
            setCount(1);
            setGuardNotes('');
            setModalVisible(true);
            loadScanLogs(logFilter);
        }
        catch (err) {
            const payload = err.response?.data || {};
            const status = payload.verificationStatus || 'INVALID';
            const message = payload.error || t('Invalid QR pass code or pass not found.');
            setScanResult(null);
            setModalVisible(false);
            setVerificationBanner({
                status,
                message,
                pass: payload.pass || null,
                resident: payload.resident || null,
                alertLogged: Boolean(payload.alertLogged),
            });
            loadScanLogs(logFilter);
            Alert.alert(getStatusMeta(status, t).title, message);
        }
        finally {
            setLoading(false);
        }
    };

    const incrementCount = () => {
        if (scanResult?.isSingleUse || scanResult?.pass?.passType === 'RESIDENT_QR')
            return;
        if (direction === 'EXIT') {
            const inside = scanResult?.pass?.peopleCurrentlyInside || 0;
            if (count >= inside) {
                Alert.alert(t('Limit Reached'), t('Only {{inside}} person(s) currently recorded inside on this pass.', { inside: formatLocaleNumber(inside, i18n.language) }));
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
        if (!scanResult)
            return;
        const isResidentQr = Boolean(scanResult.isSingleUse || scanResult.pass?.passType === 'RESIDENT_QR');
        if (direction === 'EXIT' && !isResidentQr) {
            const inside = scanResult.pass.peopleCurrentlyInside || 0;
            if (count > inside) {
                Alert.alert(t('Error'), t('Exit count ({{count}}) cannot be greater than people inside ({{inside}}).', { count: formatLocaleNumber(count, i18n.language), inside: formatLocaleNumber(inside, i18n.language) }));
                return;
            }
        }
        try {
            setConfirming(true);
            const res = await confirmScan({
                passId: scanResult.pass._id,
                direction: isResidentQr ? 'ENTRY' : direction,
                count: isResidentQr ? 1 : count,
                notes: guardNotes,
            });
            setModalVisible(false);
            setPassCodeInput('');
            const p = res.data.pass;
            const summary = isResidentQr
                ? t('Resident {{name}} ({{flat}}) verified and admitted. Single-use QR retired.', {
                    name: p.ownerName,
                    flat: p.flatCode || t('Resident'),
                })
                : t('{{entered}} entered, {{exited}} exited, {{inside}} currently inside.', {
                    entered: formatLocaleNumber(p.peopleEnteredTotal, i18n.language),
                    exited: formatLocaleNumber(p.peopleExitedTotal, i18n.language),
                    inside: formatLocaleNumber(p.peopleCurrentlyInside, i18n.language),
                });
            setConfirmationSummary(isResidentQr
                ? summary
                : t('Scan Confirmed! ({{direction}} of {{count}}): {{summary}}', { direction: t(direction), count: formatLocaleNumber(count, i18n.language), summary }));
            setVerificationBanner({
                status: 'ADMITTED',
                message: summary,
                pass: p,
                resident: scanResult.resident || null,
            });
            loadScanLogs(logFilter);
            Alert.alert(t('Scan Confirmed'), summary);
        }
        catch (err) {
            const payload = err.response?.data || {};
            const errStatus = payload.verificationStatus || 'INVALID';
            const errMsg = payload.error || t('Failed to record entry/exit.');
            setModalVisible(false);
            setVerificationBanner({
                status: errStatus,
                message: errMsg,
                pass: payload.pass || scanResult.pass,
                alertLogged: Boolean(payload.alertLogged),
            });
            loadScanLogs(logFilter);
            Alert.alert(t('Confirmation Failed'), errMsg);
        }
        finally {
            setConfirming(false);
        }
    };

    const bannerMeta = verificationBanner ? getStatusMeta(verificationBanner.status, t) : null;
    const isResidentSingleUse = Boolean(scanResult?.isSingleUse || scanResult?.pass?.passType === 'RESIDENT_QR');

    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('Manual Pass Entry / Camera Scan')}</Text>
        <Text style={styles.cardSubtitle}>
          {t('Enter pass code, paste resident QR token, or scan with device camera')}
        </Text>

        {Platform.OS !== 'web' ? (<TouchableOpacity style={[styles.scanBtn, { marginBottom: 12, paddingVertical: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }]} onPress={openCameraScanner}>
            <MaterialCommunityIcons name="qrcode-scan" size={20} color="#FFFFFF"/>
            <Text style={styles.scanBtnText}>{t('Scan QR with Camera')}</Text>
          </TouchableOpacity>) : (<Text style={[styles.cardSubtitle, { color: '#2563EB', marginBottom: 8 }]}>
            {t('Desktop mode: using manual token entry fallback.')}
          </Text>)}

        <View style={styles.inputRow}>
          <TextInput style={[styles.input, passCodeInput ? styles.inputMono : null]} placeholder="RQR1.../PASS-XXXX" value={passCodeInput} onChangeText={setPassCodeInput} autoCapitalize="none" autoCorrect={false}/>
          <TouchableOpacity style={styles.scanBtn} onPress={() => handleScan()} disabled={loading}>
            {loading ? (<ActivityIndicator color="#FFFFFF" size="small"/>) : (<Text style={styles.scanBtnText}>{t('Verify')}</Text>)}
          </TouchableOpacity>
        </View>
      </View>

      {verificationBanner && bannerMeta ? (<View style={[styles.statusBanner, { backgroundColor: bannerMeta.bg, borderColor: bannerMeta.border }]}>
          <MaterialCommunityIcons name={bannerMeta.icon} size={24} color={bannerMeta.color}/>
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusBannerTitle, { color: bannerMeta.color }]}>
              {bannerMeta.title}
            </Text>
            <Text style={[styles.statusBannerMsg, { color: bannerMeta.color }]}>
              {verificationBanner.message}
            </Text>
            {verificationBanner.alertLogged ? (<Text style={styles.alertLoggedNote}>
                {t('Logged in gate security scan history')}
              </Text>) : null}
          </View>
        </View>) : null}

      {confirmationSummary ? (<View style={styles.successBox}>
          <MaterialCommunityIcons name="check-circle" size={22} color="#16A34A"/>
          <Text style={styles.successText}>{confirmationSummary}</Text>
        </View>) : null}

      <View style={styles.card}>
        <View style={styles.logHeaderRow}>
          <Text style={styles.cardTitle}>{t('Gate Scan Log & Alerts')}</Text>
          <TouchableOpacity onPress={() => loadScanLogs(logFilter)}>
            <MaterialCommunityIcons name="refresh" size={20} color="#1E3A8A"/>
          </TouchableOpacity>
        </View>
        <View style={styles.filterPillsRow}>
          {[
            { key: 'ALL', label: t('All') },
            { key: 'VALID', label: t('Admitted') },
            { key: 'DENIED', label: t('Invalid Alerts') },
        ].map((tab) => (<TouchableOpacity key={tab.key} style={[styles.filterPill, logFilter === tab.key && styles.filterPillActive]} onPress={() => {
                setLogFilter(tab.key);
                loadScanLogs(tab.key);
            }}>
              <Text style={[styles.filterPillText, logFilter === tab.key && styles.filterPillTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>))}
        </View>

        {logsLoading ? (<ActivityIndicator color="#1E3A8A" style={{ marginVertical: 12 }}/>) : scanLogs.length > 0 ? (scanLogs.map((ev, idx) => (<View key={ev._id || ev.id || idx} style={styles.logRow}>
              <View style={[styles.logIcon, ev.isDenied ? { backgroundColor: '#FEE2E2' } : ev.direction === 'ENTRY' ? { backgroundColor: '#DCFCE7' } : { backgroundColor: '#E0F2FE' }]}>
                <MaterialCommunityIcons name={ev.isDenied ? 'shield-alert' : ev.direction === 'ENTRY' ? 'arrow-down-bold' : 'arrow-up-bold'} size={16} color={ev.isDenied ? '#DC2626' : ev.direction === 'ENTRY' ? '#16A34A' : '#0284C7'}/>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.logName}>
                  {ev.visitorOrOwnerName || t('Unknown Entry')}{' '}
                  {ev.flatCode ? <Text style={styles.logFlat}>({ev.flatCode})</Text> : null}
                </Text>
                <Text style={styles.logSub}>
                  {translateKnown(ev.passType)} • {ev.passCode}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.logDir, ev.isDenied ? { color: '#DC2626' } : ev.direction === 'ENTRY' ? { color: '#16A34A' } : { color: '#0284C7' }]}>
                  {ev.isDenied ? t(ev.denialReason || 'DENIED') : translateKnown(ev.direction)}
                </Text>
                {ev.scannedAt ? (<Text style={styles.logTime}>
                    {formatLocaleTime(ev.scannedAt, { hour: '2-digit', minute: '2-digit' }, i18n.language)}
                  </Text>) : null}
              </View>
            </View>))) : (<Text style={styles.emptyLogText}>{t('No gate scan records yet')}</Text>)}
      </View>

      <Modal visible={cameraVisible} animationType="slide" onRequestClose={() => setCameraVisible(false)}>
        <View style={{ flex: 1, backgroundColor: '#000000' }}>
          <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scannedLock ? undefined : handleBarCodeScanned} onMountError={(ev) => {
                setCameraVisible(false);
                Alert.alert(t('Camera Unavailable'), ev?.message || t('Unable to start device camera. Use manual token entry below.'));
            }}/>
          <View style={{ position: 'absolute', top: 48, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(15,23,42,0.75)', padding: 12, borderRadius: 12 }}>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15, flex: 1, marginRight: 8 }}>{t('Point camera at Resident / Visitor QR Pass')}</Text>
            <TouchableOpacity onPress={() => setCameraVisible(false)}>
              <MaterialCommunityIcons name="close" size={26} color="#FFFFFF"/>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {scanResult ? (<ScrollView>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{t('Pass Verification')}</Text>
                  <TouchableOpacity onPress={() => setModalVisible(false)}>
                    <MaterialCommunityIcons name="close" size={24} color="#6B7280"/>
                  </TouchableOpacity>
                </View>

                <View style={styles.passDetailsCard}>
                  <View style={styles.passHeaderRow}>
                    <View style={styles.avatar}>
                      {scanResult.pass.servicePhotoUrl ? (<Image source={{ uri: scanResult.pass.servicePhotoUrl }} style={styles.avatarImg}/>) : (<MaterialCommunityIcons name={scanResult.pass.passType === 'FAMILY' || scanResult.pass.passType === 'RESIDENT_QR'
                    ? 'home-account'
                    : scanResult.pass.passType === 'SERVICE_PROVIDER'
                        ? 'hammer-wrench'
                        : 'account'} size={28} color="#1E3A8A"/>)}
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.passName}>
                        {scanResult.resident?.name || scanResult.pass.visitorName || scanResult.pass.ownerName}
                      </Text>
                      <Text style={styles.passTypeBadge}>
                        {isResidentSingleUse
                    ? t('Verified Resident (Single-Use QR)')
                    : (scanResult.pass.passType && i18n.exists(scanResult.pass.passType) ? t(scanResult.pass.passType) : scanResult.pass.passType.replace('_', ' '))}
                      </Text>
                      {(scanResult.resident?.flatCode || scanResult.pass.flatCode) ? (<Text style={styles.flatText}>
                          {t('Flat: {{flatCode}}', { flatCode: scanResult.resident?.flatCode || scanResult.pass.flatCode })}
                        </Text>) : null}
                    </View>
                  </View>

                  {isResidentSingleUse ? (<View style={styles.singleUseInfoBox}>
                      <MaterialCommunityIcons name="shield-lock-outline" size={18} color="#15803D"/>
                      <Text style={styles.singleUseInfoText}>
                        {t('Valid resident entry code. Admitting marks this QR as used so it cannot be reused.')}
                      </Text>
                    </View>) : null}

                  {scanResult.serviceHubDetails ? (<View style={styles.providerInfoBox}>
                      <Text style={styles.providerInfoTitle}>
                        {t('🛠️ ServiceHub Verified Provider')}
                      </Text>
                      <Text style={styles.providerInfoText}>
                        {t('Category: {{category}}', { category: translateKnown(scanResult.serviceHubDetails.category) })}
                      </Text>
                      <Text style={styles.providerInfoText}>
                        {t('Scheduled: Flat {{flat}} ({{slot}})', { flat: scanResult.serviceHubDetails.scheduledFlat, slot: scanResult.serviceHubDetails.timeSlot })}
                      </Text>
                    </View>) : null}

                  {!isResidentSingleUse ? (<View style={styles.statsRow}>
                      <View style={styles.statBox}>
                        <Text style={styles.statNum}>{formatLocaleNumber(scanResult.pass.peopleEnteredTotal, i18n.language)}</Text>
                        <Text style={styles.statLabel}>{t('Entered')}</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={styles.statNum}>{formatLocaleNumber(scanResult.pass.peopleExitedTotal, i18n.language)}</Text>
                        <Text style={styles.statLabel}>{t('Exited')}</Text>
                      </View>
                      <View style={[styles.statBox, { backgroundColor: '#EFF6FF' }]}>
                        <Text style={[styles.statNum, { color: '#1E3A8A' }]}>
                          {formatLocaleNumber(scanResult.pass.peopleCurrentlyInside, i18n.language)}
                        </Text>
                        <Text style={styles.statLabel}>{t('Inside')}</Text>
                      </View>
                    </View>) : null}
                </View>

                {!isResidentSingleUse ? (<>
                    <Text style={styles.sectionHeader}>{t('Select Direction')}</Text>
                    <View style={styles.directionToggle}>
                      <TouchableOpacity style={[
                    styles.dirBtn,
                    direction === 'ENTRY' && styles.dirBtnActiveEntry,
                ]} onPress={() => {
                    setDirection('ENTRY');
                    setCount(1);
                }}>
                        <MaterialCommunityIcons name="arrow-right-bold-circle" size={20} color={direction === 'ENTRY' ? '#FFFFFF' : '#16A34A'}/>
                        <Text style={[
                    styles.dirBtnText,
                    direction === 'ENTRY' && styles.dirBtnTextActive,
                ]}>
                          {t('ENTRY')}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity style={[
                    styles.dirBtn,
                    direction === 'EXIT' && styles.dirBtnActiveExit,
                ]} onPress={() => {
                    setDirection('EXIT');
                    setCount(1);
                }}>
                        <MaterialCommunityIcons name="arrow-left-bold-circle" size={20} color={direction === 'EXIT' ? '#FFFFFF' : '#DC2626'}/>
                        <Text style={[
                    styles.dirBtnText,
                    direction === 'EXIT' && styles.dirBtnTextActive,
                ]}>
                          {t('EXIT')}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.sectionHeader}>{t('How many people?')}</Text>
                    <View style={styles.counterRow}>
                      <TouchableOpacity style={styles.counterBtn} onPress={decrementCount} disabled={count <= 1}>
                        <MaterialCommunityIcons name="minus" size={24} color="#1E3A8A"/>
                      </TouchableOpacity>
                      <Text style={styles.countText}>{formatLocaleNumber(count, i18n.language)}</Text>
                      <TouchableOpacity style={styles.counterBtn} onPress={incrementCount}>
                        <MaterialCommunityIcons name="plus" size={24} color="#1E3A8A"/>
                      </TouchableOpacity>
                    </View>
                    {direction === 'EXIT' ? (<Text style={styles.hintText}>
                        {t('Max allowed exit: {{inside}} (currently inside)', { inside: formatLocaleNumber(scanResult.pass.peopleCurrentlyInside, i18n.language) })}
                      </Text>) : null}
                  </>) : null}

                <TextInput style={styles.notesInput} placeholder={t('Guard notes / vehicle number (optional)...')} value={guardNotes} onChangeText={setGuardNotes}/>

                <TouchableOpacity style={[
                styles.confirmBtn,
                isResidentSingleUse || direction === 'ENTRY'
                    ? { backgroundColor: '#16A34A' }
                    : { backgroundColor: '#DC2626' },
            ]} onPress={handleConfirm} disabled={confirming}>
                  {confirming ? (<ActivityIndicator color="#FFFFFF"/>) : (<Text style={styles.confirmBtnText}>
                      {isResidentSingleUse
                    ? t('Admit Verified Resident')
                    : count > 1
                        ? t('Confirm {{direction}} ({{count}} persons)', { direction: t(direction), count: formatLocaleNumber(count, i18n.language) })
                        : t('Confirm {{direction}} ({{count}} person)', { direction: t(direction), count: formatLocaleNumber(count, i18n.language) })}
                    </Text>)}
                </TouchableOpacity>
              </ScrollView>) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>);
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    cardTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    cardSubtitle: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 12 },
    inputRow: { flexDirection: 'row', gap: 10 },
    input: {
        flex: 1,
        backgroundColor: '#F1F5F9',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
        fontWeight: '700',
        color: '#0F172A',
    },
    inputMono: {
        fontFamily: 'monospace',
    },
    scanBtn: {
        backgroundColor: '#1E3A8A',
        borderRadius: 10,
        paddingHorizontal: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scanBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
    statusBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 16,
    },
    statusBannerTitle: { fontSize: 15, fontWeight: '800' },
    statusBannerMsg: { fontSize: 13, marginTop: 2, lineHeight: 18 },
    alertLoggedNote: { fontSize: 11, color: '#64748B', marginTop: 4, fontWeight: '600' },
    successBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F0FDF4',
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#BBF7D0',
        marginBottom: 16,
        gap: 8,
    },
    successText: { color: '#15803D', fontWeight: '600', fontSize: 14, flex: 1 },
    logHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    filterPillsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    filterPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF' },
    logRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    logIcon: { width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center' },
    logName: { fontSize: 14, fontWeight: '700', color: '#1E293B' },
    logFlat: { fontWeight: '600', color: '#64748B' },
    logSub: { fontSize: 11, color: '#64748B', marginTop: 1 },
    logDir: { fontSize: 12, fontWeight: '800' },
    logTime: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
    emptyLogText: { textAlign: 'center', color: '#94A3B8', paddingVertical: 14, fontSize: 13 },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 20,
        maxHeight: '90%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    modalTitle: { fontSize: 20, fontWeight: '700', color: '#1E293B' },
    passDetailsCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: 16,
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
    passName: { fontSize: 17, fontWeight: '700', color: '#1E293B' },
    passTypeBadge: {
        fontSize: 12,
        fontWeight: '600',
        color: '#1E40AF',
        textTransform: 'uppercase',
        marginTop: 2,
    },
    flatText: { fontSize: 13, color: '#475569', marginTop: 2 },
    singleUseInfoBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#DCFCE7',
        borderRadius: 8,
        padding: 10,
        marginTop: 12,
    },
    singleUseInfoText: { fontSize: 12, color: '#166534', fontWeight: '600', flex: 1 },
    providerInfoBox: {
        backgroundColor: '#FEF3C7',
        padding: 10,
        borderRadius: 8,
        marginTop: 10,
    },
    providerInfoTitle: { fontSize: 13, fontWeight: '700', color: '#92400E' },
    providerInfoText: { fontSize: 12, color: '#78350F', marginTop: 2 },
    statsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    statBox: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        padding: 10,
        borderRadius: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    statNum: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    statLabel: { fontSize: 11, color: '#64748B', marginTop: 2 },
    sectionHeader: { fontSize: 14, fontWeight: '700', color: '#334155', marginVertical: 8 },
    directionToggle: { flexDirection: 'row', gap: 12, marginBottom: 16 },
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
        backgroundColor: '#F1F5F9',
    },
    dirBtnActiveEntry: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
    dirBtnActiveExit: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
    dirBtnText: { fontSize: 15, fontWeight: '700', color: '#475569', flexShrink: 1, textAlign: 'center' },
    dirBtnTextActive: { color: '#FFFFFF' },
    counterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 20,
        marginVertical: 12,
    },
    counterBtn: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    countText: { fontSize: 26, fontWeight: '800', color: '#1E3A8A', minWidth: 40, textAlign: 'center' },
    hintText: { fontSize: 12, color: '#DC2626', textAlign: 'center', marginBottom: 10 },
    notesInput: {
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        marginBottom: 16,
    },
    confirmBtn: {
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    confirmBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', textAlign: 'center', paddingHorizontal: 8 },
});
