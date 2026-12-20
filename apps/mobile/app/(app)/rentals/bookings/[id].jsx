import React, { useState, useEffect } from 'react';
import { View, ScrollView, StyleSheet, Alert, Image, TouchableOpacity, Platform } from 'react-native';
import { Text, Card, Chip, Button, ActivityIndicator, Divider, Dialog, Portal, TextInput, } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime, formatLocaleNumber, formatLocaleTime, translateIfKnown } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
import { useAuthStore } from '../../../../src/store/auth';
import { getBookingById, respondToBooking, createBookingPaymentOrder, payForBooking, cancelBooking, uploadPickupPhotos, confirmHandover, requestExtension, respondExtension, payExtension, uploadReturnPhotos, confirmReturn, payOvertime, renterConfirmReturn, settleBooking, downloadRentalReceiptPdf, } from '../../../../src/services/rental-bookings';
import { getRatingsForBooking, submitRating, } from '../../../../src/services/rental-ratings';
import { openRazorpayCheckout } from '../../../../src/utils/razorpayCheckout';
import { downloadAuthenticatedPdf, getActivePdfLanguage } from '../../../../src/utils/downloadPdf';
const STATUS_COLORS = {
    REQUESTED: { bg: '#E3F2FD', text: '#1565C0' },
    ACCEPTED: { bg: '#E8EAF6', text: '#283593' },
    DECLINED: { bg: '#FFEBEE', text: '#C62828' },
    CANCELLED: { bg: '#F5F5F5', text: '#757575' },
    PAID_IN_ESCROW: { bg: '#FFF8E1', text: '#E65100' },
    PICKUP_PENDING: { bg: '#FFF9C4', text: '#F57F17' },
    IN_USE: { bg: '#E8F5E9', text: '#1B5E20' },
    RETURN_PENDING: { bg: '#FFF3E0', text: '#E65100' },
    RETURNED: { bg: '#F3E5F5', text: '#6A1B9A' },
    SETTLED: { bg: '#E8F5E9', text: '#2E7D32' },
    OVERDUE: { bg: '#FF8A65', text: '#BF360C' },
    EXPIRED: { bg: '#F5F5F5', text: '#9E9E9E' },
};
function formatDate(d) {
    return formatLocaleDateTime(d, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}
function formatTime(d) {
    return formatLocaleTime(d, {
        hour: '2-digit',
        minute: '2-digit',
    });
}
export default function BookingDetailScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const user = useAuthStore((s) => s.user);
    const queryClient = useQueryClient();
    const [photoDialogVisible, setPhotoDialogVisible] = useState(false);
    const [photoCaption, setPhotoCaption] = useState('');
    const [returnPhotoDialogVisible, setReturnPhotoDialogVisible] = useState(false);
    const [returnPhotoCaption, setReturnPhotoCaption] = useState('');
    const [extensionDialogVisible, setExtensionDialogVisible] = useState(false);
    const [extensionUnits, setExtensionUnits] = useState('1');
    const [ratingDialogVisible, setRatingDialogVisible] = useState(false);
    const [ratingStars, setRatingStars] = useState(5);
    const [ratingComment, setRatingComment] = useState('');
    const [downloadingReceipt, setDownloadingReceipt] = useState(false);
    const [actionFeedback, setActionFeedback] = useState({ type: '', text: '' });

    const handleDownloadReceipt = async () => {
        try {
            setDownloadingReceipt(true);
            const lang = getActivePdfLanguage();
            await downloadAuthenticatedPdf({
                requestFn: () => downloadRentalReceiptPdf(id, lang),
                fallbackFilename: `rental-receipt-${String(id).slice(0, 8)}.pdf`,
                fallbackError: t('Failed to download receipt PDF.'),
            });
        } finally {
            setDownloadingReceipt(false);
        }
    };
    const { data: booking, isLoading, refetch } = useQuery({
        queryKey: ['booking', id],
        queryFn: () => getBookingById(id),
        enabled: !!id,
    });
    const { data: ratings = [] } = useQuery({
        queryKey: ['ratings', id],
        queryFn: () => getRatingsForBooking(id),
        enabled: !!id && (booking?.status === 'RETURNED' || booking?.status === 'SETTLED'),
    });
    const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0, isOverdue: false, totalSeconds: 0 });
    useEffect(() => {
        if (booking?.status !== 'IN_USE' && booking?.status !== 'OVERDUE')
            return;
        const targetTime = new Date(booking.effectiveEndAt || booking.expectedEndAt).getTime();
        const updateTimer = () => {
            const now = Date.now();
            const diff = targetTime - now;
            if (diff <= 0) {
                const absDiff = Math.abs(diff);
                const hours = Math.floor(absDiff / (1000 * 60 * 60));
                const minutes = Math.floor((absDiff % (1000 * 60 * 60)) / (1000 * 60));
                const seconds = Math.floor((absDiff % (1000 * 60)) / 1000);
                setTimeLeft({ hours, minutes, seconds, isOverdue: true, totalSeconds: 0 });
            }
            else {
                const hours = Math.floor(diff / (1000 * 60 * 60));
                const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                const seconds = Math.floor((diff % (1000 * 60)) / 1000);
                setTimeLeft({ hours, minutes, seconds, isOverdue: false, totalSeconds: Math.floor(diff / 1000) });
            }
        };
        updateTimer();
        const interval = setInterval(updateTimer, 1000);
        return () => clearInterval(interval);
    }, [booking?.status, booking?.effectiveEndAt, booking?.expectedEndAt]);
    const invalidate = () => {
        refetch();
        queryClient.invalidateQueries({ queryKey: ['booking', id] });
        queryClient.invalidateQueries({ queryKey: ['dispute', id] });
        queryClient.invalidateQueries({ queryKey: ['ratings', id] });
        queryClient.invalidateQueries({ queryKey: ['bookings'] });
    };
    const showNotice = (type, title, msg) => {
        setActionFeedback({ type, text: msg || title });
        if (Platform.OS !== 'web') {
            Alert.alert(title, msg);
        }
    };
    const respondMutation = useMutation({
        mutationFn: (action) => respondToBooking(id, action),
        onSuccess: invalidate,
        onError: (err) => {
            showNotice('error', t('Error'), err?.response?.data?.message || (err instanceof Error ? err.message : t('Action failed')));
        },
    });
    const payMutation = useMutation({
        mutationFn: async () => {
            const order = await createBookingPaymentOrder(id);
            if (
                Platform.OS === 'web' &&
                !order.sandbox &&
                order.keyId &&
                !String(order.orderId).startsWith('mock_')
            ) {
                const rzpRes = await openRazorpayCheckout({
                    keyId: order.keyId,
                    orderId: order.orderId,
                    amountPaise: order.amountPaise,
                    currency: order.currency || 'INR',
                    name: 'OneSociety Share & Rent',
                    description: `Escrow Hold for Booking`,
                });
                return payForBooking(id, {
                    paymentId: rzpRes.razorpayPaymentId,
                    ...rzpRes,
                });
            }
            return payForBooking(id, { paymentId: `mock_payment_${Date.now()}` });
        },
        onSuccess: () => {
            invalidate();
            showNotice('success', t('Payment Complete!'), t('Escrow hold confirmed. Your booking slot is locked. Coordinate with the owner for pickup.'));
        },
        onError: (err) => {
            showNotice('error', t('Payment Failed'), err?.response?.data?.message || (err instanceof Error ? err.message : t('Payment failed')));
        },
    });
    const cancelMutation = useMutation({
        mutationFn: () => cancelBooking(id),
        onSuccess: () => {
            invalidate();
            showNotice('success', t('Cancelled'), t('Booking request cancelled.'));
            router.replace('/(app)/rentals/bookings');
        },
        onError: (err) => {
            showNotice('error', t('Error'), err?.response?.data?.message || (err instanceof Error ? err.message : t('Cancel failed')));
        },
    });
    const uploadPhotosMutation = useMutation({
        mutationFn: (photos) => uploadPickupPhotos(id, photos),
        onSuccess: () => {
            invalidate();
            setPhotoDialogVisible(false);
            setPhotoCaption('');
            Alert.alert(t('Photo Uploaded'), t('Pickup condition photo saved with automatic timestamp.'));
        },
        onError: (err) => {
            Alert.alert(t('Upload Error'), err instanceof Error ? err.message : t('Photo upload failed'));
        },
    });
    const confirmHandoverMutation = useMutation({
        mutationFn: () => confirmHandover(id),
        onSuccess: () => {
            invalidate();
            Alert.alert(t('Handover Confirmed!'), t('The rental has started and the return countdown is active.'));
        },
        onError: (err) => {
            Alert.alert(t('Confirmation Error'), err instanceof Error ? err.message : t('Handover failed'));
        },
    });
    const requestExtensionMutation = useMutation({
        mutationFn: (units) => requestExtension(id, units),
        onSuccess: () => {
            invalidate();
            setExtensionDialogVisible(false);
            Alert.alert(t('Extension Requested'), t('The owner has been notified of your extension request.'));
        },
        onError: (err) => {
            Alert.alert(t('Extension Error'), err instanceof Error ? err.message : t('Request failed'));
        },
    });
    const respondExtensionMutation = useMutation({
        mutationFn: (action) => respondExtension(id, action),
        onSuccess: invalidate,
        onError: (err) => {
            Alert.alert(t('Error'), err instanceof Error ? err.message : t('Action failed'));
        },
    });
    const payExtensionMutation = useMutation({
        mutationFn: () => payExtension(id),
        onSuccess: () => {
            invalidate();
            Alert.alert(t('Extension Confirmed'), t('Additional payment placed in escrow. Return time updated.'));
        },
        onError: (err) => {
            Alert.alert(t('Payment Error'), err instanceof Error ? err.message : t('Payment failed'));
        },
    });
    const uploadReturnPhotosMutation = useMutation({
        mutationFn: (photos) => uploadReturnPhotos(id, photos),
        onSuccess: () => {
            invalidate();
            setReturnPhotoDialogVisible(false);
            setReturnPhotoCaption('');
            Alert.alert(t('Return Photo Uploaded'), t('Return condition photo recorded with timestamp.'));
        },
        onError: (err) => {
            Alert.alert(t('Upload Error'), err instanceof Error ? err.message : t('Return photo upload failed'));
        },
    });
    const confirmReturnMutation = useMutation({
        mutationFn: ({ condition, notes }) => confirmReturn(id, condition, notes),
        onSuccess: (data) => {
            invalidate();
            if (data.status === 'RETURNED') {
                Alert.alert(t('Return Completed!'), t('Item return confirmed in good condition. Proceeding to settlement.'));
            }
            else {
                Alert.alert(t('Return Processed'), t('Good condition confirmed. Overtime payment pending from renter.'));
            }
        },
        onError: (err) => {
            Alert.alert(t('Return Error'), err instanceof Error ? err.message : t('Failed to confirm return'));
        },
    });
    const payOvertimeMutation = useMutation({
        mutationFn: (method) => payOvertime(id, method),
        onSuccess: () => {
            invalidate();
            Alert.alert(t('Overtime Settled!'), t('Overtime fee settled. Return is now closed and marked RETURNED.'));
        },
        onError: (err) => {
            Alert.alert(t('Payment Error'), err instanceof Error ? err.message : t('Overtime settlement failed'));
        },
    });
    const renterConfirmMutation = useMutation({
        mutationFn: () => renterConfirmReturn(id),
        onSuccess: () => {
            invalidate();
            Alert.alert(t('Satisfaction Confirmed'), t('Thank you for confirming your satisfaction with this rental!'));
        },
        onError: (err) => {
            Alert.alert(t('Confirmation Error'), err instanceof Error ? err.message : t('Confirmation failed'));
        },
    });
    const settleMutation = useMutation({
        mutationFn: () => settleBooking(id),
        onSuccess: () => {
            invalidate();
            Alert.alert(t('Settlement Completed!'), t('Escrow released to owner and safe deposit refunded to renter.'));
        },
        onError: (err) => {
            Alert.alert(t('Settlement Error'), err instanceof Error ? err.message : t('Settlement failed'));
        },
    });
    const submitRatingMutation = useMutation({
        mutationFn: () => submitRating(id, {
            stars: ratingStars,
            comment: ratingComment.trim() || undefined,
        }),
        onSuccess: () => {
            invalidate();
            setRatingDialogVisible(false);
            Alert.alert(t('Review Submitted'), t('Thank you for rating your rental experience!'));
        },
        onError: (err) => {
            Alert.alert(t('Rating Error'), err instanceof Error ? err.message : t('Failed to submit rating'));
        },
    });
    if (isLoading || !booking) {
        return (<View style={styles.center}>
        <ActivityIndicator size="large"/>
      </View>);
    }
    const item = typeof booking.itemId === 'object' && booking.itemId ? booking.itemId : null;
    const renter = typeof booking.renterId === 'object' && booking.renterId ? booking.renterId : null;
    const owner = typeof booking.ownerId === 'object' && booking.ownerId ? booking.ownerId : null;
    const renterFlat = typeof booking.renterFlatId === 'object' && booking.renterFlatId ? booking.renterFlatId : null;
    const ownerFlat = typeof booking.ownerFlatId === 'object' && booking.ownerFlatId ? booking.ownerFlatId : null;
    const renterId = renter?._id ?? '';
    const ownerId = owner?._id ?? '';
    const isRenter = user?.userId === renterId;
    const isOwner = user?.userId === ownerId;
    const statusStyle = STATUS_COLORS[booking.status] ?? { bg: '#F5F5F5', text: '#616161' };
    const renterPhotos = (booking.pickupPhotos || []).filter((p) => p.uploadedBy === 'RENTER');
    const ownerReturnPhotos = (booking.returnPhotos || []).filter((p) => p.uploadedBy === 'OWNER');
    const hasMinPickupPhotos = renterPhotos.length >= 2;
    const hasMinReturnPhotos = ownerReturnPhotos.length >= 2;
    const parsedUnits = parseInt(extensionUnits, 10) || 1;
    const extExtraPaise = booking.ratePerUnitPaise * parsedUnits;
    const myRating = ratings.find((r) => (typeof r.raterId === 'object' ? r.raterId._id : r.raterId) === user?.userId);

    const STEP_ORDER = ['REQUESTED', 'ACCEPTED', 'PAID_IN_ESCROW', 'IN_USE', 'SETTLED'];
    const currentStepIdx = (() => {
        if (booking.status === 'REQUESTED') return 0;
        if (booking.status === 'ACCEPTED') return 1;
        if (booking.status === 'PAID_IN_ESCROW' || booking.status === 'PICKUP_PENDING') return 2;
        if (booking.status === 'IN_USE' || booking.status === 'RETURN_PENDING' || booking.status === 'OVERDUE') return 3;
        if (booking.status === 'RETURNED' || booking.status === 'SETTLED') return 4;
        return -1;
    })();
    const steps = [
        t('Requested'),
        t('Accepted'),
        t('Escrow'),
        t('In Use'),
        t('Settled'),
    ];

    return (<SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.innerWrap}>
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroEyebrow}>
                {t('NEIGHBOURHOOD SHARING')} • {item?.category ? translateIfKnown(`rentalCategory.${String(item.category).toUpperCase()}`, t(item.category)) : t('RENTAL')}
              </Text>
              {item?.name ? (
                <TranslatedText style={styles.heroTitle}>{item.name}</TranslatedText>
              ) : (
                <Text style={styles.heroTitle}>{t('Rental Item')}</Text>
              )}
            </View>
            <View style={[styles.heroStatusPill, { backgroundColor: statusStyle.bg }]}>
              <Text style={[styles.heroStatusText, { color: statusStyle.text }]}>
                {translateIfKnown(`rentalBookingStatus.${booking.status}`, t(booking.status.replace(/_/g, ' ')))}
              </Text>
            </View>
          </View>

          <View style={styles.heroPartiesRow}>
            <View style={styles.heroPartyBox}>
              <Text style={styles.heroPartyLabel}>{t('RENTER')}</Text>
              <TranslatedText style={styles.heroPartyName}>{renter?.username ?? '—'}</TranslatedText>
              <Text style={styles.heroPartyFlat}>{t('Flat')} {renterFlat?.number ?? '—'}</Text>
            </View>
            <MaterialCommunityIcons name="arrow-right-circle-outline" size={22} color="#BBF7D0" />
            <View style={styles.heroPartyBox}>
              <Text style={styles.heroPartyLabel}>{t('OWNER')}</Text>
              <TranslatedText style={styles.heroPartyName}>{owner?.username ?? '—'}</TranslatedText>
              <Text style={styles.heroPartyFlat}>{t('Flat')} {ownerFlat?.number ?? '—'}</Text>
            </View>
          </View>
        </View>

        {actionFeedback.text ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              padding: 12,
              borderRadius: 12,
              borderWidth: 1,
              backgroundColor: actionFeedback.type === 'error' ? '#FEF2F2' : '#DCFCE7',
              borderColor: actionFeedback.type === 'error' ? '#FECACA' : '#86EFAC',
            }}
          >
            <MaterialCommunityIcons
              name={actionFeedback.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'}
              size={18}
              color={actionFeedback.type === 'error' ? '#DC2626' : '#15803D'}
            />
            <Text
              style={{
                flex: 1,
                fontSize: 13,
                fontWeight: '700',
                color: actionFeedback.type === 'error' ? '#B91C1C' : '#15803D',
              }}
            >
              {actionFeedback.text}
            </Text>
          </View>
        ) : null}

        {currentStepIdx >= 0 ? (
          <View style={styles.stepperCard}>
            {steps.map((label, idx) => {
              const done = idx < currentStepIdx;
              const active = idx === currentStepIdx;
              return (
                <View key={label} style={styles.stepperItem}>
                  <View
                    style={[
                      styles.stepperDot,
                      done && styles.stepperDotDone,
                      active && styles.stepperDotActive,
                    ]}
                  >
                    {done ? (
                      <MaterialCommunityIcons name="check" size={12} color="#FFFFFF" />
                    ) : (
                      <Text style={[styles.stepperNum, active && styles.stepperNumActive]}>{idx + 1}</Text>
                    )}
                  </View>
                  <Text
                    style={[styles.stepperLabel, (done || active) && styles.stepperLabelActive]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}

        
        {booking.status === 'SETTLED' && (<Card style={[styles.card, { backgroundColor: '#E8F5E9', borderColor: '#81C784', borderWidth: 1 }]} mode="elevated">
            <Card.Content style={{ gap: 6 }}>
              <View style={styles.headerRow}>
                <Text variant="titleMedium" style={{ fontWeight: '800', color: '#1B5E20' }}>
                  🤝 {t('Escrow Settlement Complete')}
                </Text>
                <Chip icon="check-all" compact style={{ backgroundColor: '#C8E6C9' }}>
                  {t('Settled')}
                </Chip>
              </View>
              <Divider style={{ marginVertical: 6 }}/>
              <View style={styles.scheduleRow}>
                <Text variant="bodyMedium" style={{ color: '#616161' }}>{t('Owner Payout Released:')}</Text>
                <Text variant="bodyMedium" style={{ fontWeight: '800', color: '#1B5E20' }}>
                  ₹{((booking.finalChargeReleasedPaise || 0) / 100).toFixed(0)}
                </Text>
              </View>
              <View style={styles.scheduleRow}>
                <Text variant="bodyMedium" style={{ color: '#616161' }}>{t('Renter Safe Deposit Refund:')}</Text>
                <Text variant="bodyMedium" style={{ fontWeight: '800', color: '#1565C0' }}>
                  ₹{((booking.depositRefundedPaise || 0) / 100).toFixed(0)}
                </Text>
              </View>
              {booking.settledAt && (<Text variant="labelSmall" style={{ color: '#757575', marginTop: 4 }}>
                  {t('Settled on {{date}}', { date: formatDate(booking.settledAt.toString()) })}
                </Text>)}
            </Card.Content>
          </Card>)}

        
        {booking.status === 'RETURNED' && (<Card style={[styles.card, { backgroundColor: '#F1F8E9', borderColor: '#A5D6A7', borderWidth: 1 }]} mode="elevated">
            <Card.Content>
              <Text variant="titleSmall" style={{ fontWeight: '800', color: '#2E7D32', marginBottom: 4 }}>
                {t('Ready for Escrow Settlement')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#33691E', marginBottom: 12 }}>
                {t('Both parties have returned and verified the item. Tapping settle executes automated escrow releases to owner and deposit refund to renter.')}
              </Text>
              <Button mode="contained" buttonColor="#2E7D32" icon="cash-check" loading={settleMutation.isPending} onPress={() => {
                if (Platform.OS === 'web') {
                    settleMutation.mutate();
                    return;
                }
                Alert.alert(t('Execute Settlement'), t('Release rental earnings to owner and refund safe deposit to renter?'), [
                    { text: t('Cancel'), style: 'cancel' },
                    { text: t('Settle Escrow'), onPress: () => settleMutation.mutate() },
                ]);
            }}>
                {t('Execute Escrow Settlement')}
              </Button>
            </Card.Content>
          </Card>)}

        
        {(booking.status === 'IN_USE' || booking.status === 'OVERDUE') && (<Card style={[
                styles.card,
                timeLeft.isOverdue || booking.status === 'OVERDUE'
                    ? styles.overdueCard
                    : timeLeft.totalSeconds < 900
                        ? styles.warningCard
                        : styles.activeTimerCard,
            ]} mode="elevated">
            <Card.Content>
              <View style={styles.timerHeader}>
                <Text variant="labelSmall" style={[
                styles.timerSubtitle,
                {
                    color: timeLeft.isOverdue
                        ? '#B71C1C'
                        : timeLeft.totalSeconds < 900
                            ? '#E65100'
                            : '#1B5E20',
                },
            ]}>
                  {timeLeft.isOverdue ? `⚠️ ${t('OVERDUE FOR RETURN')}` : `⏱️ ${t('RENTAL TIME REMAINING')}`}
                </Text>
                <Chip compact style={{
                backgroundColor: timeLeft.isOverdue
                    ? '#FFCDD2'
                    : timeLeft.totalSeconds < 900
                        ? '#FFE0B2'
                        : '#C8E6C9',
            }}>
                  {timeLeft.isOverdue ? t('Overtime') : t('Active')}
                </Chip>
              </View>

              <Text variant="displaySmall" style={[
                styles.timerDigits,
                {
                    color: timeLeft.isOverdue
                        ? '#C62828'
                        : timeLeft.totalSeconds < 900
                            ? '#E65100'
                            : '#2E7D32',
                },
            ]}>
                {String(timeLeft.hours).padStart(2, '0')}:
                {String(timeLeft.minutes).padStart(2, '0')}:
                {String(timeLeft.seconds).padStart(2, '0')}
              </Text>

              <Divider style={{ marginVertical: 8 }}/>

              <View style={styles.scheduleRow}>
                <Text variant="bodySmall" style={{ color: '#616161' }}>
                  {t('Handover clock started:')}
                </Text>
                <Text variant="bodySmall" style={{ fontWeight: '600' }}>
                  {booking.actualStartAt ? formatTime(booking.actualStartAt) : '—'}
                </Text>
              </View>

              <View style={styles.scheduleRow}>
                <Text variant="bodySmall" style={{ color: '#616161' }}>
                  {t('Scheduled return deadline:')}
                </Text>
                <Text variant="bodySmall" style={{
                fontWeight: '700',
                color: timeLeft.isOverdue ? '#C62828' : '#212121',
            }}>
                  {formatDate(booking.effectiveEndAt || booking.expectedEndAt)}
                </Text>
              </View>

              {timeLeft.totalSeconds > 0 && timeLeft.totalSeconds <= 3600 && (<View style={styles.reminderBanner}>
                  <Text variant="bodySmall" style={{ color: '#E65100', fontWeight: '600' }}>
                    🔔 {t('Reminder: Less than 1 hour remaining! Prepare to return or request an extension.')}
                  </Text>
                </View>)}
            </Card.Content>
          </Card>)}

        {['ACCEPTED', 'PICKUP_PENDING', 'IN_USE', 'OVERDUE', 'RETURN_PENDING', 'RETURNED', 'SETTLED', 'CANCELLED'].includes(booking.status) && (() => {
            const remStatus = booking.status === 'OVERDUE'
                ? 'OVERDUE'
                : (booking.status === 'RETURNED' || booking.status === 'SETTLED')
                    ? 'RETURNED'
                    : booking.status === 'CANCELLED'
                        ? 'CANCELLED'
                        : (booking.reminderStatus || 'NONE');
            const badgeMeta = remStatus === 'SENT'
                ? { label: t('Reminder Sent'), bg: '#DBEAFE', text: '#1D4ED8', icon: 'bell-check-outline' }
                : remStatus === 'SCHEDULED'
                    ? { label: t('Reminder Scheduled'), bg: '#FEF3C7', text: '#B45309', icon: 'bell-ring-outline' }
                    : remStatus === 'OVERDUE'
                        ? { label: t('Overdue'), bg: '#FEE2E2', text: '#B91C1C', icon: 'bell-alert-outline' }
                        : remStatus === 'RETURNED'
                            ? { label: t('Returned'), bg: '#DCFCE7', text: '#15803D', icon: 'check-circle-outline' }
                            : remStatus === 'CANCELLED'
                                ? { label: t('Cancelled'), bg: '#F1F5F9', text: '#64748B', icon: 'bell-off-outline' }
                                : { label: t('No Reminder'), bg: '#F1F5F9', text: '#64748B', icon: 'bell-outline' };
            const ruleLabel = booking.reminderRule === 'ONE_DAY_BEFORE'
                ? t('24h before return (> 24h rental)')
                : booking.reminderRule === 'TWENTY_PERCENT_REMAINING'
                    ? (booking.reminderLeadLabel
                        ? `${t('When 20% remains')} (${booking.reminderLeadLabel} ${t('before return')})`
                        : t('When 20% time remains (≤ 24h rental)'))
                    : '—';
            const liveRemainingText = (booking.status === 'IN_USE' || booking.status === 'OVERDUE')
                ? (timeLeft.isOverdue || booking.status === 'OVERDUE'
                    ? `${t('Overdue by')} ${timeLeft.hours}h ${timeLeft.minutes}m`
                    : `${timeLeft.hours}h ${timeLeft.minutes}m`)
                : (booking.hasNotStarted
                    ? (booking.startsInLabel
                        ? `${booking.totalDurationLabel || '—'} (${t('Starts in')} ${booking.startsInLabel})`
                        : `${booking.totalDurationLabel || '—'} (${t('Not started yet')})`)
                    : (booking.remainingLabel || '—'));
            return (
              <Card style={[styles.card, { borderColor: '#E2E8F0', borderWidth: 1 }]} mode="elevated">
                <Card.Content style={{ gap: 6 }}>
                  <View style={styles.headerRow}>
                    <Text variant="titleSmall" style={{ fontWeight: '800', color: '#0F172A' }}>
                      🔔 {t('Smart Expiry Reminder')}
                    </Text>
                    <Chip icon={badgeMeta.icon} compact style={{ backgroundColor: badgeMeta.bg }} textStyle={{ color: badgeMeta.text, fontWeight: '700', fontSize: 11 }}>
                      {badgeMeta.label}
                    </Chip>
                  </View>
                  <Divider style={{ marginVertical: 4 }}/>
                  <View style={styles.scheduleRow}>
                    <Text variant="bodySmall" style={{ color: '#64748B' }}>{t('Rental Start:')}</Text>
                    <Text variant="bodySmall" style={{ fontWeight: '700', color: '#0F172A' }}>
                      {formatDate(booking.actualStartAt || booking.startAt)}
                    </Text>
                  </View>
                  <View style={styles.scheduleRow}>
                    <Text variant="bodySmall" style={{ color: '#64748B' }}>{t('Rental End:')}</Text>
                    <Text variant="bodySmall" style={{ fontWeight: '700', color: remStatus === 'OVERDUE' ? '#B91C1C' : '#0F172A' }}>
                      {formatDate(booking.effectiveEndAt || booking.expectedEndAt)}
                    </Text>
                  </View>
                  <View style={styles.scheduleRow}>
                    <Text variant="bodySmall" style={{ color: '#64748B' }}>{t('Total Duration:')}</Text>
                    <Text variant="bodySmall" style={{ fontWeight: '700', color: '#0F172A' }}>
                      {booking.totalDurationLabel || '—'}
                    </Text>
                  </View>
                  <View style={styles.scheduleRow}>
                    <Text variant="bodySmall" style={{ color: '#64748B' }}>{t('Remaining Time:')}</Text>
                    <Text variant="bodySmall" style={{ fontWeight: '700', color: remStatus === 'OVERDUE' ? '#B91C1C' : booking.hasNotStarted ? '#475569' : '#15803D' }}>
                      {liveRemainingText}
                    </Text>
                  </View>
                  <View style={styles.scheduleRow}>
                    <Text variant="bodySmall" style={{ color: '#64748B' }}>{t('Reminder Rule:')}</Text>
                    <Text variant="bodySmall" style={{ fontWeight: '600', color: '#334155', flexShrink: 1, textAlign: 'right' }}>
                      {ruleLabel}
                    </Text>
                  </View>
                  <View style={styles.scheduleRow}>
                    <Text variant="bodySmall" style={{ color: '#64748B' }}>
                      {booking.reminderSentAt ? t('Reminder Sent At:') : t('Next Reminder Time:')}
                    </Text>
                    <Text variant="bodySmall" style={{ fontWeight: '700', color: '#1D4ED8', flexShrink: 1, textAlign: 'right' }}>
                      {booking.reminderSentAt
                          ? formatDate(booking.reminderSentAt)
                          : (booking.reminderScheduledAt
                              ? `${formatDate(booking.reminderScheduledAt)}${booking.reminderLeadLabel ? ` (${booking.reminderLeadLabel} ${t('before end')})` : ''}`
                              : '—')}
                    </Text>
                  </View>
                </Card.Content>
              </Card>
            );
        })()}

        
        {((booking.finalRentalChargePaise != null && booking.billedUnits != null) ||
            booking.status === 'RETURNED' ||
            booking.status === 'SETTLED' ||
            booking.status === 'RETURN_PENDING') && (<Card style={[styles.card, { backgroundColor: '#F1F8E9', borderColor: '#C5E1A5', borderWidth: 1 }]} mode="elevated">
            <Card.Content style={{ gap: 6 }}>
              <View style={styles.headerRow}>
                <Text variant="titleSmall" style={{ fontWeight: '700', color: '#33691E' }}>
                  {t('Time-Based Final Charge')}
                </Text>
                <Chip compact style={{ backgroundColor: '#DCEDC8' }}>
                  {booking.billedUnits ?? booking.bookedUnits} {booking.billingUnit === 'HOUR' ? t('hrs') : t('days')} {t('billed')}
                </Chip>
              </View>

              <Divider style={{ marginVertical: 6 }}/>

              <View style={styles.scheduleRow}>
                <Text variant="bodySmall" style={{ color: '#616161' }}>{t('Booked Duration:')}</Text>
                <Text variant="bodySmall" style={{ fontWeight: '600' }}>
                  {booking.bookedUnits} {booking.billingUnit === 'HOUR' ? t('hour(s)') : t('day(s)')}
                </Text>
              </View>

              <View style={styles.scheduleRow}>
                <Text variant="bodySmall" style={{ color: '#616161' }}>{t('Actual Billed Usage:')}</Text>
                <Text variant="bodySmall" style={{ fontWeight: '700', color: '#1B5E20' }}>
                  {booking.billedUnits ?? booking.bookedUnits} {booking.billingUnit === 'HOUR' ? t('hour(s)') : t('day(s)')} ({t('15m grace applied')})
                </Text>
              </View>

              <View style={styles.scheduleRow}>
                <Text variant="bodySmall" style={{ color: '#616161' }}>{t('Final Rental Charge:')}</Text>
                <Text variant="bodySmall" style={{ fontWeight: '800', color: '#1565C0' }}>
                  ₹{((booking.finalRentalChargePaise || booking.chargeCalculation.chargePaise) / 100).toFixed(0)}
                </Text>
              </View>

              
              {(booking.earlyRefundPaise || 0) > 0 && (<View style={styles.earlyRefundBanner}>
                  <Text variant="bodySmall" style={{ color: '#1B5E20', fontWeight: '700' }}>
                    🎉 {t('Early Return: ₹{{amount}} refunded for unused time!', { amount: ((booking.earlyRefundPaise || 0) / 100).toFixed(0) })}
                  </Text>
                </View>)}

              
              {(booking.overtimeChargePaise || 0) > 0 && (<View style={styles.overtimeBanner}>
                  <Text variant="bodySmall" style={{ color: '#B71C1C', fontWeight: '700' }}>
                    ⏰ {t('Late Return: ₹{{amount}} overtime fee', { amount: ((booking.overtimeChargePaise || 0) / 100).toFixed(0) })}
                  </Text>
                  {booking.overtimePaid ? (<Chip compact icon="check" style={{ backgroundColor: '#C8E6C9', marginTop: 4 }}>
                      {t('Overtime Settled')} ({booking.overtimePaymentMethod?.replace(/_/g, ' ')})
                    </Chip>) : (<Text variant="labelSmall" style={{ color: '#C62828', marginTop: 2 }}>
                      {t('Payment due before return completion')}
                    </Text>)}
                </View>)}

              
              {isRenter && (booking.overtimeChargePaise || 0) > 0 && !booking.overtimePaid && (<View style={{ gap: 8, marginTop: 8 }}>
                  <Text variant="bodySmall" style={{ fontWeight: '600' }}>
                    {t('Select Overtime Payment Option:')}
                  </Text>
                  <View style={styles.actionRow}>
                    <Button mode="contained-tonal" style={{ flex: 1 }} loading={payOvertimeMutation.isPending} onPress={() => payOvertimeMutation.mutate('DEDUCT_FROM_DEPOSIT')}>
                      {t('Deduct from Deposit')}
                    </Button>
                    <Button mode="contained" buttonColor="#1565C0" style={{ flex: 1 }} loading={payOvertimeMutation.isPending} onPress={() => payOvertimeMutation.mutate('DIRECT_PAYMENT')}>
                      {t('Pay Directly')}
                    </Button>
                  </View>
                </View>)}
            </Card.Content>
          </Card>)}

        
        {((booking.pickupPhotos && booking.pickupPhotos.length > 0) ||
            (booking.returnPhotos && booking.returnPhotos.length > 0)) && (<Card style={styles.card} mode="outlined">
            <Card.Content>
              <Text variant="titleSmall" style={styles.sectionTitle}>
                {t('Condition Verification (Pickup vs. Return)')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#757575', marginBottom: 8 }}>
                {t('Compare photos taken at handover with photos taken upon return.')}
              </Text>

              <View style={styles.comparisonGrid}>
                
                <View style={styles.compColumn}>
                  <Text variant="labelSmall" style={styles.compLabel}>{t('PICKUP CONDITION')}</Text>
                  {booking.pickupPhotos && booking.pickupPhotos.length > 0 ? (<ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      {booking.pickupPhotos.map((p, idx) => (<View key={idx} style={styles.compPhotoCard}>
                          <Image source={{ uri: p.url }} style={styles.compPhoto}/>
                          <Text variant="labelSmall" style={styles.compTime}>
                            {formatTime(p.timestamp)}
                          </Text>
                        </View>))}
                    </ScrollView>) : (<Text variant="bodySmall" style={{ color: '#9E9E9E', fontStyle: 'italic' }}>
                      {t('No pickup photos')}
                    </Text>)}
                </View>

                
                <View style={styles.compColumn}>
                  <Text variant="labelSmall" style={styles.compLabel}>{t('RETURN CONDITION')}</Text>
                  {booking.returnPhotos && booking.returnPhotos.length > 0 ? (<ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      {booking.returnPhotos.map((p, idx) => (<View key={idx} style={styles.compPhotoCard}>
                          <Image source={{ uri: p.url }} style={styles.compPhoto}/>
                          <Text variant="labelSmall" style={styles.compTime}>
                            {formatTime(p.timestamp)}
                          </Text>
                        </View>))}
                    </ScrollView>) : (<Text variant="bodySmall" style={{ color: '#9E9E9E', fontStyle: 'italic' }}>
                      {hasMinReturnPhotos ? t('Photos loaded') : t('Awaiting return photos')}
                    </Text>)}
                </View>
              </View>

              
              {isOwner && (booking.status === 'IN_USE' || booking.status === 'RETURN_PENDING') && (<Button mode="contained-tonal" icon="camera" style={{ marginTop: 10 }} onPress={() => setReturnPhotoDialogVisible(true)}>
                  {ownerReturnPhotos.length < 2
                    ? t('Snap Return Photo ({{count}}/2 uploaded)', { count: ownerReturnPhotos.length })
                    : t('Add Another Return Photo')}
                </Button>)}
            </Card.Content>
          </Card>)}

        
        {isOwner && (booking.status === 'IN_USE' || booking.status === 'RETURN_PENDING') && (<Card style={[styles.card, { backgroundColor: '#EDE7F6' }]} mode="outlined">
            <Card.Content>
              <Text variant="titleSmall" style={{ fontWeight: '700', color: '#4A148C', marginBottom: 4 }}>
                {t('Confirm Return & Condition')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#6A1B9A', marginBottom: 10 }}>
                {hasMinReturnPhotos
                ? t('Verify the item condition against the pickup baseline and confirm good condition to complete return.')
                : t('You must snap at least 2 return photos of the item before you can confirm return.')}
              </Text>
              <View style={styles.actionRow}>
                <Button mode="contained" buttonColor="#2E7D32" icon="check-circle" style={{ flex: 1 }} disabled={!hasMinReturnPhotos || confirmReturnMutation.isPending} loading={confirmReturnMutation.isPending} onPress={() => confirmReturnMutation.mutate({ condition: 'GOOD' })}>
                  {t('Good Condition')}
                </Button>
              </View>
            </Card.Content>
          </Card>)}

        
        {isRenter && booking.status === 'RETURNED' && !booking.renterSatisfactionConfirmed && (<Card style={[styles.card, { backgroundColor: '#E8F5E9' }]} mode="outlined">
            <Card.Content>
              <Text variant="titleSmall" style={{ fontWeight: '700', color: '#1B5E20', marginBottom: 4 }}>
                {t('Confirm Rental Satisfaction')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#2E7D32', marginBottom: 10 }}>
                {t('The item has been returned and verified by the owner. Tap below to confirm satisfaction and finalize settlement.')}
              </Text>
              <Button mode="contained" buttonColor="#1B5E20" icon="thumb-up" loading={renterConfirmMutation.isPending} onPress={() => renterConfirmMutation.mutate()}>
                {t('Confirm Satisfaction')}
              </Button>
            </Card.Content>
          </Card>)}

        
        {(booking.status === 'RETURNED' || booking.status === 'SETTLED') && (<Card style={styles.card} mode="outlined">
            <Card.Content style={{ gap: 8 }}>
              <View style={styles.headerRow}>
                <Text variant="titleSmall" style={styles.sectionTitle}>
                  {t('Ratings & Reviews')}
                </Text>
                {!myRating && (<Button mode="contained-tonal" compact icon="star" onPress={() => setRatingDialogVisible(true)}>
                    {t('Rate')}
                  </Button>)}
              </View>

              {ratings.length > 0 ? (ratings.map((r, idx) => (<View key={idx} style={styles.ratingRow}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text variant="bodyMedium" style={{ fontWeight: '700' }}>
                        <TranslatedText>{typeof r.raterId === 'object' ? r.raterId.username : t('Neighbour')}</TranslatedText> ({translateIfKnown(r.raterRole, t(r.raterRole))})
                      </Text>
                      <Text style={{ color: '#F57F17', fontWeight: '800' }}>
                        {'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)}
                      </Text>
                    </View>
                    {r.comment ? (<TranslatedText variant="bodySmall" style={{ color: '#616161', marginTop: 2 }}>
                        "{r.comment}"
                      </TranslatedText>) : null}
                  </View>))) : (<Text variant="bodySmall" style={{ color: '#9E9E9E', fontStyle: 'italic' }}>
                  {t('No reviews submitted yet. Rate your neighbour to build community trust!')}
                </Text>)}
            </Card.Content>
          </Card>)}

        
        {booking.status === 'IN_USE' && (<Card style={styles.card} mode="outlined">
            <Card.Content>
              <Text variant="titleSmall" style={styles.sectionTitle}>
                {t('Need More Time? (Extension)')}
              </Text>

              
              {(!booking.extension ||
                booking.extension.status === 'NONE' ||
                booking.extension.status === 'DECLINED') && (<View>
                  <Text variant="bodySmall" style={{ color: '#757575', marginBottom: 10 }}>
                    {t('You can request extra hours or days before the return time if the item is not booked by a neighbour.')}
                  </Text>
                  {booking.extension?.status === 'DECLINED' && (<Text variant="bodySmall" style={{ color: '#C62828', marginBottom: 6 }}>
                      {t('Previous extension request was declined by the owner.')}
                    </Text>)}
                  {isRenter && (<Button mode="outlined" icon="clock-plus-outline" onPress={() => setExtensionDialogVisible(true)}>
                      {t('Request Extension')}
                    </Button>)}
                </View>)}

              
              {booking.extension?.status === 'PENDING' && (<View style={styles.extPendingBox}>
                  <Text variant="bodyMedium" style={{ fontWeight: '700', color: '#E65100' }}>
                    {t('Extension Requested: +{{units}} {{unit}}', {
                    units: booking.extension.requestedUnits,
                    unit: booking.billingUnit === 'HOUR' ? t('hour(s)') : t('day(s)'),
                })}
                  </Text>
                  <Text variant="bodySmall" style={{ color: '#616161', marginVertical: 4 }}>
                    {t('Additional cost:')} ₹{(booking.extension.additionalChargePaise / 100).toFixed(0)}
                  </Text>

                  
                  {isOwner ? (<View style={styles.actionRow}>
                      <Button mode="outlined" textColor="#D32F2F" style={{ flex: 1 }} loading={respondExtensionMutation.isPending} onPress={() => respondExtensionMutation.mutate('DECLINE')}>
                        {t('Decline')}
                      </Button>
                      <Button mode="contained" buttonColor="#2E7D32" style={{ flex: 1 }} loading={respondExtensionMutation.isPending} onPress={() => respondExtensionMutation.mutate('APPROVE')}>
                        {t('Approve')}
                      </Button>
                    </View>) : (<Text variant="bodySmall" style={{ color: '#E65100', fontStyle: 'italic' }}>
                      {t('Waiting for owner approval...')}
                    </Text>)}
                </View>)}

              
              {booking.extension?.status === 'APPROVED' && (<View style={styles.extApprovedBox}>
                  <Text variant="bodyMedium" style={{ fontWeight: '700', color: '#1B5E20' }}>
                    {t('Extension Approved by Owner!')}
                  </Text>
                  <Text variant="bodySmall" style={{ color: '#2E7D32', marginVertical: 4 }}>
                    {t('Pay ₹{{amount}} into escrow to extend your return deadline by +{{units}} {{unit}}.', {
                    amount: (booking.extension.additionalChargePaise / 100).toFixed(0),
                    units: booking.extension.requestedUnits,
                    unit: booking.billingUnit === 'HOUR' ? t('hour(s)') : t('day(s)'),
                })}
                  </Text>

                  {isRenter && (<Button mode="contained" buttonColor="#1B5E20" icon="cash-check" loading={payExtensionMutation.isPending} onPress={() => payExtensionMutation.mutate()} style={{ marginTop: 6 }}>
                      {t('Pay ₹{{amount}} & Lock Extra Time', { amount: (booking.extension.additionalChargePaise / 100).toFixed(0) })}
                    </Button>)}
                </View>)}

              
              {booking.extension?.status === 'PAID' && (<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Chip icon="check-decagram" compact style={{ backgroundColor: '#E8F5E9' }}>
                    {t('Extension Active')} (+{booking.extension.requestedUnits}{' '}
                    {booking.billingUnit === 'HOUR' ? t('hrs') : t('days')})
                  </Chip>
                  <Text variant="bodySmall" style={{ color: '#2E7D32' }}>
                    {t('Total booked:')} {booking.bookedUnits}{' '}
                    {booking.billingUnit === 'HOUR' ? t('hrs') : t('days')}
                  </Text>
                </View>)}
            </Card.Content>
          </Card>)}

        
        {isRenter && booking.status === 'PICKUP_PENDING' && (
          <Card style={[styles.card, { backgroundColor: hasMinPickupPhotos ? '#F0FDF4' : '#EFF6FF', borderColor: hasMinPickupPhotos ? '#BBF7D0' : '#BFDBFE', borderWidth: 1 }]} mode="outlined">
            <Card.Content>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text variant="titleSmall" style={{ fontWeight: '800', color: hasMinPickupPhotos ? '#166534' : '#1E3A8A' }}>
                  {hasMinPickupPhotos ? t('Ready for Owner Handover') : t('Step 1: Upload Pickup Condition Photos')}
                </Text>
                <View style={{ backgroundColor: hasMinPickupPhotos ? '#DCFCE7' : '#DBEAFE', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: hasMinPickupPhotos ? '#166534' : '#1E40AF' }}>
                    {renterPhotos.length}/2 {t('Photos')}
                  </Text>
                </View>
              </View>
              <Text variant="bodySmall" style={{ color: hasMinPickupPhotos ? '#15803D' : '#1E40AF', marginBottom: 12, lineHeight: 19 }}>
                {hasMinPickupPhotos
                  ? t('Pickup baseline photos are uploaded. Meet the owner to collect the item — the owner will tap Confirm Handover to start your rental clock.')
                  : `${t('Before the owner can hand over the item and start the rental clock, upload at least 2 pickup condition photos to protect your')} ₹${(booking.chargeCalculation.depositPaise / 100).toFixed(0)} ${t('safe deposit.')}`}
              </Text>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  backgroundColor: hasMinPickupPhotos ? '#15803D' : '#1D4ED8',
                  borderRadius: 12,
                  paddingVertical: 12,
                }}
                activeOpacity={0.85}
                onPress={() => setPhotoDialogVisible(true)}
              >
                <MaterialCommunityIcons name="camera-plus-outline" size={18} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>
                  {renterPhotos.length < 2
                    ? `${t('Snap Pickup Photo')} (${renterPhotos.length}/2)`
                    : t('Add Another Pickup Photo')}
                </Text>
              </TouchableOpacity>
            </Card.Content>
          </Card>
        )}

        {isOwner && booking.status === 'PICKUP_PENDING' && (<Card style={[styles.card, { backgroundColor: '#E8F5E9' }]} mode="outlined">
            <Card.Content>
              <Text variant="titleSmall" style={{ fontWeight: '700', color: '#1B5E20', marginBottom: 4 }}>
                {t('Confirm Handover to Renter')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#2E7D32', marginBottom: 10 }}>
                {hasMinPickupPhotos
                ? t('Renter has uploaded condition photos. Once the item is physically handed over, confirm to start the rental clock.')
                : t('Waiting for renter to upload at least 2 condition photos of the item before you can confirm handover.')}
              </Text>
              <Button mode="contained" buttonColor="#1B5E20" icon="handshake" disabled={!hasMinPickupPhotos || confirmHandoverMutation.isPending} loading={confirmHandoverMutation.isPending} onPress={() => {
                if (Platform.OS === 'web') {
                    confirmHandoverMutation.mutate();
                    return;
                }
                Alert.alert(t('Confirm Handover'), t('Confirm that you have handed over the item to the renter? The rental clock will start immediately.'), [
                    { text: t('Cancel'), style: 'cancel' },
                    { text: t('Confirm & Start Clock'), onPress: () => confirmHandoverMutation.mutate() },
                ]);
            }}>
                {t('Confirm Handover & Start Clock')}
              </Button>
            </Card.Content>
          </Card>)}

        
        <View style={styles.twoColGrid}>
        <Card style={[styles.card, styles.gridCard]} mode="outlined">
          <Card.Content style={{ gap: 8 }}>
            <View style={styles.cardIconHeader}>
              <View style={[styles.miniIconBadge, { backgroundColor: '#E0F2FE' }]}>
                <MaterialCommunityIcons name="calendar-clock" size={17} color="#0369A1" />
              </View>
              <Text variant="titleSmall" style={styles.sectionTitle}>{t('Booking Schedule')}</Text>
            </View>
            <View style={styles.scheduleRow}>
              <Text variant="bodyMedium" style={styles.scheduleLabel}>{t('Duration')}</Text>
              <Text variant="bodyMedium" style={styles.scheduleVal}>
                {booking.bookedUnits} {booking.billingUnit === 'HOUR'
            ? (booking.bookedUnits > 1 ? t('hours') : t('hour'))
            : (booking.bookedUnits > 1 ? t('days') : t('day'))}
              </Text>
            </View>
            <View style={styles.scheduleRow}>
              <Text variant="bodyMedium" style={styles.scheduleLabel}>{t('Starts')}</Text>
              <Text variant="bodyMedium" style={styles.scheduleVal}>
                {formatDate(booking.startAt)}
              </Text>
            </View>
            <View style={styles.scheduleRow}>
              <Text variant="bodyMedium" style={styles.scheduleLabel}>{t('Expected End')}</Text>
              <Text variant="bodyMedium" style={styles.scheduleVal}>
                {formatDate(booking.effectiveEndAt || booking.expectedEndAt)}
              </Text>
            </View>
            {booking.status === 'REQUESTED' && (<View style={styles.deadlineBox}>
                <Text style={styles.deadlineLabel}>{t('Owner must respond by')}</Text>
                <Text style={styles.deadlineVal}>{formatDate(booking.expiresAt)}</Text>
              </View>)}
          </Card.Content>
        </Card>

        
        <Card style={[styles.card, styles.gridCard]} mode="outlined">
          <Card.Content style={{ gap: 6 }}>
            <View style={styles.cardIconHeader}>
              <View style={[styles.miniIconBadge, { backgroundColor: '#DCFCE7' }]}>
                <MaterialCommunityIcons name="shield-lock-outline" size={17} color="#15803D" />
              </View>
              <Text variant="titleSmall" style={styles.sectionTitle}>{t('Payment Breakdown')}</Text>
            </View>
            <View style={styles.chargeRow}>
              <Text variant="bodyMedium" style={styles.scheduleLabel}>
                ₹{formatLocaleNumber(booking.ratePerUnitPaise / 100)} ×{' '}
                {booking.bookedUnits}{' '}
                {booking.billingUnit === 'HOUR' ? t('hr') : t('day')}
              </Text>
              <Text variant="bodyMedium" style={styles.chargeAmt}>
                ₹{formatLocaleNumber(booking.chargeCalculation.chargePaise / 100)}
              </Text>
            </View>
            <View style={styles.chargeRow}>
              <Text variant="bodyMedium" style={{ color: '#15803D', flexShrink: 1 }}>
                {t('+ Refundable Safe Deposit')}
              </Text>
              <Text variant="bodyMedium" style={[styles.chargeAmt, { color: '#15803D' }]}>
                ₹{formatLocaleNumber(booking.chargeCalculation.depositPaise / 100)}
              </Text>
            </View>
            <Divider style={{ marginVertical: 6 }}/>
            <View style={styles.chargeRow}>
              <Text variant="titleSmall" style={{ fontWeight: '800', color: '#0F172A', flexShrink: 1 }}>
                {booking.status === 'REQUESTED' || booking.status === 'ACCEPTED'
                  ? t('Total Escrow Amount')
                  : t('Total Held in Escrow')}
              </Text>
              <Text variant="titleSmall" style={[styles.chargeAmt, { fontWeight: '800', color: '#15803D' }]}>
                ₹{formatLocaleNumber(booking.chargeCalculation.totalPaise / 100)}
              </Text>
            </View>

            {booking.escrowHoldKey && (<Chip icon="shield-lock" compact style={{ marginTop: 8, backgroundColor: '#DCFCE7', alignSelf: 'flex-start' }}>
                {t('Held Securely in Escrow')}
              </Chip>)}
            {['PAID_IN_ESCROW', 'PICKUP_PENDING', 'IN_USE', 'RETURN_PENDING', 'RETURNED', 'SETTLED', 'OVERDUE'].includes(booking.status) && (
              <Button
                mode="outlined"
                icon="file-pdf-box"
                loading={downloadingReceipt}
                disabled={downloadingReceipt}
                style={{ marginTop: 10, borderColor: '#15803D' }}
                textColor="#15803D"
                onPress={handleDownloadReceipt}
              >
                {t('Download Payment Receipt (PDF)')}
              </Button>
            )}
          </Card.Content>
        </Card>
        </View>

        
        {isOwner && booking.status === 'REQUESTED' && (
          <Card style={[styles.card, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', borderWidth: 1 }]} mode="outlined">
            <Card.Content>
              <View style={[styles.cardIconHeader, { marginBottom: 4 }]}>
                <View style={[styles.miniIconBadge, { backgroundColor: '#DCFCE7' }]}>
                  <MaterialCommunityIcons name="calendar-check-outline" size={17} color="#15803D" />
                </View>
                <Text variant="titleSmall" style={{ fontWeight: '800', color: '#14532D' }}>
                  {t('Action Required: Respond to Request')}
                </Text>
              </View>
              <Text variant="bodySmall" style={{ color: '#166534', marginBottom: 14, lineHeight: 19 }}>
                {`${t('Accepting locks this slot. The renter will then pay')} ₹${formatLocaleNumber(booking.chargeCalculation.totalPaise / 100)} ${t('into escrow before pickup.')}`}
              </Text>
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: '#FECACA',
                    borderRadius: 12,
                    paddingVertical: 12,
                    opacity: respondMutation.isPending ? 0.7 : 1,
                  }}
                  activeOpacity={0.85}
                  disabled={respondMutation.isPending}
                  onPress={() => {
                    if (Platform.OS === 'web') {
                      respondMutation.mutate('DECLINE');
                      return;
                    }
                    Alert.alert(t('Decline Booking'), t('Decline this rental request?'), [
                      { text: t('No'), style: 'cancel' },
                      {
                        text: t('Decline'),
                        style: 'destructive',
                        onPress: () => respondMutation.mutate('DECLINE'),
                      },
                    ]);
                  }}
                >
                  <MaterialCommunityIcons name="close-circle-outline" size={17} color="#DC2626" />
                  <Text style={{ color: '#DC2626', fontWeight: '700', fontSize: 14 }}>{t('Decline')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: '#15803D',
                    borderRadius: 12,
                    paddingVertical: 12,
                    opacity: respondMutation.isPending ? 0.7 : 1,
                  }}
                  activeOpacity={0.85}
                  disabled={respondMutation.isPending}
                  onPress={() => respondMutation.mutate('ACCEPT')}
                >
                  {respondMutation.isPending ? (
                    <ActivityIndicator size={16} color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="check-circle-outline" size={17} color="#FFFFFF" />
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>{t('Accept Request')}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </Card.Content>
          </Card>
        )}

        
        {isRenter && booking.status === 'ACCEPTED' && (<Card style={[styles.card, { backgroundColor: '#E8F5E9' }]} mode="outlined">
            <Card.Content>
              <Text variant="titleSmall" style={{ fontWeight: '700', color: '#1B5E20', marginBottom: 6 }}>
                {t('Owner Accepted — Complete Payment')}
              </Text>
              <Text variant="bodySmall" style={{ color: '#2E7D32', marginBottom: 10 }}>
                {`₹${formatLocaleNumber(booking.chargeCalculation.totalPaise / 100)} ${t('will be held safely in escrow until the item is returned and verified.')}`}
              </Text>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  backgroundColor: '#1B5E20',
                  borderRadius: 12,
                  paddingVertical: 13,
                  opacity: payMutation.isPending ? 0.7 : 1,
                }}
                activeOpacity={0.85}
                disabled={payMutation.isPending}
                onPress={() => {
                  setActionFeedback({ type: '', text: '' });
                  if (Platform.OS === 'web') {
                      payMutation.mutate();
                      return;
                  }
                  Alert.alert(t('Confirm Payment'), `${t('Pay')} ₹${formatLocaleNumber(booking.chargeCalculation.totalPaise / 100)} ${t('into escrow to confirm your slot?')}`, [
                      { text: t('Cancel'), style: 'cancel' },
                      { text: t('Pay & Confirm'), onPress: () => payMutation.mutate() },
                  ]);
                }}
              >
                {payMutation.isPending ? (
                  <ActivityIndicator size={16} color="#FFFFFF" />
                ) : (
                  <MaterialCommunityIcons name="cash-lock" size={18} color="#FFFFFF" />
                )}
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>
                  {`${t('Pay')} ₹${formatLocaleNumber(booking.chargeCalculation.totalPaise / 100)} ${t('Into Escrow')}`}
                </Text>
              </TouchableOpacity>
            </Card.Content>
          </Card>)}

        
        {((isRenter && booking.status === 'REQUESTED') || (booking.status === 'ACCEPTED' && (isRenter || isOwner))) && (
          <TouchableOpacity
            style={styles.cancelBtn}
            activeOpacity={0.85}
            disabled={cancelMutation.isPending}
            onPress={() => {
              if (Platform.OS === 'web') {
                cancelMutation.mutate();
                return;
              }
              Alert.alert(t('Cancel Booking'), t('Are you sure you want to cancel this booking?'), [
                { text: t('No'), style: 'cancel' },
                { text: t('Yes, Cancel'), style: 'destructive', onPress: () => cancelMutation.mutate() },
              ]);
            }}
          >
            {cancelMutation.isPending ? (
              <ActivityIndicator size={16} color="#DC2626" />
            ) : (
              <>
                <MaterialCommunityIcons name="close-circle-outline" size={18} color="#DC2626" />
                <Text style={styles.cancelBtnText}>{t('Cancel Booking Request')}</Text>
              </>
            )}
          </TouchableOpacity>
        )}
        </View>
      </ScrollView>

      
      <Portal>
        <Dialog visible={photoDialogVisible} onDismiss={() => setPhotoDialogVisible(false)}>
          <Dialog.Title>{t('Take Pickup Condition Photo')}</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <Text variant="bodySmall" style={{ color: '#616161' }}>
              {t('Photograph the item at pickup. An automatic timestamp and your identity will be attached to verify baseline condition.')}
            </Text>
            <TextInput label={t('Optional Note / Caption')} value={photoCaption} onChangeText={setPhotoCaption} mode="outlined" placeholder={t('e.g. Clean condition, slight scratch on corner')}/>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPhotoDialogVisible(false)}>{t('Cancel')}</Button>
            <Button mode="contained" icon="camera" loading={uploadPhotosMutation.isPending} onPress={() => {
            const samplePhotoUrl = `https://picsum.photos/seed/pickup-${booking._id}-${(booking.pickupPhotos || []).length + 1}/400/300`;
            uploadPhotosMutation.mutate([
                {
                    url: samplePhotoUrl,
                    caption: photoCaption.trim() || undefined,
                },
            ]);
        }}>
              {t('Snap & Upload')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      
      <Portal>
        <Dialog visible={returnPhotoDialogVisible} onDismiss={() => setReturnPhotoDialogVisible(false)}>
          <Dialog.Title>{t('Take Return Condition Photo')}</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <Text variant="bodySmall" style={{ color: '#616161' }}>
              {t('Photograph the item upon return. An automatic timestamp will be attached to compare with the pickup baseline.')}
            </Text>
            <TextInput label={t('Optional Return Condition Note')} value={returnPhotoCaption} onChangeText={setReturnPhotoCaption} mode="outlined" placeholder={t('e.g. Returned clean, all parts present')}/>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setReturnPhotoDialogVisible(false)}>{t('Cancel')}</Button>
            <Button mode="contained" icon="camera" loading={uploadReturnPhotosMutation.isPending} onPress={() => {
            const samplePhotoUrl = `https://picsum.photos/seed/return-${booking._id}-${(booking.returnPhotos || []).length + 1}/400/300`;
            uploadReturnPhotosMutation.mutate([
                {
                    url: samplePhotoUrl,
                    caption: returnPhotoCaption.trim() || undefined,
                },
            ]);
        }}>
              {t('Snap Return Photo')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      
      <Portal>
        <Dialog visible={ratingDialogVisible} onDismiss={() => setRatingDialogVisible(false)}>
          <Dialog.Title>{t('Rate Rental Experience')}</Dialog.Title>
          <Dialog.Content style={{ gap: 12 }}>
            <Text variant="bodySmall" style={{ color: '#616161' }}>
              {t('Rate your neighbour and the item. Honest ratings build a trusted society!')}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
              {[1, 2, 3, 4, 5].map((star) => (<TouchableOpacity key={star} onPress={() => setRatingStars(star)}>
                  <Text style={{ fontSize: 32, color: star <= ratingStars ? '#FFB300' : '#E0E0E0' }}>
                    ★
                  </Text>
                </TouchableOpacity>))}
            </View>
            <TextInput label={t('Optional Review Comment')} value={ratingComment} onChangeText={setRatingComment} mode="outlined" placeholder={t('e.g. Great drill, worked smoothly, neighbour was very helpful!')}/>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setRatingDialogVisible(false)}>{t('Cancel')}</Button>
            <Button mode="contained" buttonColor="#1565C0" loading={submitRatingMutation.isPending} onPress={() => submitRatingMutation.mutate()}>
              {t('Submit Review')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      
      <Portal>
        <Dialog visible={extensionDialogVisible} onDismiss={() => setExtensionDialogVisible(false)}>
          <Dialog.Title>{t('Request Extension')}</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <Text variant="bodySmall" style={{ color: '#616161' }}>
              {booking.billingUnit === 'HOUR'
            ? t('How many additional hours do you need?')
            : t('How many additional days do you need?')}
            </Text>
            <TextInput label={booking.billingUnit === 'HOUR' ? t('Additional Hours') : t('Additional Days')} value={extensionUnits} onChangeText={setExtensionUnits} keyboardType="number-pad" mode="outlined"/>
            <View style={styles.extCalcPreview}>
              <Text variant="bodySmall" style={{ fontWeight: '600' }}>
                {t('Estimated Additional Charge:')}
              </Text>
              <Text variant="titleMedium" style={{ fontWeight: '800', color: '#1565C0' }}>
                ₹{(extExtraPaise / 100).toFixed(0)}
              </Text>
            </View>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setExtensionDialogVisible(false)}>{t('Cancel')}</Button>
            <Button mode="contained" loading={requestExtensionMutation.isPending} disabled={parsedUnits < 1 || requestExtensionMutation.isPending} onPress={() => requestExtensionMutation.mutate(parsedUnits)}>
              {t('Send Request')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SafeAreaView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#15803D',
        borderRadius: 18,
        padding: 20,
        gap: 14,
        shadowColor: '#14532D',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BBF7D0', letterSpacing: 0.8, marginBottom: 4 },
    heroTitle: { fontSize: 21, fontWeight: '800', color: '#FFFFFF' },
    heroStatusPill: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999 },
    heroStatusText: { fontSize: 11, fontWeight: '800' },
    heroPartiesRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    heroPartyBox: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        gap: 2,
    },
    heroPartyLabel: { fontSize: 10, fontWeight: '800', color: '#BBF7D0', letterSpacing: 0.7 },
    heroPartyName: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
    heroPartyFlat: { fontSize: 12, color: '#DCFCE7' },
    stepperCard: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    stepperItem: { flex: 1, minWidth: 56, alignItems: 'center', gap: 5 },
    stepperDot: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#E2E8F0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepperDotDone: { backgroundColor: '#16A34A' },
    stepperDotActive: { backgroundColor: '#0284C7' },
    stepperNum: { fontSize: 11, fontWeight: '800', color: '#64748B' },
    stepperNumActive: { color: '#FFFFFF' },
    stepperLabel: { fontSize: 11, fontWeight: '600', color: '#64748B', textAlign: 'center' },
    stepperLabelActive: { color: '#0F172A', fontWeight: '700' },
    twoColGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    gridCard: { flexGrow: 1, flexBasis: 300, minWidth: 260, maxWidth: '100%' },
    cardIconHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 4 },
    miniIconBadge: { width: 32, height: 32, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
    deadlineBox: {
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 10,
        padding: 10,
        marginTop: 4,
        gap: 2,
    },
    deadlineLabel: { fontSize: 11, fontWeight: '700', color: '#B45309' },
    deadlineVal: { fontSize: 13, fontWeight: '800', color: '#92400E' },
    cancelBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        paddingVertical: 12,
    },
    cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    topCard: { borderLeftWidth: 4, borderLeftColor: '#16A34A' },
    headerRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    itemName: { fontWeight: '800', color: '#0F172A' },
    catText: { color: '#757575', marginTop: 2 },
    partiesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-around',
        alignItems: 'center',
        gap: 10,
    },
    party: { alignItems: 'center' },
    partyLabel: { color: '#9E9E9E', fontWeight: '800', letterSpacing: 1 },
    partyName: { fontWeight: '700', color: '#212121', marginTop: 4 },
    partyFlat: { color: '#757575' },
    sectionTitle: { fontWeight: '700', color: '#424242', marginBottom: 4 },
    scheduleRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginVertical: 2 },
    scheduleLabel: { color: '#616161', fontWeight: '500', flexShrink: 1 },
    scheduleVal: { fontWeight: '600', color: '#212121', flexShrink: 1 },
    chargeRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginVertical: 2 },
    chargeAmt: { fontWeight: '700' },
    actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
    activeTimerCard: { backgroundColor: '#E8F5E9', borderWidth: 1, borderColor: '#A5D6A7' },
    warningCard: { backgroundColor: '#FFF3E0', borderWidth: 1, borderColor: '#FFCC80' },
    overdueCard: { backgroundColor: '#FFEBEE', borderWidth: 1, borderColor: '#EF9A9A' },
    timerHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    timerSubtitle: { fontWeight: '800', letterSpacing: 0.5 },
    timerDigits: {
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
        textAlign: 'center',
        marginVertical: 6,
    },
    reminderBanner: {
        backgroundColor: '#FFE0B2',
        padding: 8,
        borderRadius: 6,
        marginTop: 8,
    },
    earlyRefundBanner: {
        backgroundColor: '#C8E6C9',
        padding: 8,
        borderRadius: 6,
        marginTop: 4,
    },
    overtimeBanner: {
        backgroundColor: '#FFCDD2',
        padding: 8,
        borderRadius: 6,
        marginTop: 4,
    },
    comparisonGrid: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
    },
    compColumn: {
        flex: 1,
        backgroundColor: '#F5F5F5',
        borderRadius: 8,
        padding: 8,
    },
    compLabel: {
        fontWeight: '800',
        color: '#616161',
        marginBottom: 6,
        letterSpacing: 0.5,
    },
    compPhotoCard: {
        width: 100,
        marginRight: 8,
        backgroundColor: '#FFFFFF',
        borderRadius: 6,
        overflow: 'hidden',
    },
    compPhoto: {
        width: 100,
        height: 75,
        backgroundColor: '#E0E0E0',
    },
    compTime: {
        fontSize: 9,
        color: '#757575',
        padding: 2,
        textAlign: 'center',
    },
    ratingRow: {
        backgroundColor: '#FAFAFA',
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#EEEEEE',
    },
    extPendingBox: {
        backgroundColor: '#FFF8E1',
        padding: 10,
        borderRadius: 8,
        marginTop: 6,
    },
    extApprovedBox: {
        backgroundColor: '#E8F5E9',
        padding: 10,
        borderRadius: 8,
        marginTop: 6,
    },
    extCalcPreview: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F5F5F5',
        padding: 10,
        borderRadius: 8,
        marginTop: 6,
    },
});
