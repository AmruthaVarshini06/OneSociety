import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
    recordHandover,
    getCurrentlyInside,
    getSecurityGuards,
    getHandovers,
    markHandoverRead,
} from '../../../src/services/society-help';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../src/store/auth';
import TranslatedText from '../../../src/components/TranslatedText';
import { getSocket } from '../../../src/services/socket';
import { formatLocaleNumber, formatLocaleDate, formatLocaleTime } from '../../../src/i18n/index';
import { validateTextField, extractApiError } from '../../../src/utils/validation';

const QUICK_NOTES = [
    'Keys handed over, gate register updated, all clear.',
    'Pending parcel deliveries at gate desk — please verify.',
    'Main gate & visitor passes verified. No pending issues.',
];

export default function ShiftHandoverScreen() {
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const { from } = useLocalSearchParams();
    const backTarget = Array.isArray(from) ? from[0] : from;

    const [notes, setNotes] = useState('');
    const [guards, setGuards] = useState([]);
    const [guardsLoading, setGuardsLoading] = useState(true);
    const [guardsError, setGuardsError] = useState(false);
    const [selectedGuardId, setSelectedGuardId] = useState('');
    const [activeInside, setActiveInside] = useState(0);
    const [loading, setLoading] = useState(false);
    const [inbox, setInbox] = useState([]);
    const [sent, setSent] = useState([]);
    const [handoversLoading, setHandoversLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [markingId, setMarkingId] = useState(null);
    const [feedback, setFeedback] = useState({ type: '', text: '' });

    const loadHandovers = useCallback(async () => {
        try {
            const res = await getHandovers();
            setInbox(Array.isArray(res.data?.inbox) ? res.data.inbox : []);
            setSent(Array.isArray(res.data?.sent) ? res.data.sent : []);
        } catch {
        } finally {
            setHandoversLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        getCurrentlyInside()
            .then((res) => {
                setActiveInside((res.data.totalInsideManual || 0) + (res.data.totalInsidePasses || 0));
            })
            .catch(() => {});

        getSecurityGuards()
            .then((res) => {
                const list = Array.isArray(res.data) ? res.data : [];
                const incomingGuards = list.filter((g) => g.id !== user?.userId);
                setGuards(incomingGuards);
                setGuardsError(false);
            })
            .catch(() => {
                setGuards([]);
                setGuardsError(true);
            })
            .finally(() => {
                setGuardsLoading(false);
            });
    }, [user?.userId]);

    useFocusEffect(
        useCallback(() => {
            loadHandovers();
        }, [loadHandovers])
    );

    useEffect(() => {
        let socket;
        const onIncoming = () => {
            loadHandovers();
        };
        try {
            socket = getSocket();
            socket.on('guard:handover:new', onIncoming);
            socket.on('notification:new', onIncoming);
        } catch {
        }
        return () => {
            if (socket) {
                socket.off('guard:handover:new', onIncoming);
                socket.off('notification:new', onIncoming);
            }
        };
    }, [loadHandovers]);

    const handleMarkRead = async (handoverId) => {
        try {
            setMarkingId(handoverId);
            const res = await markHandoverRead(handoverId);
            setInbox((prev) => prev.map((item) => (item.id === handoverId ? { ...item, ...res.data, isRead: true } : item)));
            queryClient.invalidateQueries({ queryKey: ['guard-handovers'] });
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
        } catch {
            const msg = t('Failed to mark handover message as read.');
            setFeedback({ type: 'error', text: msg });
            if (Platform.OS !== 'web') Alert.alert(t('Error'), msg);
        } finally {
            setMarkingId(null);
        }
    };

    const selectedGuard = guards.find((g) => g.id === selectedGuardId) || null;
    const selectedGuardLabel = selectedGuard
        ? (selectedGuard.fullName || selectedGuard.username)
        : '';

    const handleSubmit = async () => {
        setFeedback({ type: '', text: '' });
        const notesErr = validateTextField(notes, { required: true, label: 'Handover notes', min: 3, max: 1500 });
        if (notesErr) {
            const msg = t(notesErr);
            setFeedback({ type: 'error', text: msg });
            if (Platform.OS !== 'web') Alert.alert(t('Invalid Handover Notes'), msg);
            return;
        }
        try {
            setLoading(true);
            await recordHandover({
                notes: notes.trim(),
                toGuardId: selectedGuardId || undefined,
            });
            const okMsg = selectedGuardLabel
                ? t('Shift handover sent to {{name}} with {{count}} persons inside.', {
                      name: selectedGuardLabel,
                      count: formatLocaleNumber(activeInside, i18n.language),
                  })
                : t('Shift handover logged. Carried over {{count}} active people inside count.', {
                      count: formatLocaleNumber(activeInside, i18n.language),
                  });
            setNotes('');
            setSelectedGuardId('');
            setFeedback({ type: 'success', text: okMsg });
            await loadHandovers();
            queryClient.invalidateQueries({ queryKey: ['guard-handovers'] });
            if (Platform.OS !== 'web') {
                Alert.alert(t('Handover Completed'), okMsg);
                if (typeof backTarget === 'string' && backTarget.startsWith('/(app)/')) {
                    router.navigate(backTarget);
                } else if (router.canGoBack()) {
                    router.back();
                } else {
                    router.replace('/(app)/home');
                }
            }
        } catch (err) {
            const { message } = extractApiError(err, t('Failed to record shift handover.'));
            setFeedback({ type: 'error', text: message });
            if (Platform.OS !== 'web') Alert.alert(t('Error'), message);
        } finally {
            setLoading(false);
        }
    };

    const unreadCount = inbox.filter((m) => !m.isRead).length;

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                        setRefreshing(true);
                        loadHandovers();
                    }}
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.heroEyebrow}>{t('GATE SECURITY • SHIFT HANDOVER')}</Text>
                            <Text style={styles.heroTitle}>{t('Guard Shift Handover')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Select the incoming guard below and log shift notes to transfer gate custody.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.refreshBtn}
                            activeOpacity={0.85}
                            onPress={() => {
                                setRefreshing(true);
                                loadHandovers();
                            }}
                        >
                            <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.kpiRow}>
                        <View style={styles.kpiTile}>
                            <MaterialCommunityIcons name="account-group-outline" size={18} color="#93C5FD" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.kpiVal}>{formatLocaleNumber(activeInside, i18n.language)}</Text>
                                <Text style={styles.kpiLbl}>{t('Persons Currently Inside')}</Text>
                            </View>
                        </View>
                        <View style={styles.kpiTile}>
                            <MaterialCommunityIcons name="shield-account-outline" size={18} color="#86EFAC" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.kpiVal}>{guards.length}</Text>
                                <Text style={styles.kpiLbl}>{t('Available Guards')}</Text>
                            </View>
                        </View>
                        <View style={styles.kpiTile}>
                            <MaterialCommunityIcons name="inbox-arrow-down-outline" size={18} color="#FDE68A" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.kpiVal}>{unreadCount}</Text>
                                <Text style={styles.kpiLbl}>{t('Unread Handovers')}</Text>
                            </View>
                        </View>
                    </View>
                </View>

                {feedback.text ? (
                    <View
                        style={[
                            styles.feedbackBanner,
                            feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                        ]}
                    >
                        <MaterialCommunityIcons
                            name={feedback.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'}
                            size={18}
                            color={feedback.type === 'error' ? '#B91C1C' : '#15803D'}
                        />
                        <Text
                            style={[
                                styles.feedbackText,
                                { color: feedback.type === 'error' ? '#B91C1C' : '#15803D' },
                            ]}
                        >
                            {feedback.text}
                        </Text>
                    </View>
                ) : null}

                <View style={styles.formCard}>
                    <View style={styles.cardHeaderRow}>
                        <View style={[styles.iconCircle, { backgroundColor: '#EFF6FF' }]}>
                            <MaterialCommunityIcons name="shield-account" size={20} color="#1E3A8A" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.cardTitle}>{t('1. Select Incoming Security Guard')}</Text>
                            <Text style={styles.cardSub}>
                                {t('Tap a guard button below to route this shift handover directly to them.')}
                            </Text>
                        </View>
                        {selectedGuardId ? (
                            <TouchableOpacity
                                style={styles.clearBtn}
                                onPress={() => setSelectedGuardId('')}
                            >
                                <Text style={styles.clearBtnText}>{t('Clear')}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    {guardsLoading ? (
                        <View style={styles.statusBox}>
                            <ActivityIndicator size="small" color="#1E3A8A" />
                            <Text style={styles.statusText}>{t('Loading available guards...')}</Text>
                        </View>
                    ) : guardsError ? (
                        <View style={styles.emptyBox}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B45309" />
                            <Text style={styles.emptyBoxText}>{t('Unable to load security guards. Please refresh.')}</Text>
                        </View>
                    ) : guards.length === 0 ? (
                        <View style={styles.emptyBox}>
                            <MaterialCommunityIcons name="account-off-outline" size={18} color="#64748B" />
                            <Text style={styles.emptyBoxText}>{t('No other security guards found in this society.')}</Text>
                        </View>
                    ) : (
                        <View style={styles.guardsGrid} testID="guard-buttons-list">
                            {guards.map((g) => {
                                const isSelected = g.id === selectedGuardId;
                                const displayName = g.fullName || g.username;
                                return (
                                    <TouchableOpacity
                                        key={g.id}
                                        style={[styles.guardBtnCard, isSelected && styles.guardBtnCardSelected]}
                                        activeOpacity={0.85}
                                        onPress={() => setSelectedGuardId(isSelected ? '' : g.id)}
                                        accessibilityRole="button"
                                        testID={`guard-option-${g.username}`}
                                    >
                                        <View style={[styles.guardAvatar, isSelected && styles.guardAvatarSelected]}>
                                            <MaterialCommunityIcons
                                                name="shield-account"
                                                size={19}
                                                color={isSelected ? '#FFFFFF' : '#1E3A8A'}
                                            />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.guardBtnName, isSelected && styles.guardBtnNameSelected]} numberOfLines={1}>
                                                {displayName}
                                            </Text>
                                            <Text style={[styles.guardBtnMeta, isSelected && styles.guardBtnMetaSelected]} numberOfLines={1}>
                                                @{g.username}{g.phone ? ` • ${g.phone}` : ''}
                                            </Text>
                                        </View>
                                        <MaterialCommunityIcons
                                            name={isSelected ? 'check-circle' : 'chevron-right'}
                                            size={20}
                                            color={isSelected ? '#FFFFFF' : '#94A3B8'}
                                        />
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}

                    <View style={styles.notesBlock}>
                        <Text style={styles.label}>{t('2. Handover Shift Notes *')}</Text>
                        <View style={styles.quickPresetsRow}>
                            {QUICK_NOTES.map((preset, idx) => (
                                <TouchableOpacity
                                    key={idx}
                                    style={styles.presetChip}
                                    activeOpacity={0.8}
                                    onPress={() => setNotes(preset)}
                                >
                                    <MaterialCommunityIcons name="lightning-bolt-outline" size={13} color="#1E40AF" />
                                    <Text style={styles.presetChipText} numberOfLines={1}>
                                        {preset}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TextInput
                            style={[styles.input, { height: 96, textAlignVertical: 'top' }]}
                            placeholder={t('Keys handed over, parcel count at desk, pending visitor exits, equipment status...')}
                            placeholderTextColor="#94A3B8"
                            multiline
                            value={notes}
                            onChangeText={setNotes}
                        />
                    </View>

                    <TouchableOpacity
                        style={[styles.submitBtn, loading && { opacity: 0.7 }]}
                        activeOpacity={0.85}
                        onPress={handleSubmit}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <>
                                <MaterialCommunityIcons name="transfer" size={18} color="#FFFFFF" />
                                <Text style={styles.submitBtnText}>
                                    {selectedGuardLabel
                                        ? `${t('Handover Shift to')} ${selectedGuardLabel}`
                                        : t('Submit Shift Handover')}
                                </Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>

                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <MaterialCommunityIcons name="inbox-arrow-down-outline" size={19} color="#1E3A8A" />
                        <Text style={styles.sectionHeaderTitle}>{t('Incoming Shift Messages')}</Text>
                    </View>
                    {handoversLoading ? (
                        <View style={styles.statusBox}>
                            <ActivityIndicator size="small" color="#1E3A8A" />
                            <Text style={styles.statusText}>{t('Loading shift messages...')}</Text>
                        </View>
                    ) : inbox.length === 0 ? (
                        <View style={styles.emptyInboxCard}>
                            <Text style={styles.emptyInboxText}>{t('No shift handover messages received yet.')}</Text>
                        </View>
                    ) : (
                        inbox.map((item) => (
                            <View key={item.id} style={[styles.msgCard, !item.isRead && styles.msgCardUnread]}>
                                <View style={styles.msgTopRow}>
                                    <TranslatedText style={styles.msgSender}>{item.fromGuardName}</TranslatedText>
                                    <View style={[styles.msgStatusBadge, !item.isRead ? styles.msgUnreadBadge : styles.msgReadBadge]}>
                                        <Text style={[styles.msgStatusText, !item.isRead ? styles.msgUnreadText : styles.msgReadText]}>
                                            {!item.isRead ? t('New') : t('Read')}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.msgMeta}>
                                    {formatLocaleDate(item.createdAt || item.handoverTime, { month: 'short', day: 'numeric' }, i18n.language)} •{' '}
                                    {formatLocaleTime(item.createdAt || item.handoverTime, { hour: '2-digit', minute: '2-digit' }, i18n.language)} •{' '}
                                    {t('{{count}} inside', { count: formatLocaleNumber(item.activeInsideCount || 0, i18n.language) })}
                                </Text>
                                <TranslatedText style={styles.msgNotes}>{item.notes}</TranslatedText>
                                {!item.isRead ? (
                                    <TouchableOpacity
                                        style={styles.ackBtn}
                                        disabled={markingId === item.id}
                                        onPress={() => handleMarkRead(item.id)}
                                    >
                                        <MaterialCommunityIcons name="check-circle-outline" size={16} color="#1E3A8A" />
                                        <Text style={styles.ackBtnText}>
                                            {markingId === item.id ? t('Updating...') : t('Mark as Read')}
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        ))
                    )}
                </View>

                {sent.length > 0 ? (
                    <View style={styles.sectionCard}>
                        <View style={styles.sectionHeaderRow}>
                            <MaterialCommunityIcons name="send-check-outline" size={19} color="#475569" />
                            <Text style={[styles.sectionHeaderTitle, { color: '#334155' }]}>{t('Sent Handovers')}</Text>
                        </View>
                        {sent.map((item) => (
                            <View key={item.id} style={styles.msgCard}>
                                <View style={styles.msgTopRow}>
                                    <Text style={styles.msgSender}>{t('To:')} {item.toGuardName ? <TranslatedText style={styles.msgSender}>{item.toGuardName}</TranslatedText> : t('Next Shift')}</Text>
                                    <View style={[styles.msgStatusBadge, item.isRead ? styles.msgReadBadge : styles.msgPendingBadge]}>
                                        <Text style={[styles.msgStatusText, item.isRead ? styles.msgReadText : styles.msgPendingText]}>
                                            {item.isRead ? t('Read') : t('Delivered')}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.msgMeta}>
                                    {formatLocaleDate(item.createdAt || item.handoverTime, { month: 'short', day: 'numeric' }, i18n.language)} •{' '}
                                    {formatLocaleTime(item.createdAt || item.handoverTime, { hour: '2-digit', minute: '2-digit' }, i18n.language)} •{' '}
                                    {t('{{count}} inside', { count: formatLocaleNumber(item.activeInsideCount || 0, i18n.language) })}
                                </Text>
                                <TranslatedText style={styles.msgNotes}>{item.notes}</TranslatedText>
                            </View>
                        ))}
                    </View>
                ) : null}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 14,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: '#BFDBFE' },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 13, color: '#DBEAFE', lineHeight: 19, marginTop: 4 },
    refreshBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 150,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    kpiVal: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11.5, color: '#DBEAFE', fontWeight: '600' },
    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
    },
    feedbackSuccess: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    feedbackError: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '700' },
    formCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconCircle: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    cardSub: { fontSize: 12.5, color: '#64748B', marginTop: 1 },
    clearBtn: {
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    clearBtnText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    guardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    guardBtnCard: {
        flexGrow: 1,
        flexBasis: 240,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        borderRadius: 14,
        padding: 12,
    },
    guardBtnCardSelected: {
        backgroundColor: '#1E3A8A',
        borderColor: '#1E3A8A',
    },
    guardAvatar: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: '#DBEAFE',
        alignItems: 'center',
        justifyContent: 'center',
    },
    guardAvatarSelected: {
        backgroundColor: 'rgba(255,255,255,0.2)',
    },
    guardBtnName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    guardBtnNameSelected: { color: '#FFFFFF' },
    guardBtnMeta: { fontSize: 12, color: '#64748B', marginTop: 1 },
    guardBtnMetaSelected: { color: '#DBEAFE' },
    notesBlock: { gap: 8, paddingTop: 4 },
    label: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
    quickPresetsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    presetChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 6,
        maxWidth: '100%',
    },
    presetChipText: { fontSize: 11.5, fontWeight: '700', color: '#1E40AF', flexShrink: 1 },
    input: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 14.5,
        color: '#0F172A',
    },
    statusBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    statusText: { fontSize: 13.5, color: '#475569' },
    emptyBox: {
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    emptyBoxText: { flex: 1, fontSize: 13, color: '#475569', fontWeight: '600' },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 14,
        marginTop: 2,
    },
    submitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionHeaderTitle: { fontSize: 15.5, fontWeight: '800', color: '#1E3A8A' },
    emptyInboxCard: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 14,
    },
    emptyInboxText: { fontSize: 13.5, color: '#64748B' },
    msgCard: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 14,
    },
    msgCardUnread: { borderColor: '#3B82F6', backgroundColor: '#EFF6FF' },
    msgTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    msgSender: { fontSize: 14, fontWeight: '800', color: '#0F172A', flex: 1 },
    msgStatusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    msgUnreadBadge: { backgroundColor: '#1D4ED8' },
    msgReadBadge: { backgroundColor: '#DCFCE7' },
    msgPendingBadge: { backgroundColor: '#FEF3C7' },
    msgStatusText: { fontSize: 11, fontWeight: '800' },
    msgUnreadText: { color: '#FFFFFF' },
    msgReadText: { color: '#166534' },
    msgPendingText: { color: '#92400E' },
    msgMeta: { fontSize: 12, color: '#64748B', marginTop: 4 },
    msgNotes: { fontSize: 13.5, color: '#1E293B', marginTop: 8, lineHeight: 20 },
    ackBtn: {
        marginTop: 10,
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#93C5FD',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    ackBtnText: { fontSize: 12.5, fontWeight: '700', color: '#1E3A8A' },
});
