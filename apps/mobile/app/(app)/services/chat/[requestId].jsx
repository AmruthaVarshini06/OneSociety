import React, { useState, useRef, useEffect } from 'react';
import {
    StyleSheet,
    View,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Alert,
    Modal,
    TouchableOpacity,
    ScrollView,
} from 'react-native';
import { Text, Button, TextInput, IconButton, Avatar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getMessages,
    sendMessage,
    sendPriceOffer,
    respondToPriceOffer,
} from '../../../../src/services/service-hub-chat';
import { getRequest } from '../../../../src/services/service-hub-requests';
import { getSocket, joinRoom, leaveRoom } from '../../../../src/services/socket';
import { translateText } from '../../../../src/services/translate';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import {
    formatLocaleTime,
    translateServiceCategory,
    translateServiceOption,
} from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';

const VOICE_LANGS = [
    { code: 'en', label: 'EN', speechLang: 'en-IN' },
    { code: 'hi', label: 'हिन्दी', speechLang: 'hi-IN' },
    { code: 'te', label: 'తెలుగు', speechLang: 'te-IN' },
];

const BILLING_UNITS = [
    { value: 'HOURLY', label: '/hr' },
    { value: 'DAILY', label: '/day' },
    { value: 'MONTHLY', label: '/mo' },
    { value: 'FIXED', label: 'Job' },
];

const PAYMENT_WINDOWS = [
    { value: 'SAME_DAY_HOURS', label: 'Same Day' },
    { value: 'DAYS_AFTER_JOB', label: '+2 Days' },
    { value: 'MONTHLY_DATE_RANGE', label: '1-5th' },
];

const OFFER_STATUS_META = {
    PENDING: { bg: '#FEF3C7', text: '#B45309', label: 'Pending' },
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D', label: 'Accepted' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C', label: 'Declined' },
};

export default function ServiceChatScreen() {
    const { t, i18n } = useTranslation();
    const { requestId } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const currentUser = useAuthStore((s) => s.user);
    const [text, setText] = useState('');
    const [voiceLang, setVoiceLang] = useState(() => {
        const cur = String(i18n.language || 'en').slice(0, 2).toLowerCase();
        return ['en', 'hi', 'te'].includes(cur) ? cur : 'en';
    });
    const [isListening, setIsListening] = useState(false);
    const recognitionRef = useRef(null);
    const [offerDialogVisible, setOfferDialogVisible] = useState(false);
    const [offerAmountRs, setOfferAmountRs] = useState('500');
    const [billingUnit, setBillingUnit] = useState('FIXED');
    const [paymentWindowType, setPaymentWindowType] = useState('SAME_DAY_HOURS');
    const [sameDayFrom, setSameDayFrom] = useState('12:00');
    const [sameDayTo, setSameDayTo] = useState('13:00');
    const [noticePeriod, setNoticePeriod] = useState('7');
    const flatListRef = useRef(null);

    const { data: request } = useQuery({
        queryKey: ['service-request', requestId],
        queryFn: async () => {
            const res = await getRequest(requestId);
            return res.data;
        },
        enabled: !!requestId,
    });

    const { data: messages = [], refetch } = useQuery({
        queryKey: ['service-chat', requestId],
        queryFn: async () => {
            const res = await getMessages(requestId);
            return res.data ?? [];
        },
        enabled: !!requestId,
        refetchInterval: 5000,
    });

    useEffect(() => {
        if (!requestId) return undefined;
        try {
            const room = `chat:${requestId}`;
            joinRoom(room);
            const s = getSocket();
            const onNewMsg = (msg) => {
                if (msg?.requestId?.toString() === String(requestId)) {
                    refetch();
                }
            };
            s.on('service:chat:message', onNewMsg);
            return () => {
                s.off('service:chat:message', onNewMsg);
                leaveRoom(room);
            };
        } catch {
            return undefined;
        }
    }, [requestId, refetch]);

    const sendMsgMutation = useMutation({
        mutationFn: async () => {
            if (!text.trim()) return;
            return sendMessage(requestId, text.trim());
        },
        onSuccess: () => {
            setText('');
            refetch();
        },
        onError: (err) => {
            const msg = err.response?.data?.message || err.message || t('Could not send message');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Message Failed'), msg);
        },
    });

    const sendOfferMutation = useMutation({
        mutationFn: async () => {
            const amountPaise = Math.round((parseFloat(offerAmountRs) || 0) * 100);
            const paymentWindow = { type: paymentWindowType };
            if (paymentWindowType === 'SAME_DAY_HOURS') {
                paymentWindow.sameDayHours = { from: sameDayFrom, to: sameDayTo };
            } else if (paymentWindowType === 'DAYS_AFTER_JOB') {
                paymentWindow.daysAfterJob = 2;
            } else {
                paymentWindow.monthlyDateRange = { fromDay: 1, toDay: 5 };
            }
            return sendPriceOffer(requestId, {
                amountPaise,
                billingUnit,
                paymentWindow,
                noticePeriodDays: parseInt(noticePeriod, 10) || 7,
            });
        },
        onSuccess: () => {
            setOfferDialogVisible(false);
            refetch();
        },
    });

    const respondOfferMutation = useMutation({
        mutationFn: async ({ offerId, action }) => {
            return respondToPriceOffer(requestId, offerId, action);
        },
        onSuccess: (_, vars) => {
            refetch();
            queryClient.invalidateQueries({ queryKey: ['service-request', requestId] });
            if (vars.action === 'ACCEPT' && Platform.OS !== 'web') {
                Alert.alert(
                    t('Agreement Locked!'),
                    t('Both parties agreed on terms. The Service Agreement is now locked and payment window is scheduled.')
                );
            }
        },
    });

    const isAgreementLocked = request?.status === 'AGREED' || request?.status === 'ACTIVE';
    const unitLabel = t(BILLING_UNITS.find((u) => u.value === billingUnit)?.label || billingUnit);

    const isProviderRole = ['provider_internal', 'provider_external', 'maid_external', 'tutor_external'].includes(currentUser?.role);
    const partnerName = isProviderRole
        ? request?.seekerName || request?.seekerId?.username || t('Resident')
        : request?.provider_name || request?.providerProfileId?.name || t('Service Provider');
    const partnerInitials =
        String(partnerName)
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join('')
            .toUpperCase() || 'NC';
    const serviceTopic = request?.category
        ? translateServiceCategory(request.category)
        : request?.optionSlug
        ? translateServiceOption(request.optionSlug)
        : t('Service Negotiation');

    const handleVoiceInput = () => {
        if (Platform.OS !== 'web' || typeof window === 'undefined') {
            Alert.alert(t('Voice Input'), t('Voice-to-text is supported on web browsers with microphone access.'));
            return;
        }
        const SpeechRec = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
        if (!SpeechRec) {
            window.alert(t('Your browser does not support Speech Recognition. Please use Chrome or Edge.'));
            return;
        }
        if (isListening && recognitionRef.current) {
            recognitionRef.current.stop();
            setIsListening(false);
            return;
        }
        const rec = new SpeechRec();
        const langObj = VOICE_LANGS.find((l) => l.code === voiceLang) || VOICE_LANGS[0];
        rec.lang = langObj.speechLang;
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onstart = () => setIsListening(true);
        rec.onend = () => setIsListening(false);
        rec.onerror = (event) => {
            setIsListening(false);
            window.alert(event.error || t('Could not recognize speech'));
        };
        rec.onresult = async (event) => {
            const transcript = event.results?.[0]?.[0]?.transcript || '';
            if (!transcript.trim()) return;
            const converted = await translateText(transcript.trim(), voiceLang);
            setText((prev) => (prev ? `${prev} ${converted}` : converted));
        };
        recognitionRef.current = rec;
        rec.start();
    };

    const renderItem = ({ item }) => {
        if (item.type === 'SYSTEM') {
            return (
                <View style={styles.systemMsgWrap}>
                    <TranslatedText variant="labelSmall" style={styles.systemMsgText}>
                        {item.text}
                    </TranslatedText>
                </View>
            );
        }

        const isMe = (item.senderId || item.sender_id)?.toString() === currentUser?.userId;

        if (item.type === 'PRICE_OFFER' && item.priceOffer) {
            const offer = item.priceOffer;
            const amountRs = (offer.amountPaise / 100).toFixed(0);
            const isPending = offer.status === 'PENDING';
            const statusMeta = OFFER_STATUS_META[offer.status] || {
                bg: '#F1F5F9',
                text: '#475569',
                label: offer.status,
            };

            return (
                <View style={[styles.offerMsgContainer, isMe ? styles.myMsg : styles.theirMsg]}>
                    <View style={styles.offerCard}>
                        <View style={styles.offerHeader}>
                            <View style={styles.offerTitleRow}>
                                <MaterialCommunityIcons name="tag-outline" size={16} color="#15803D" />
                                <Text style={styles.offerPriceText}>
                                    ₹{amountRs} / {translateServiceOption(offer.billingUnit)}
                                </Text>
                            </View>
                            <View style={[styles.offerStatusPill, { backgroundColor: statusMeta.bg }]}>
                                <Text style={[styles.offerStatusText, { color: statusMeta.text }]}>
                                    {t(statusMeta.label)}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.offerDetailsBox}>
                            <View style={styles.offerDetailRow}>
                                <MaterialCommunityIcons name="credit-card-clock-outline" size={14} color="#475569" />
                                <Text style={styles.offerDetailText}>
                                    {t('Payment Window:')}{' '}
                                    {offer.paymentWindow?.type === 'SAME_DAY_HOURS'
                                        ? t('Same day between {{from}} - {{to}}', {
                                              from: offer.paymentWindow.sameDayHours?.from,
                                              to: offer.paymentWindow.sameDayHours?.to,
                                          })
                                        : offer.paymentWindow?.type === 'MONTHLY_DATE_RANGE'
                                        ? t('1st to 5th of each month')
                                        : t('Within 2 days of completion')}
                                </Text>
                            </View>
                            <View style={styles.offerDetailRow}>
                                <MaterialCommunityIcons name="calendar-clock-outline" size={14} color="#475569" />
                                <Text style={styles.offerDetailText}>
                                    {t('Notice period: {{days}} days', { days: offer.noticePeriodDays || 7 })}
                                </Text>
                            </View>
                        </View>

                        {!isMe && isPending ? (
                            <View style={styles.offerActions}>
                                <TouchableOpacity
                                    style={styles.acceptOfferBtn}
                                    activeOpacity={0.85}
                                    onPress={() =>
                                        respondOfferMutation.mutate({
                                            offerId: item.id || item._id,
                                            action: 'ACCEPT',
                                        })
                                    }
                                >
                                    <MaterialCommunityIcons name="check-circle-outline" size={15} color="#FFFFFF" />
                                    <Text style={styles.acceptOfferText}>
                                        {t('Accept & Lock Terms')}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.declineOfferBtn}
                                    activeOpacity={0.85}
                                    onPress={() =>
                                        respondOfferMutation.mutate({
                                            offerId: item.id || item._id,
                                            action: 'DECLINE',
                                        })
                                    }
                                >
                                    <Text style={styles.declineOfferText}>{t('Decline')}</Text>
                                </TouchableOpacity>
                            </View>
                        ) : null}
                    </View>
                </View>
            );
        }

        return (
            <View style={[styles.msgBubble, isMe ? styles.myBubble : styles.theirBubble]}>
                <Text style={[styles.msgText, isMe ? styles.myText : styles.theirText]}>
                    {item.text}
                </Text>
                <Text style={[styles.timeText, isMe ? styles.myTimeText : styles.theirTimeText]}>
                    {formatLocaleTime(item.createdAt, { hour: '2-digit', minute: '2-digit' })}
                </Text>
            </View>
        );
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        >
            <Stack.Screen options={{ title: t('Negotiation Chat') }} />

            <View style={styles.outerPad}>
                <View style={styles.chatShell}>
                    <View style={styles.chatHero}>
                        <View style={styles.chatHeroLeft}>
                            <Avatar.Text
                                size={40}
                                label={partnerInitials}
                                style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
                                color="#FFFFFF"
                            />
                            <View style={styles.chatHeroMeta}>
                                <TranslatedText style={styles.chatHeroName} numberOfLines={1}>
                                    {partnerName}
                                </TranslatedText>
                                <TranslatedText style={styles.chatHeroTopic} numberOfLines={1}>
                                    {serviceTopic}
                                </TranslatedText>
                            </View>
                        </View>

                        <View style={styles.chatHeroRight}>
                            <View style={styles.langToggleGroup}>
                                {VOICE_LANGS.map((l) => {
                                    const active = voiceLang === l.code;
                                    return (
                                        <TouchableOpacity
                                            key={l.code}
                                            onPress={() => setVoiceLang(l.code)}
                                            style={[styles.langBtn, active && styles.langBtnActive]}
                                        >
                                            <Text style={[styles.langBtnText, active && styles.langBtnTextActive]}>
                                                {l.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {request?.agreedAgreementId ? (
                                <TouchableOpacity
                                    style={styles.agreementBtn}
                                    onPress={() =>
                                        router.push(`/(app)/services/agreements/${request.agreedAgreementId}`)
                                    }
                                >
                                    <MaterialCommunityIcons name="file-document-outline" size={15} color="#1E3A8A" />
                                    <Text style={styles.agreementBtnText}>{t('Agreement')}</Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>

                    {isAgreementLocked ? (
                        <View style={styles.lockedBanner}>
                            <MaterialCommunityIcons name="lock-check" size={17} color="#15803D" />
                            <Text style={styles.lockedBannerText}>
                                {t('Terms Locked into Service Agreement')}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.topInfo}>
                            <MaterialCommunityIcons name="shield-check-outline" size={16} color="#1E3A8A" />
                            <Text style={styles.topInfoText}>
                                {t('Discuss scope, pricing, and payment timing clearly before locking an offer.')}
                            </Text>
                        </View>
                    )}

                    <FlatList
                        ref={flatListRef}
                        data={messages}
                        keyExtractor={(item, idx) => item.id || item._id || String(idx)}
                        renderItem={renderItem}
                        contentContainerStyle={[
                            styles.listContent,
                            messages.length === 0 && { flex: 1, justifyContent: 'center' },
                        ]}
                        ListEmptyComponent={
                            <View style={styles.emptyWrap}>
                                <View style={styles.emptyIconCircle}>
                                    <MaterialCommunityIcons
                                        name="chat-processing-outline"
                                        size={32}
                                        color="#1E3A8A"
                                    />
                                </View>
                                <Text style={styles.emptyTitle}>{t('No messages yet')}</Text>
                                <Text style={styles.emptySub}>
                                    {t('Say hello or tap Offer below to propose your rate and payment terms.')}
                                </Text>
                            </View>
                        }
                        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
                    />

                    <View style={styles.inputContainer}>
                        <TouchableOpacity
                            style={styles.offerPillBtn}
                            activeOpacity={0.85}
                            onPress={() => setOfferDialogVisible(true)}
                        >
                            <MaterialCommunityIcons name="tag-outline" size={17} color="#1E3A8A" />
                            <Text style={styles.offerPillText}>{t('Offer')}</Text>
                        </TouchableOpacity>

                        <IconButton
                            icon={isListening ? 'microphone-off' : 'microphone'}
                            mode="contained-tonal"
                            containerColor={isListening ? '#FEE2E2' : '#EFF6FF'}
                            iconColor={isListening ? '#DC2626' : '#1E3A8A'}
                            size={20}
                            onPress={handleVoiceInput}
                        />

                        <TextInput
                            value={text}
                            onChangeText={setText}
                            placeholder={isListening ? t('Listening...') : t('Type a message or use mic...')}
                            style={styles.input}
                            mode="outlined"
                            dense
                            outlineColor="#CBD5E1"
                            activeOutlineColor="#1E3A8A"
                            outlineStyle={{ borderRadius: 22 }}
                            onSubmitEditing={() => sendMsgMutation.mutate()}
                        />

                        <IconButton
                            icon="send"
                            mode="contained"
                            containerColor="#1E3A8A"
                            iconColor="#FFFFFF"
                            size={20}
                            onPress={() => sendMsgMutation.mutate()}
                            disabled={!text.trim() || sendMsgMutation.isPending}
                        />
                    </View>
                </View>
            </View>

            <Modal
                visible={offerDialogVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setOfferDialogVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                <View style={styles.modalIconBadge}>
                                    <MaterialCommunityIcons name="handshake-outline" size={20} color="#1E3A8A" />
                                </View>
                                <Text style={styles.modalTitle}>{t('Send Price & Terms Offer')}</Text>
                            </View>
                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                onPress={() => setOfferDialogVisible(false)}
                            >
                                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
                            <View style={styles.modalBody}>
                                <Text style={styles.fieldLabel}>{t('Price Amount (₹)')}</Text>
                                <TextInput
                                    value={offerAmountRs}
                                    onChangeText={setOfferAmountRs}
                                    keyboardType="numeric"
                                    mode="outlined"
                                    dense
                                    outlineColor="#CBD5E1"
                                    activeOutlineColor="#1E3A8A"
                                    left={<TextInput.Affix text="₹ " />}
                                    style={{ backgroundColor: '#FFFFFF' }}
                                />

                                <Text style={styles.fieldLabel}>{t('Billing Unit')}</Text>
                                <View style={styles.pillRow}>
                                    {BILLING_UNITS.map((u) => (
                                        <TouchableOpacity
                                            key={u.value}
                                            style={[
                                                styles.selectPill,
                                                billingUnit === u.value && styles.selectPillActive,
                                            ]}
                                            onPress={() => setBillingUnit(u.value)}
                                        >
                                            <Text
                                                style={[
                                                    styles.selectPillText,
                                                    billingUnit === u.value && styles.selectPillTextActive,
                                                ]}
                                            >
                                                {t(u.label)}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>

                                <Text style={styles.fieldLabel}>{t('Expected Payment Window')}</Text>
                                <View style={styles.pillRow}>
                                    {PAYMENT_WINDOWS.map((pw) => (
                                        <TouchableOpacity
                                            key={pw.value}
                                            style={[
                                                styles.selectPill,
                                                paymentWindowType === pw.value && styles.selectPillActive,
                                            ]}
                                            onPress={() => setPaymentWindowType(pw.value)}
                                        >
                                            <Text
                                                style={[
                                                    styles.selectPillText,
                                                    paymentWindowType === pw.value && styles.selectPillTextActive,
                                                ]}
                                            >
                                                {t(pw.label)}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>

                                {paymentWindowType === 'SAME_DAY_HOURS' ? (
                                    <View style={{ flexDirection: 'row', gap: 10 }}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.fieldLabel}>{t('From')}</Text>
                                            <TextInput
                                                value={sameDayFrom}
                                                onChangeText={setSameDayFrom}
                                                mode="outlined"
                                                dense
                                                outlineColor="#CBD5E1"
                                                activeOutlineColor="#1E3A8A"
                                                style={{ backgroundColor: '#FFFFFF' }}
                                            />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.fieldLabel}>{t('To')}</Text>
                                            <TextInput
                                                value={sameDayTo}
                                                onChangeText={setSameDayTo}
                                                mode="outlined"
                                                dense
                                                outlineColor="#CBD5E1"
                                                activeOutlineColor="#1E3A8A"
                                                style={{ backgroundColor: '#FFFFFF' }}
                                            />
                                        </View>
                                    </View>
                                ) : null}

                                <Text style={styles.fieldLabel}>{t('Notice Period (Days, default 7)')}</Text>
                                <TextInput
                                    value={noticePeriod}
                                    onChangeText={setNoticePeriod}
                                    keyboardType="numeric"
                                    mode="outlined"
                                    dense
                                    outlineColor="#CBD5E1"
                                    activeOutlineColor="#1E3A8A"
                                    style={{ backgroundColor: '#FFFFFF' }}
                                />

                                <View style={styles.previewBox}>
                                    <MaterialCommunityIcons name="information-outline" size={16} color="#1E40AF" />
                                    <Text style={styles.previewText}>
                                        {t('Offering ₹{{amount}} / {{unit}} • {{notice}}d notice', {
                                            amount: offerAmountRs || '0',
                                            unit: unitLabel,
                                            notice: noticePeriod || '7',
                                        })}
                                    </Text>
                                </View>
                            </View>
                        </ScrollView>

                        <View style={styles.modalFooter}>
                            <Button
                                mode="outlined"
                                onPress={() => setOfferDialogVisible(false)}
                                style={{ flex: 1, borderRadius: 10 }}
                            >
                                {t('Cancel')}
                            </Button>
                            <Button
                                mode="contained"
                                buttonColor="#1E3A8A"
                                loading={sendOfferMutation.isPending}
                                onPress={() => sendOfferMutation.mutate()}
                                style={{ flex: 1.4, borderRadius: 10 }}
                            >
                                {t('Send Offer Card')}
                            </Button>
                        </View>
                    </View>
                </View>
            </Modal>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    outerPad: { flex: 1, padding: 12 },
    chatShell: {
        flex: 1,
        width: '100%',
        maxWidth: 860,
        alignSelf: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        overflow: 'hidden',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
    },

    chatHero: {
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 16,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
    },
    chatHeroLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 180 },
    chatHeroMeta: { flex: 1 },
    chatHeroName: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
    chatHeroTopic: { fontSize: 12, fontWeight: '600', color: '#DBEAFE', marginTop: 1 },
    chatHeroRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },

    langToggleGroup: {
        flexDirection: 'row',
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 10,
        padding: 3,
        gap: 3,
    },
    langBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
    langBtnActive: { backgroundColor: '#FFFFFF' },
    langBtnText: { fontSize: 11, fontWeight: '700', color: '#DBEAFE' },
    langBtnTextActive: { color: '#1E3A8A', fontWeight: '800' },

    agreementBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: 9,
    },
    agreementBtnText: { fontSize: 12, fontWeight: '800', color: '#1E3A8A' },

    lockedBanner: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 14,
        paddingVertical: 9,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#BBF7D0',
    },
    lockedBannerText: { fontSize: 12, fontWeight: '800', color: '#15803D' },

    topInfo: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        backgroundColor: '#EFF6FF',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#DBEAFE',
    },
    topInfoText: { fontSize: 12, fontWeight: '600', color: '#1E3A8A', flex: 1 },

    listContent: { padding: 16, gap: 10, backgroundColor: '#F8FAFC', flexGrow: 1 },
    emptyWrap: { alignItems: 'center', padding: 28 },
    emptyIconCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', marginTop: 4, textAlign: 'center', maxWidth: 320 },

    systemMsgWrap: {
        alignSelf: 'center',
        backgroundColor: '#E2E8F0',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
        marginVertical: 4,
    },
    systemMsgText: { color: '#475569', fontStyle: 'italic' },

    msgBubble: {
        maxWidth: '78%',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 16,
        marginVertical: 2,
    },
    myBubble: { alignSelf: 'flex-end', backgroundColor: '#1E3A8A', borderBottomRightRadius: 4 },
    theirBubble: {
        alignSelf: 'flex-start',
        backgroundColor: '#FFFFFF',
        borderBottomLeftRadius: 4,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    msgText: { fontSize: 14, lineHeight: 20 },
    myText: { color: '#FFFFFF' },
    theirText: { color: '#0F172A' },
    timeText: { fontSize: 10, alignSelf: 'flex-end', marginTop: 4 },
    myTimeText: { color: '#BFDBFE' },
    theirTimeText: { color: '#94A3B8' },

    offerMsgContainer: { width: '92%', maxWidth: 440, marginVertical: 6 },
    myMsg: { alignSelf: 'flex-end' },
    theirMsg: { alignSelf: 'flex-start' },
    offerCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1.5,
        borderColor: '#86EFAC',
        gap: 10,
    },
    offerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    offerTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 9,
    },
    offerPriceText: { fontSize: 14, fontWeight: '800', color: '#15803D' },
    offerStatusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    offerStatusText: { fontSize: 11, fontWeight: '800' },

    offerDetailsBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 5,
    },
    offerDetailRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    offerDetailText: { fontSize: 12, fontWeight: '600', color: '#334155', flex: 1 },

    offerActions: { flexDirection: 'row', gap: 8, marginTop: 2 },
    acceptOfferBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: '#16A34A',
        paddingVertical: 9,
        borderRadius: 10,
    },
    acceptOfferText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
    declineOfferBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        justifyContent: 'center',
    },
    declineOfferText: { fontSize: 12, fontWeight: '800', color: '#DC2626' },

    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
        gap: 6,
    },
    offerPillBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 20,
    },
    offerPillText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    input: { flex: 1, backgroundColor: '#FFFFFF' },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalCard: {
        width: '100%',
        maxWidth: 480,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 16,
        elevation: 6,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    modalIconBadge: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalBody: { gap: 10, paddingBottom: 6 },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 4 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    selectPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    selectPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    selectPillText: { fontSize: 13, fontWeight: '700', color: '#334155' },
    selectPillTextActive: { color: '#FFFFFF' },
    previewBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#EFF6FF',
        padding: 10,
        borderRadius: 10,
        marginTop: 6,
    },
    previewText: { fontSize: 12, fontWeight: '700', color: '#1E40AF', flex: 1 },
    modalFooter: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
