import React, { useState, useRef, useEffect } from 'react';
import { StyleSheet, View, FlatList, KeyboardAvoidingView, Platform, Alert, Modal, TouchableOpacity, ScrollView } from 'react-native';
import { Card, Text, Button, TextInput, Chip, IconButton } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getMessages, sendMessage, sendPriceOffer, respondToPriceOffer } from '../../../../src/services/service-hub-chat';
import { getRequest } from '../../../../src/services/service-hub-requests';
import { getSocket, joinRoom, leaveRoom } from '../../../../src/services/socket';
import { translateText } from '../../../../src/services/translate';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleTime, translateServiceOption } from '../../../../src/i18n';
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
        if (!requestId)
            return undefined;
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
        }
        catch {
            return undefined;
        }
    }, [requestId, refetch]);
    const sendMsgMutation = useMutation({
        mutationFn: async () => {
            if (!text.trim())
                return;
            return sendMessage(requestId, text.trim());
        },
        onSuccess: () => {
            setText('');
            refetch();
        },
        onError: (err) => {
            Alert.alert(t('Message Failed'), err.response?.data?.message || err.message || t('Could not send message'));
        },
    });
    const sendOfferMutation = useMutation({
        mutationFn: async () => {
            const amountPaise = Math.round((parseFloat(offerAmountRs) || 0) * 100);
            const paymentWindow = { type: paymentWindowType };
            if (paymentWindowType === 'SAME_DAY_HOURS') {
                paymentWindow.sameDayHours = { from: sameDayFrom, to: sameDayTo };
            }
            else if (paymentWindowType === 'DAYS_AFTER_JOB') {
                paymentWindow.daysAfterJob = 2;
            }
            else {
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
            if (vars.action === 'ACCEPT') {
                Alert.alert(t('Agreement Locked!'), t('Both parties agreed on terms. The Service Agreement is now locked and payment window is scheduled.'));
            }
        },
    });
    const isAgreementLocked = request?.status === 'AGREED' || request?.status === 'ACTIVE';
    const unitLabel = t(BILLING_UNITS.find((u) => u.value === billingUnit)?.label || billingUnit);
    const handleVoiceInput = () => {
        if (Platform.OS !== 'web' || typeof window === 'undefined') {
            Alert.alert(t('Voice Input'), t('Voice-to-text is supported on web browsers with microphone access.'));
            return;
        }
        const SpeechRec = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
        if (!SpeechRec) {
            Alert.alert(t('Not Supported'), t('Your browser does not support Speech Recognition. Please use Chrome or Edge.'));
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
            Alert.alert(t('Voice Error'), event.error || t('Could not recognize speech'));
        };
        rec.onresult = async (event) => {
            const transcript = event.results?.[0]?.[0]?.transcript || '';
            if (!transcript.trim())
                return;
            const converted = await translateText(transcript.trim(), voiceLang);
            setText((prev) => (prev ? `${prev} ${converted}` : converted));
        };
        recognitionRef.current = rec;
        rec.start();
    };
    const renderItem = ({ item }) => {
        if (item.type === 'SYSTEM') {
            return (<View style={styles.systemMsgWrap}>
          <TranslatedText variant="labelSmall" style={styles.systemMsgText}>{item.text}</TranslatedText>
        </View>);
        }
        const isMe = (item.senderId || item.sender_id)?.toString() === currentUser?.userId;
        if (item.type === 'PRICE_OFFER' && item.priceOffer) {
            const offer = item.priceOffer;
            const amountRs = (offer.amountPaise / 100).toFixed(0);
            const isPending = offer.status === 'PENDING';
            return (<View style={[styles.offerMsgContainer, isMe ? styles.myMsg : styles.theirMsg]}>
          <Card style={styles.offerCard} mode="elevated">
            <Card.Content style={{ gap: 8 }}>
              <View style={styles.offerHeader}>
                <Chip icon="tag" style={{ backgroundColor: '#DCFCE7' }} textStyle={{ color: '#15803D', fontWeight: '800' }}>
                  {t('Price Offer: ₹{{amount}} / {{unit}}', { amount: amountRs, unit: translateServiceOption(offer.billingUnit) })}
                </Chip>
                <Chip compact style={{ backgroundColor: offer.status === 'ACCEPTED' ? '#DCFCE7' : '#F1F5F9' }} textStyle={{ fontWeight: '700', fontSize: 11 }}>
                  {t(offer.status)}
                </Chip>
              </View>

              <Text variant="bodySmall" style={{ color: '#334155' }}>
                {t('Payment Window:')}{' '}
                {offer.paymentWindow?.type === 'SAME_DAY_HOURS'
                    ? t('Same day between {{from}} - {{to}}', { from: offer.paymentWindow.sameDayHours?.from, to: offer.paymentWindow.sameDayHours?.to })
                    : offer.paymentWindow?.type === 'MONTHLY_DATE_RANGE'
                        ? t('1st to 5th of each month')
                        : t('Within 2 days of completion')}
              </Text>
              <Text variant="labelSmall" style={{ color: '#64748B' }}>
                {t('Notice period: {{days}} days', { days: offer.noticePeriodDays || 7 })}
              </Text>

              {!isMe && isPending && (<View style={styles.offerActions}>
                  <Button mode="contained" buttonColor="#15803D" compact onPress={() => respondOfferMutation.mutate({ offerId: item.id || item._id, action: 'ACCEPT' })}>
                    {t('Accept Offer (Locks Agreement)')}
                  </Button>
                  <Button mode="outlined" textColor="#DC2626" compact onPress={() => respondOfferMutation.mutate({ offerId: item.id || item._id, action: 'DECLINE' })}>
                    {t('Decline')}
                  </Button>
                </View>)}
            </Card.Content>
          </Card>
        </View>);
        }
        return (<View style={[styles.msgBubble, isMe ? styles.myBubble : styles.theirBubble]}>
        <Text style={[styles.msgText, isMe ? styles.myText : styles.theirText]}>{item.text}</Text>
        <Text style={[styles.timeText, isMe ? styles.myTimeText : styles.theirTimeText]}>
          {formatLocaleTime(item.createdAt, { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>);
    };
    return (<KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <View style={styles.innerWrap}>
        {isAgreementLocked && (<View style={styles.lockedBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <MaterialCommunityIcons name="lock-check" size={18} color="#15803D"/>
              <Text variant="labelMedium" style={{ color: '#15803D', fontWeight: '800' }}>
                {t('🔒 Terms Locked into Service Agreement')}
              </Text>
            </View>
            {request?.agreedAgreementId && (<Button mode="text" compact textColor="#15803D" onPress={() => router.push(`/(app)/services/agreements/${request.agreedAgreementId}`)}>
                {t('View Agreement')}
              </Button>)}
          </View>)}

        <View style={styles.topInfo}>
          <MaterialCommunityIcons name="shield-check-outline" size={16} color="#1E3A8A"/>
          <Text variant="labelSmall" style={{ color: '#1E3A8A', flex: 1 }}>
            {t('📞 Phone numbers unlocked for negotiation. Be polite and agree on scope & payment timing.')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {VOICE_LANGS.map((l) => (
              <TouchableOpacity
                key={l.code}
                onPress={() => setVoiceLang(l.code)}
                style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 10,
                    backgroundColor: voiceLang === l.code ? '#1E3A8A' : '#FFFFFF',
                    borderWidth: 1,
                    borderColor: '#93C5FD',
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: '800', color: voiceLang === l.code ? '#FFFFFF' : '#1E3A8A' }}>
                  {l.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <FlatList ref={flatListRef} data={messages} keyExtractor={(item, idx) => item.id || item._id || String(idx)} renderItem={renderItem} contentContainerStyle={[styles.listContent, messages.length === 0 && { flex: 1, justifyContent: 'center' }]} ListEmptyComponent={<View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="chat-processing-outline" size={48} color="#94A3B8"/>
              <Text style={styles.emptyTitle}>{t('No messages yet')}</Text>
              <Text style={styles.emptySub}>{t('Say hello or send a price offer to agree on terms.')}</Text>
            </View>} onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}/>

        <View style={styles.inputContainer}>
          <TouchableOpacity style={styles.offerPillBtn} onPress={() => setOfferDialogVisible(true)}>
            <MaterialCommunityIcons name="tag-outline" size={18} color="#1E3A8A"/>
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

          <TextInput value={text} onChangeText={setText} placeholder={isListening ? t('Listening...') : t('Type or speak...')} style={styles.input} mode="outlined" dense outlineStyle={{ borderRadius: 22 }} onSubmitEditing={() => sendMsgMutation.mutate()}/>

          <IconButton icon="send" mode="contained" containerColor="#1E3A8A" iconColor="#FFFFFF" size={20} onPress={() => sendMsgMutation.mutate()} disabled={!text.trim() || sendMsgMutation.isPending}/>
        </View>
      </View>

      <Modal visible={offerDialogVisible} transparent animationType="fade" onRequestClose={() => setOfferDialogVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.modalIconBadge}>
                  <MaterialCommunityIcons name="handshake-outline" size={20} color="#1E3A8A"/>
                </View>
                <Text style={styles.modalTitle}>{t('Send Price & Terms Offer')}</Text>
              </View>
              <TouchableOpacity onPress={() => setOfferDialogVisible(false)}>
                <MaterialCommunityIcons name="close" size={24} color="#64748B"/>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 480 }} showsVerticalScrollIndicator={false}>
              <View style={styles.modalBody}>
                <Text style={styles.fieldLabel}>{t('Price Amount (₹)')}</Text>
                <TextInput value={offerAmountRs} onChangeText={setOfferAmountRs} keyboardType="numeric" mode="outlined" dense left={<TextInput.Affix text="₹ "/>} style={{ backgroundColor: '#FFFFFF' }}/>

                <Text style={styles.fieldLabel}>{t('Billing Unit')}</Text>
                <View style={styles.pillRow}>
                  {BILLING_UNITS.map((u) => (<TouchableOpacity key={u.value} style={[styles.selectPill, billingUnit === u.value && styles.selectPillActive]} onPress={() => setBillingUnit(u.value)}>
                      <Text style={[styles.selectPillText, billingUnit === u.value && styles.selectPillTextActive]}>
                        {t(u.label)}
                      </Text>
                    </TouchableOpacity>))}
                </View>

                <Text style={styles.fieldLabel}>{t('Expected Payment Window')}</Text>
                <View style={styles.pillRow}>
                  {PAYMENT_WINDOWS.map((pw) => (<TouchableOpacity key={pw.value} style={[styles.selectPill, paymentWindowType === pw.value && styles.selectPillActive]} onPress={() => setPaymentWindowType(pw.value)}>
                      <Text style={[styles.selectPillText, paymentWindowType === pw.value && styles.selectPillTextActive]}>
                        {t(pw.label)}
                      </Text>
                    </TouchableOpacity>))}
                </View>

                {paymentWindowType === 'SAME_DAY_HOURS' && (<View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>{t('From')}</Text>
                      <TextInput value={sameDayFrom} onChangeText={setSameDayFrom} mode="outlined" dense style={{ backgroundColor: '#FFFFFF' }}/>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>{t('To')}</Text>
                      <TextInput value={sameDayTo} onChangeText={setSameDayTo} mode="outlined" dense style={{ backgroundColor: '#FFFFFF' }}/>
                    </View>
                  </View>)}

                <Text style={styles.fieldLabel}>{t('Notice Period (Days, default 7)')}</Text>
                <TextInput value={noticePeriod} onChangeText={setNoticePeriod} keyboardType="numeric" mode="outlined" dense style={{ backgroundColor: '#FFFFFF' }}/>

                <View style={styles.previewBox}>
                  <MaterialCommunityIcons name="information-outline" size={16} color="#1E40AF"/>
                  <Text style={styles.previewText}>
                    {t('Offering ₹{{amount}} / {{unit}} • {{notice}}d notice', { amount: offerAmountRs || '0', unit: unitLabel, notice: noticePeriod || '7' })}
                  </Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button mode="outlined" onPress={() => setOfferDialogVisible(false)} style={{ flex: 1 }}>
                {t('Cancel')}
              </Button>
              <Button mode="contained" buttonColor="#1E3A8A" loading={sendOfferMutation.isPending} onPress={() => sendOfferMutation.mutate()} style={{ flex: 1.4 }}>
                {t('Send Offer Card')}
              </Button>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    innerWrap: { flex: 1, width: '100%', maxWidth: 860, alignSelf: 'center', backgroundColor: '#FFFFFF', borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#E2E8F0' },
    lockedBanner: { backgroundColor: '#DCFCE7', paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#BBF7D0' },
    topInfo: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#EFF6FF', flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: '#DBEAFE' },
    listContent: { padding: 14, gap: 10, backgroundColor: '#F8FAFC', flexGrow: 1 },
    emptyWrap: { alignItems: 'center', padding: 24 },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#475569', marginTop: 10 },
    emptySub: { fontSize: 13, color: '#64748B', marginTop: 4, textAlign: 'center' },
    systemMsgWrap: { alignSelf: 'center', backgroundColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, marginVertical: 4 },
    systemMsgText: { color: '#475569', fontStyle: 'italic' },
    msgBubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, marginVertical: 2 },
    myBubble: { alignSelf: 'flex-end', backgroundColor: '#1E3A8A', borderBottomRightRadius: 4 },
    theirBubble: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#E2E8F0' },
    msgText: { fontSize: 14, lineHeight: 20 },
    myText: { color: '#FFFFFF' },
    theirText: { color: '#0F172A' },
    timeText: { fontSize: 10, alignSelf: 'flex-end', marginTop: 4 },
    myTimeText: { color: '#BFDBFE' },
    theirTimeText: { color: '#94A3B8' },
    offerMsgContainer: { width: '90%', maxWidth: 460, marginVertical: 6 },
    myMsg: { alignSelf: 'flex-end' },
    theirMsg: { alignSelf: 'flex-start' },
    offerCard: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1.5, borderColor: '#86EFAC' },
    offerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    offerActions: { flexDirection: 'row', gap: 8, marginTop: 6 },
    inputContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 6 },
    offerPillBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 },
    offerPillText: { fontSize: 13, fontWeight: '700', color: '#1E3A8A' },
    input: { flex: 1, backgroundColor: '#FFFFFF' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 },
    modalCard: { width: '100%', maxWidth: 500, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 16, elevation: 6 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    modalIconBadge: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center' },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalBody: { gap: 10, paddingBottom: 6 },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 4 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    selectPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' },
    selectPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    selectPillText: { fontSize: 13, fontWeight: '700', color: '#334155' },
    selectPillTextActive: { color: '#FFFFFF' },
    previewBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EFF6FF', padding: 10, borderRadius: 10, marginTop: 6 },
    previewText: { fontSize: 12, fontWeight: '700', color: '#1E40AF', flex: 1 },
    modalFooter: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
