import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Modal, ActivityIndicator, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { resolveVisitorPhotoUrl, getVisitorRequestDetail } from '../services/society-help';
import { formatLocaleDateTime, formatLocaleNumber, translateIfKnown } from '../i18n';
import TranslatedText from './TranslatedText';

export function getVisitorStatusMeta(item, t) {
    const status = String(item?.status || 'PENDING_APPROVAL').toUpperCase();
    const stage = String(item?.escalationStage || '').toUpperCase();
    switch (status) {
        case 'PENDING_APPROVAL':
            return {
                label: t('Pending Approval'),
                bg: '#FEF3C7',
                border: '#FCD34D',
                color: '#B45309',
                accent: '#D97706',
                icon: 'clock-outline',
            };
        case 'ESCALATED':
            return {
                label: stage === 'COMMITTEE'
                    ? t('Escalated (Committee)')
                    : stage === 'SECONDARY'
                        ? t('Escalated (Family)')
                        : t('Escalated'),
                bg: '#FFEDD5',
                border: '#FDBA74',
                color: '#C2410C',
                accent: '#EA580C',
                icon: 'arrow-up-bold-circle-outline',
            };
        case 'APPROVED':
            return {
                label: t('Approved'),
                bg: '#DCFCE7',
                border: '#86EFAC',
                color: '#15803D',
                accent: '#16A34A',
                icon: 'check-circle-outline',
            };
        case 'REJECTED':
            return {
                label: t('Rejected'),
                bg: '#FEE2E2',
                border: '#FCA5A5',
                color: '#B91C1C',
                accent: '#DC2626',
                icon: 'close-circle-outline',
            };
        case 'CURRENTLY_INSIDE':
            return {
                label: t('Currently Inside'),
                bg: '#CCFBF1',
                border: '#5EEAD4',
                color: '#0F766E',
                accent: '#0D9488',
                icon: 'account-check',
            };
        case 'EXITED':
            return {
                label: t('Entry Completed'),
                bg: '#E0F2FE',
                border: '#BAE6FD',
                color: '#0369A1',
                accent: '#0284C7',
                icon: 'logout-variant',
            };
        case 'EXPIRED':
            return {
                label: t('Expired'),
                bg: '#F1F5F9',
                border: '#CBD5E1',
                color: '#475569',
                accent: '#64748B',
                icon: 'timer-off-outline',
            };
        default:
            return {
                label: status,
                bg: '#F1F5F9',
                border: '#CBD5E1',
                color: '#475569',
                accent: '#64748B',
                icon: 'information-outline',
            };
    }
}

export function VisitorRequestCard({
    item,
    showFlatBadge = true,
    onApprove,
    onReject,
    onConfirmEntry,
    onRecordExit,
    onEmergencyOverride,
    actionLoadingId,
}) {
    const { t, i18n } = useTranslation();
    const [photoModalVisible, setPhotoModalVisible] = useState(false);
    const [timelineVisible, setTimelineVisible] = useState(false);
    const [timelineLoading, setTimelineLoading] = useState(false);
    const [historyEvents, setHistoryEvents] = useState([]);

    const meta = getVisitorStatusMeta(item, t);
    const photoUri = resolveVisitorPhotoUrl(item.visitorPhotoUrl);
    const isBusy = actionLoadingId === item.id;

    const openTimeline = async () => {
        setTimelineVisible(true);
        setTimelineLoading(true);
        try {
            const res = await getVisitorRequestDetail(item.id);
            setHistoryEvents(res.data?.history || []);
        }
        catch {
            setHistoryEvents([]);
        }
        finally {
            setTimelineLoading(false);
        }
    };

    return (
        <View style={[styles.card, { borderLeftColor: meta.accent }]}>
            <View style={styles.topRow}>
                <TouchableOpacity
                    style={styles.photoBox}
                    activeOpacity={0.85}
                    onPress={() => photoUri && setPhotoModalVisible(true)}
                >
                    {photoUri ? (
                        <Image source={{ uri: photoUri }} style={styles.photoImg} />
                    ) : (
                        <MaterialCommunityIcons name="account" size={28} color="#1E3A8A" />
                    )}
                </TouchableOpacity>

                <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                        <TranslatedText style={styles.visitorName} numberOfLines={1}>{item.visitorName}</TranslatedText>
                        {showFlatBadge ? (
                            <View style={styles.flatBadge}>
                                <Text style={styles.flatBadgeText}>{t('Flat')} {item.flatCode}</Text>
                            </View>
                        ) : null}
                    </View>
                    <Text style={styles.subLine}>
                        {item.visitorPhone} • {formatLocaleNumber(item.peopleCount || 1, i18n.language)} {(item.peopleCount || 1) > 1 ? t('Visitors') : t('Visitor')}
                    </Text>
                    <Text style={styles.codeLine}>{item.requestCode}</Text>
                </View>

                <View style={[styles.statusBadge, { backgroundColor: meta.bg, borderColor: meta.border }]}>
                    <MaterialCommunityIcons name={meta.icon} size={13} color={meta.color} />
                    <Text style={[styles.statusText, { color: meta.color }]}>{meta.label}</Text>
                </View>
            </View>

            <View style={styles.detailsBox}>
                <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="clipboard-text-outline" size={15} color="#64748B" />
                    <Text style={styles.detailLabel}>{t('Purpose:')}</Text>
                    <TranslatedText style={styles.detailValue}>{item.purpose}</TranslatedText>
                </View>

                <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="shield-account-outline" size={15} color="#64748B" />
                    <Text style={styles.detailLabel}>{t('Guard:')}</Text>
                    <TranslatedText style={styles.detailValue}>{item.guardName}</TranslatedText>
                </View>

                <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="clock-outline" size={15} color="#64748B" />
                    <Text style={styles.detailLabel}>{t('Requested:')}</Text>
                    <Text style={styles.detailValue}>
                        {formatLocaleDateTime(item.requestSubmittedAt, undefined, i18n.language)}
                    </Text>
                </View>

                {item.decisionByName ? (
                    <View style={styles.detailRow}>
                        <MaterialCommunityIcons name="account-check-outline" size={15} color="#15803D" />
                        <Text style={styles.detailLabel}>{t('Decision by:')}</Text>
                        <Text style={styles.detailValue}>
                            <TranslatedText style={styles.detailValue}>{item.decisionByName}</TranslatedText> ({t(item.decisionByRole || 'Resident')})
                            {item.decisionAt ? ` • ${formatLocaleDateTime(item.decisionAt, undefined, i18n.language)}` : ''}
                        </Text>
                    </View>
                ) : null}

                {item.entryConfirmedAt ? (
                    <View style={styles.detailRow}>
                        <MaterialCommunityIcons name="login" size={15} color="#0F766E" />
                        <Text style={styles.detailLabel}>{t('Entry Time:')}</Text>
                        <Text style={styles.detailValue}>
                            {formatLocaleDateTime(item.entryConfirmedAt, undefined, i18n.language)}
                        </Text>
                    </View>
                ) : null}

                {item.exitConfirmedAt ? (
                    <View style={styles.detailRow}>
                        <MaterialCommunityIcons name="logout" size={15} color="#0369A1" />
                        <Text style={styles.detailLabel}>{t('Exit Time:')}</Text>
                        <Text style={styles.detailValue}>
                            {formatLocaleDateTime(item.exitConfirmedAt, undefined, i18n.language)}
                        </Text>
                    </View>
                ) : null}

                {item.isEmergencyOverride ? (
                    <View style={styles.overrideBanner}>
                        <MaterialCommunityIcons name="alert-decagram" size={15} color="#B91C1C" />
                        <Text style={styles.overrideText}>
                            {t('Emergency Override:')} <TranslatedText style={styles.overrideText}>{item.overrideReason}</TranslatedText>
                        </Text>
                    </View>
                ) : null}

                {item.decisionNotes ? (
                    <Text style={styles.notesLine}>{t('Note:')} <TranslatedText style={styles.notesLine}>{item.decisionNotes}</TranslatedText></Text>
                ) : null}
            </View>

            <View style={styles.actionsRow}>
                <TouchableOpacity style={styles.timelineBtn} onPress={openTimeline}>
                    <MaterialCommunityIcons name="history" size={15} color="#1E3A8A" />
                    <Text style={styles.timelineBtnText}>{t('Timeline')}</Text>
                </TouchableOpacity>

                {onReject ? (
                    <TouchableOpacity style={styles.rejectBtn} onPress={() => onReject(item)} disabled={isBusy}>
                        {isBusy ? <ActivityIndicator size="small" color="#DC2626" /> : (
                            <>
                                <MaterialCommunityIcons name="close-circle-outline" size={16} color="#DC2626" />
                                <Text style={styles.rejectBtnText}>{t('Reject')}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                ) : null}

                {onApprove ? (
                    <TouchableOpacity style={styles.approveBtn} onPress={() => onApprove(item)} disabled={isBusy}>
                        {isBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
                            <>
                                <MaterialCommunityIcons name="check-circle-outline" size={16} color="#FFFFFF" />
                                <Text style={styles.approveBtnText}>{t('Approve')}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                ) : null}

                {onConfirmEntry ? (
                    <TouchableOpacity style={styles.entryBtn} onPress={() => onConfirmEntry(item)} disabled={isBusy}>
                        {isBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
                            <>
                                <MaterialCommunityIcons name="login" size={16} color="#FFFFFF" />
                                <Text style={styles.approveBtnText}>{t('Confirm Entry')}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                ) : null}

                {onRecordExit ? (
                    <TouchableOpacity style={styles.exitBtn} onPress={() => onRecordExit(item)} disabled={isBusy}>
                        {isBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
                            <>
                                <MaterialCommunityIcons name="logout" size={16} color="#FFFFFF" />
                                <Text style={styles.approveBtnText}>{t('Record Exit')}</Text>
                            </>
                        )}
                    </TouchableOpacity>
                ) : null}

                {onEmergencyOverride ? (
                    <TouchableOpacity style={styles.overrideBtn} onPress={() => onEmergencyOverride(item)} disabled={isBusy}>
                        <MaterialCommunityIcons name="shield-alert-outline" size={15} color="#B91C1C" />
                        <Text style={styles.overrideBtnText}>{t('Override')}</Text>
                    </TouchableOpacity>
                ) : null}
            </View>

            <Modal visible={photoModalVisible} transparent animationType="fade" onRequestClose={() => setPhotoModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.photoModalCard}>
                        <View style={styles.modalHeader}>
                            <TranslatedText style={styles.modalTitle}>{item.visitorName}</TranslatedText>
                            <TouchableOpacity onPress={() => setPhotoModalVisible(false)}>
                                <MaterialCommunityIcons name="close" size={24} color="#475569" />
                            </TouchableOpacity>
                        </View>
                        {photoUri ? (
                            <Image source={{ uri: photoUri }} style={styles.fullPhoto} resizeMode="contain" />
                        ) : null}
                        <Text style={styles.photoCaption}>
                            {t('Flat')} {item.flatCode} • <TranslatedText style={styles.photoCaption}>{item.purpose}</TranslatedText>
                        </Text>
                    </View>
                </View>
            </Modal>

            <Modal visible={timelineVisible} transparent animationType="slide" onRequestClose={() => setTimelineVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.timelineModalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{t('Approval & Escalation Timeline')}</Text>
                            <TouchableOpacity onPress={() => setTimelineVisible(false)}>
                                <MaterialCommunityIcons name="close" size={24} color="#475569" />
                            </TouchableOpacity>
                        </View>
                        {timelineLoading ? (
                            <ActivityIndicator size="large" color="#1E3A8A" style={{ marginVertical: 24 }} />
                        ) : (
                            <ScrollView style={{ maxHeight: 380 }}>
                                {historyEvents.length === 0 ? (
                                    <Text style={styles.emptyHistoryText}>{t('No history events recorded.')}</Text>
                                ) : (
                                    historyEvents.map((ev) => (
                                        <View key={ev.id} style={styles.historyItem}>
                                            <View style={styles.historyDot} />
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.historyType}>{translateIfKnown(ev.eventType, t(ev.eventType.replace(/_/g, ' ')))}</Text>
                                                <TranslatedText style={styles.historyNotes}>{ev.notes || '-'}</TranslatedText>
                                                <Text style={styles.historyMeta}>
                                                    {ev.actorName ? <TranslatedText>{`${ev.actorName} • `}</TranslatedText> : null}
                                                    {formatLocaleDateTime(ev.createdAt, undefined, i18n.language)}
                                                </Text>
                                            </View>
                                        </View>
                                    ))
                                )}
                            </ScrollView>
                        )}
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        marginBottom: 12,
        gap: 10,
    },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    photoBox: {
        width: 58,
        height: 58,
        borderRadius: 14,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    photoImg: { width: 58, height: 58 },
    nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    visitorName: { fontSize: 16, fontWeight: '800', color: '#0F172A', flexShrink: 1 },
    flatBadge: {
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    flatBadgeText: { fontSize: 11, fontWeight: '800', color: '#1E40AF' },
    subLine: { fontSize: 12.5, color: '#475569', fontWeight: '600', marginTop: 2 },
    codeLine: { fontSize: 11, color: '#64748B', fontFamily: 'monospace', marginTop: 1 },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
    },
    statusText: { fontSize: 11, fontWeight: '800' },
    detailsBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 10,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        gap: 5,
    },
    detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    detailLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    detailValue: { fontSize: 12.5, color: '#0F172A', flex: 1 },
    overrideBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FEF2F2',
        padding: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#FECACA',
        marginTop: 4,
    },
    overrideText: { fontSize: 12, fontWeight: '700', color: '#991B1B', flex: 1 },
    notesLine: { fontSize: 12, color: '#334155', fontStyle: 'italic', marginTop: 2 },
    actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    timelineBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,
    },
    timelineBtnText: { fontSize: 12.5, fontWeight: '700', color: '#1E3A8A' },
    rejectBtn: {
        flex: 1,
        minWidth: 100,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 10,
    },
    rejectBtnText: { fontSize: 13, fontWeight: '800', color: '#DC2626' },
    approveBtn: {
        flex: 1,
        minWidth: 110,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: '#15803D',
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 10,
    },
    entryBtn: {
        flex: 1,
        minWidth: 130,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: '#0F766E',
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 10,
    },
    exitBtn: {
        flex: 1,
        minWidth: 130,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: '#0369A1',
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 10,
    },
    overrideBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FCA5A5',
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderRadius: 10,
    },
    overrideBtnText: { fontSize: 12, fontWeight: '800', color: '#B91C1C' },
    approveBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.6)',
        justifyContent: 'center',
        padding: 16,
    },
    photoModalCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 16,
        maxWidth: 460,
        width: '100%',
        alignSelf: 'center',
    },
    timelineModalCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 18,
        maxWidth: 500,
        width: '100%',
        alignSelf: 'center',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    fullPhoto: { width: '100%', height: 320, borderRadius: 12, backgroundColor: '#F8FAFC' },
    photoCaption: { textAlign: 'center', color: '#475569', fontSize: 13, fontWeight: '600', marginTop: 10 },
    emptyHistoryText: { textAlign: 'center', color: '#64748B', paddingVertical: 20 },
    historyItem: {
        flexDirection: 'row',
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    historyDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#1E3A8A',
        marginTop: 5,
    },
    historyType: { fontSize: 13, fontWeight: '800', color: '#1E293B' },
    historyNotes: { fontSize: 12.5, color: '#475569', marginTop: 2 },
    historyMeta: { fontSize: 11, color: '#64748B', marginTop: 3 },
});
