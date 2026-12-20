import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, Modal, TouchableOpacity, Platform } from 'react-native';
import { Text, Card, Button, ActivityIndicator, TextInput, HelperText, Switch } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../../src/store/auth';
import { getItemRequestById, acceptItemOffer, withdrawItemOffer, makeItemOffer, cancelItemRequest, updateItemRequest } from '../../../../src/services/rental-requests';
import { getMyRentalItems } from '../../../../src/services/rentals';
import TranslatedText from '../../../../src/components/TranslatedText';
import { formatLocaleDateTime, translateIfKnown } from '../../../../src/i18n';

function formatDate(d) {
    return formatLocaleDateTime(d, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function formatDuration(val, type, t) {
    const n = Number(val) || 1;
    const raw = String(type || 'days').toLowerCase();
    const base = raw.endsWith('s') ? raw.slice(0, -1) : raw;
    return `${n} ${t(n === 1 ? base : `${base}s`)}`;
}

function OfferCard({ offer, isRequester, onAccept, onWithdraw }) {
    const { t } = useTranslation();
    const lenderName = typeof offer.offeredById === 'object' && offer.offeredById
        ? (offer.offeredById.fullName || offer.offeredById.username)
        : t('Neighbour');
    const flatNum = typeof offer.flatId === 'object' && offer.flatId ? offer.flatId.number : '—';
    const statusMap = {
        PENDING: { bg: '#FEF3C7', text: '#B45309', label: 'Pending' },
        ACCEPTED: { bg: '#DCFCE7', text: '#15803D', label: 'Accepted' },
        DECLINED: { bg: '#FEE2E2', text: '#B91C1C', label: 'Declined' },
        WITHDRAWN: { bg: '#F1F5F9', text: '#475569', label: 'Withdrawn' },
    };
    const st = statusMap[offer.status] || statusMap.WITHDRAWN;

    return (
      <Card style={styles.offerCard} mode="elevated">
        <Card.Content style={{ gap: 10 }}>
          <View style={styles.offerHeader}>
            <View style={{ flex: 1 }}>
              <Text variant="titleSmall" style={styles.offerLender}>
                <TranslatedText>{lenderName}</TranslatedText> • {t('Flat')} {flatNum}
              </Text>
              <Text style={styles.offerItemMeta}>
                <TranslatedText>{offer.itemName}</TranslatedText> • {translateIfKnown(`rentalCondition.${String(offer.condition || 'GOOD').toUpperCase()}`, (offer.condition || 'GOOD').replace('_', ' '))}
              </Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
              <Text style={[styles.statusBadgeText, { color: st.text }]}>{t(st.label)}</Text>
            </View>
          </View>

          {offer.message ? (
            <View style={styles.quoteBox}>
              <Text style={styles.offerMessage}>"<TranslatedText>{offer.message}</TranslatedText>"</Text>
            </View>
          ) : null}

          <View style={styles.offerRates}>
            {!offer.chargeHourlyPaise && !offer.chargeDailyPaise ? (
              <View style={[styles.ratePill, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}>
                <MaterialCommunityIcons name="heart-outline" size={14} color="#15803D"/>
                <Text style={[styles.ratePillText, { color: '#15803D' }]}>{t('Free / Goodwill Lend')}</Text>
              </View>
            ) : null}
            {offer.chargeHourlyPaise ? (
              <View style={styles.ratePill}>
                <MaterialCommunityIcons name="clock-outline" size={14} color="#0369A1"/>
                <Text style={styles.ratePillText}>₹{(offer.chargeHourlyPaise / 100).toFixed(0)}{t('/hr')}</Text>
              </View>
            ) : null}
            {offer.chargeDailyPaise ? (
              <View style={styles.ratePill}>
                <MaterialCommunityIcons name="calendar-outline" size={14} color="#0369A1"/>
                <Text style={styles.ratePillText}>₹{(offer.chargeDailyPaise / 100).toFixed(0)}{t('/day')}</Text>
              </View>
            ) : null}
            <View style={[styles.ratePill, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
              <MaterialCommunityIcons name="shield-check-outline" size={14} color="#15803D"/>
              <Text style={[styles.ratePillText, { color: '#15803D' }]}>
                {t('Deposit')} ₹{(Number(offer.safeDepositPaise || 0) / 100).toFixed(0)}
              </Text>
            </View>
          </View>

          {offer.aiPriceVerification ? (
            <View style={styles.aiNote}>
              <MaterialCommunityIcons name="robot-outline" size={15} color="#4F46E5"/>
              <Text style={styles.aiNoteText}>
                <Text style={{ fontWeight: '700' }}>{t('AI Price Check:')} </Text>
                <TranslatedText>{offer.aiPriceVerification.verdict}</TranslatedText> — <TranslatedText>{offer.aiPriceVerification.reason}</TranslatedText>
              </Text>
            </View>
          ) : null}

          {offer.status === 'PENDING' && (
            <View style={styles.offerActions}>
              {isRequester ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.acceptBtn}
                  onPress={() => onAccept?.(offer._id)}
                >
                  <MaterialCommunityIcons name="check-circle-outline" size={16} color="#FFFFFF"/>
                  <Text style={styles.acceptBtnText}>{t('Accept This Offer')}</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.withdrawBtn}
                  onPress={() => onWithdraw?.(offer._id)}
                >
                  <MaterialCommunityIcons name="close-circle-outline" size={16} color="#DC2626"/>
                  <Text style={styles.withdrawBtnText}>{t('Withdraw Offer')}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </Card.Content>
      </Card>
    );
}

export default function RequestDetailScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const user = useAuthStore((s) => s.user);
    const queryClient = useQueryClient();
    const [offerModalVisible, setOfferModalVisible] = useState(false);
    const [offerItemName, setOfferItemName] = useState('');
    const [offerCondition, setOfferCondition] = useState('GOOD');
    const [offerHourly, setOfferHourly] = useState('');
    const [offerDaily, setOfferDaily] = useState('');
    const [offerFree, setOfferFree] = useState(false);
    const [offerDeposit, setOfferDeposit] = useState('');
    const [offerMessage, setOfferMessage] = useState('');
    const [isOfferSubmitting, setIsOfferSubmitting] = useState(false);
    const [offerError, setOfferError] = useState('');
    const [offerSentBanner, setOfferSentBanner] = useState(false);
    const [editModalVisible, setEditModalVisible] = useState(false);
    const [editPurpose, setEditPurpose] = useState('');
    const [editDurationValue, setEditDurationValue] = useState('1');
    const [editDurationType, setEditDurationType] = useState('DAYS');
    const [editBudgetRs, setEditBudgetRs] = useState('');
    const [editSaving, setEditSaving] = useState(false);

    const { data, isLoading } = useQuery({
        queryKey: ['request-detail', id],
        queryFn: () => getItemRequestById(id),
        enabled: !!id,
    });

    const { data: myItems = [] } = useQuery({
        queryKey: ['my-rentals'],
        queryFn: getMyRentalItems,
    });

    const acceptMutation = useMutation({
        mutationFn: (offerId) => acceptItemOffer(id, offerId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['request-detail', id] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-society'] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-mine'] });
        },
        onError: (err) => {
            const msg = err?.response?.data?.error || err?.message || t('Failed to accept offer');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        },
    });

    const withdrawMutation = useMutation({
        mutationFn: (offerId) => withdrawItemOffer(id, offerId),
        onSuccess: () => {
            setOfferSentBanner(false);
            queryClient.invalidateQueries({ queryKey: ['request-detail', id] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-society'] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-mine'] });
        },
        onError: (err) => {
            const msg = err?.response?.data?.error || err?.message || t('Failed to withdraw offer');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        },
    });

    const cancelMutation = useMutation({
        mutationFn: () => cancelItemRequest(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['item-requests-mine'] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-society'] });
            router.replace('/(app)/rentals/requests');
        },
        onError: (err) => {
            const msg = err?.response?.data?.error || err?.message || t('Failed to cancel request');
            if (Platform.OS === 'web') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        },
    });

    const openEditModal = () => {
        setEditPurpose(request.purpose || '');
        setEditDurationValue(String(request.durationValue || 1));
        setEditDurationType(request.durationType || 'DAYS');
        setEditBudgetRs(request.budgetPaise ? String(Math.round(request.budgetPaise / 100)) : '');
        setEditModalVisible(true);
    };

    const handleSaveEdit = async () => {
        const dur = parseInt(editDurationValue, 10);
        if (!dur || dur < 1) {
            Alert.alert(t('Required'), t('Duration must be at least 1.'));
            return;
        }
        try {
            setEditSaving(true);
            await updateItemRequest(id, {
                purpose: editPurpose.trim(),
                durationValue: dur,
                durationType: editDurationType,
                budgetPaise: editBudgetRs.trim() ? Math.round(parseFloat(editBudgetRs) * 100) : null,
            });
            setEditModalVisible(false);
            queryClient.invalidateQueries({ queryKey: ['request-detail', id] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-society'] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-mine'] });
        }
        catch (err) {
            Alert.alert(t('Error'), err instanceof Error ? err.message : t('Failed to update request'));
        }
        finally {
            setEditSaving(false);
        }
    };

    const handleMakeOffer = async () => {
        setOfferError('');
        if (!offerItemName.trim()) {
            setOfferError(t('Please enter the item name.'));
            return;
        }
        const hourly = offerFree ? 0 : (offerHourly ? Math.round(parseFloat(offerHourly) * 100) : undefined);
        const daily = offerFree ? 0 : (offerDaily ? Math.round(parseFloat(offerDaily) * 100) : undefined);
        const deposit = offerDeposit ? Math.round(parseFloat(offerDeposit) * 100) : 0;
        if (!offerFree && !hourly && !daily) {
            setOfferError(t('Please enter at least an hourly or daily rate, or toggle Lend for Free.'));
            return;
        }
        const payload = {
            itemName: offerItemName.trim(),
            condition: offerCondition,
            chargeHourlyPaise: hourly,
            chargeDailyPaise: daily,
            safeDepositPaise: deposit,
            message: offerMessage.trim() || undefined,
            photos: [],
        };
        try {
            setIsOfferSubmitting(true);
            await makeItemOffer(id, payload);
            setOfferModalVisible(false);
            setOfferSentBanner(true);
            queryClient.invalidateQueries({ queryKey: ['request-detail', id] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-society'] });
            queryClient.invalidateQueries({ queryKey: ['item-requests-mine'] });
        }
        catch (err) {
            const msg = err?.response?.data?.error || err?.response?.data?.message || (err instanceof Error ? err.message : t('Failed to submit offer'));
            setOfferError(msg);
        }
        finally {
            setIsOfferSubmitting(false);
        }
    };

    if (isLoading || !data) {
        return (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#16A34A"/>
          </View>
        );
    }

    const request = data.request || data;
    const offers = Array.isArray(data.offers) ? data.offers : [];
    const requesterId = typeof request.requesterId === 'object' && request.requesterId
        ? (request.requesterId._id || request.requesterId.id)
        : (request.requesterId || request.requester_id);
    const isRequester = typeof data.isRequester === 'boolean'
        ? data.isRequester
        : String(requesterId || '') === String(user?.userId || '');
    const flatNumber = typeof request.flatId === 'object' && request.flatId ? request.flatId.number : '—';
    const myExistingOffer = !isRequester
        ? offers.find((o) => {
            const oid = typeof o.offeredById === 'object' && o.offeredById
                ? o.offeredById._id
                : o.offeredById;
            return String(oid) === user?.userId && o.status === 'PENDING';
        })
        : null;

    const CONDITIONS = [
        { value: 'LIKE_NEW', label: t('rentalCondition.LIKE_NEW') },
        { value: 'GOOD', label: t('rentalCondition.GOOD') },
        { value: 'FAIR', label: t('rentalCondition.FAIR') },
        { value: 'HEAVILY_USED', label: t('Used') },
    ];

    const statusBadge = request.status === 'OPEN'
        ? { bg: '#DCFCE7', text: '#15803D', label: 'rentalRequestStatus.OPEN' }
        : request.status === 'FULFILLED'
            ? { bg: '#DBEAFE', text: '#1D4ED8', label: 'rentalRequestStatus.FULFILLED' }
            : { bg: '#F1F5F9', text: '#475569', label: `rentalRequestStatus.${String(request.status || 'CLOSED').toUpperCase()}` };

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            {offerSentBanner ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#86EFAC', borderRadius: 12, padding: 12 }}>
                <MaterialCommunityIcons name="check-circle" size={18} color="#15803D"/>
                <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: '#166534' }}>
                  {t('Your offer has been submitted. The requester will be notified and can accept your offer.')}
                </Text>
              </View>
            ) : null}
            <Card style={styles.card} mode="elevated">
              <Card.Content style={{ gap: 14 }}>
                <View style={styles.reqHeader}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <TranslatedText variant="headlineSmall" style={styles.reqTitle}>
                      {request.itemName}
                    </TranslatedText>
                    <View style={styles.metaRow}>
                      <MaterialCommunityIcons name="home-outline" size={15} color="#64748B"/>
                      <Text style={styles.metaText}>{t('Flat')} {flatNumber}</Text>
                      <View style={styles.catBadge}>
                        <Text style={styles.catBadgeText}>{translateIfKnown(`rentalCategory.${String(request.category || 'GENERAL').toUpperCase()}`, (request.category || 'GENERAL').toUpperCase())}</Text>
                      </View>
                    </View>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: statusBadge.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: statusBadge.text }]}>{translateIfKnown(statusBadge.label, t(statusBadge.label))}</Text>
                  </View>
                </View>

                {request.purpose ? (
                  <View style={styles.purposeBox}>
                    <Text style={styles.purposeLabel}>{t('Purpose')}</Text>
                    <TranslatedText style={styles.purposeText}>{request.purpose}</TranslatedText>
                  </View>
                ) : null}

                <View style={styles.statsGrid}>
                  <View style={styles.statTile}>
                    <MaterialCommunityIcons name="clock-outline" size={18} color="#475569"/>
                    <Text style={styles.statLabel}>{t('Duration')}</Text>
                    <Text style={styles.statValue}>{formatDuration(request.durationValue, request.durationType, t)}</Text>
                  </View>
                  <View style={styles.statTile}>
                    <MaterialCommunityIcons name="calendar-outline" size={18} color="#475569"/>
                    <Text style={styles.statLabel}>{t('Needed From')}</Text>
                    <Text style={styles.statValue}>{formatDate(request.neededFrom)}</Text>
                  </View>
                  {request.budgetPaise ? (
                    <View style={[styles.statTile, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                      <MaterialCommunityIcons name="cash" size={18} color="#15803D"/>
                      <Text style={styles.statLabel}>{t('Budget')}</Text>
                      <Text style={[styles.statValue, { color: '#15803D' }]}>
                        ₹{(request.budgetPaise / 100).toFixed(0)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.statTile}>
                    <MaterialCommunityIcons name="tag-multiple-outline" size={18} color="#475569"/>
                    <Text style={styles.statLabel}>{t('Offers Received')}</Text>
                    <Text style={styles.statValue}>{request.offersCount ?? offers.length}</Text>
                  </View>
                </View>

                {isRequester && request.status === 'OPEN' && (
                  <View style={styles.reqActionRow}>
                    {offers.length === 0 && (
                      <TouchableOpacity activeOpacity={0.85} style={styles.editReqBtn} onPress={openEditModal}>
                        <MaterialCommunityIcons name="pencil-outline" size={16} color="#15803D"/>
                        <Text style={styles.editReqText}>{t('Edit Request')}</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.cancelReqBtn}
                      disabled={cancelMutation.isPending}
                      onPress={() => cancelMutation.mutate()}
                    >
                      <MaterialCommunityIcons name="close-circle-outline" size={16} color="#DC2626"/>
                      <Text style={styles.cancelReqText}>{t('Cancel Request')}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </Card.Content>
            </Card>

            {offers.find((o) => o.status === 'ACCEPTED') && (() => {
                const acc = offers.find((o) => o.status === 'ACCEPTED');
                const lenderObj = acc.offeredById || acc.ownerId;
                const lender = typeof lenderObj === 'object' && lenderObj ? (lenderObj.fullName || lenderObj.username) : t('Neighbour');
                const lenderFlat = typeof acc.flatId === 'object' && acc.flatId ? acc.flatId.number : '—';
                const rateAmt = Number(acc.chargeDailyPaise || acc.ratePaise || 0);
                return (
                  <Card style={styles.handoverCard} mode="elevated">
                    <Card.Content style={{ gap: 10 }}>
                      <View style={styles.handoverHeader}>
                        <View style={styles.handoverIconBox}>
                          <MaterialCommunityIcons name="check-decagram" size={24} color="#15803D"/>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.handoverTitle}>{t('Offer Accepted — Ready for Handover')}</Text>
                          <Text style={styles.handoverSub}>
                            {t('Coordinate pickup with {{name}} (Flat {{flat}})', { name: lender, flat: lenderFlat })}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.handoverMetaRow}>
                        <View style={styles.handoverPill}>
                          <Text style={styles.handoverPillText}>
                            {rateAmt > 0 ? `₹${(rateAmt / 100).toFixed(0)}` : t('Free / Goodwill')}
                          </Text>
                        </View>
                        <View style={styles.handoverPill}>
                          <Text style={styles.handoverPillText}>
                            {t('Deposit')}: ₹{(Number(acc.safeDepositPaise || acc.depositPaise || 0) / 100).toFixed(0)}
                          </Text>
                        </View>
                        {acc.ownerPhone ? (
                          <View style={styles.handoverPill}>
                            <MaterialCommunityIcons name="phone-outline" size={13} color="#15803D"/>
                            <Text style={styles.handoverPillText}>{acc.ownerPhone}</Text>
                          </View>
                        ) : null}
                      </View>
                    </Card.Content>
                  </Card>
                );
            })()}

            <View style={styles.offersSection}>
              <Text style={styles.sectionHeader}>
                {isRequester
                  ? t('Offers Received ({{count}})', { count: offers.length })
                  : myExistingOffer
                      ? t('Your Offer')
                      : request.status === 'OPEN'
                          ? t('Make an Offer')
                          : t('Request Closed')}
              </Text>

              {!isRequester && !myExistingOffer && request.status === 'OPEN' && (
                <Card style={styles.ctaCard} mode="elevated">
                  <Card.Content style={styles.ctaContent}>
                    <View style={styles.ctaIconBox}>
                      <MaterialCommunityIcons name="handshake-outline" size={26} color="#15803D"/>
                    </View>
                    <View style={{ flex: 1, minWidth: 200 }}>
                      <Text style={styles.ctaTitle}>
                        {t('Do you have a "{{name}}" to lend?', { name: request.itemName })}
                      </Text>
                      <Text style={styles.ctaSub}>
                        {t('Set your hourly or daily rate, refundable deposit, and a quick note.')}
                      </Text>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.ctaBtn}
                      onPress={() => {
                          if (!offerItemName.trim() && request?.itemName) {
                              setOfferItemName(request.itemName);
                          }
                          setOfferModalVisible(true);
                      }}
                    >
                      <MaterialCommunityIcons name="handshake-outline" size={18} color="#FFFFFF"/>
                      <Text style={styles.ctaBtnText}>{t('I Have It – Make Offer')}</Text>
                    </TouchableOpacity>
                  </Card.Content>
                </Card>
              )}

              {offers.map((offer) => (
                <OfferCard
                  key={offer._id}
                  offer={offer}
                  isRequester={isRequester}
                  onAccept={(offerId) => acceptMutation.mutate(offerId)}
                  onWithdraw={(offerId) => withdrawMutation.mutate(offerId)}
                />
              ))}

              {isRequester && offers.length === 0 && (
                <Card style={styles.emptyCard} mode="elevated">
                  <Card.Content style={styles.emptyContent}>
                    <View style={styles.emptyIconBox}>
                      <MaterialCommunityIcons name="timer-sand" size={28} color="#16A34A"/>
                    </View>
                    <Text style={styles.emptyText}>
                      {t('No offers yet. Neighbours have been notified and may respond soon.')}
                    </Text>
                  </Card.Content>
                </Card>
              )}
            </View>
          </View>
        </ScrollView>

        <Modal visible={editModalVisible} animationType="slide" onRequestClose={() => setEditModalVisible(false)}>
          <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
            <View style={styles.modalHeader}>
              <Text variant="titleLarge" style={{ fontWeight: '800', color: '#0F172A' }}>
                {t('Edit Request')}
              </Text>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setEditModalVisible(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#475569"/>
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalContent}>
              <View style={styles.modalWrap}>
                <TextInput
                  label={t('Purpose / Note')}
                  value={editPurpose}
                  onChangeText={setEditPurpose}
                  multiline
                  numberOfLines={2}
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={styles.modalInput}
                />
                <View style={styles.row}>
                  <TextInput
                    label={t('Duration')}
                    value={editDurationValue}
                    onChangeText={setEditDurationValue}
                    keyboardType="numeric"
                    mode="outlined"
                    outlineColor="#CBD5E1"
                    activeOutlineColor="#16A34A"
                    style={[styles.modalInput, styles.half]}
                  />
                  <TextInput
                    label={t('Budget (₹)')}
                    value={editBudgetRs}
                    onChangeText={setEditBudgetRs}
                    keyboardType="numeric"
                    mode="outlined"
                    outlineColor="#CBD5E1"
                    activeOutlineColor="#16A34A"
                    style={[styles.modalInput, styles.half]}
                  />
                </View>
                <Text style={styles.fieldLabel}>{t('Duration Unit')}</Text>
                <View style={styles.conditionRow}>
                  {['HOURS', 'DAYS'].map((u) => {
                      const active = editDurationType === u;
                      return (
                        <TouchableOpacity
                          key={u}
                          style={[styles.condPill, active && styles.condPillActive]}
                          onPress={() => setEditDurationType(u)}
                        >
                          <Text style={[styles.condPillText, active && styles.condPillTextActive]}>
                            {t(u === 'HOURS' ? 'Hours' : 'Days')}
                          </Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>
                {offerError ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 10, padding: 10 }}>
                    <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
                    <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: '#B91C1C' }}>{offerError}</Text>
                  </View>
                ) : null}

                <Button
                  mode="contained"
                  buttonColor="#16A34A"
                  loading={editSaving}
                  disabled={editSaving}
                  onPress={handleSaveEdit}
                  style={{ marginTop: 8, borderRadius: 12 }}
                  contentStyle={{ height: 48 }}
                >
                  {t('Save Changes')}
                </Button>
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>

        <Modal visible={offerModalVisible} animationType="slide" onRequestClose={() => setOfferModalVisible(false)}>
          <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
            <View style={[styles.modalHeader, { justifyContent: 'flex-start', gap: 12 }]}>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setOfferModalVisible(false)}>
                <MaterialCommunityIcons name="arrow-left" size={22} color="#0F172A"/>
              </TouchableOpacity>
              <Text variant="titleLarge" style={{ fontWeight: '800', color: '#0F172A' }}>
                {t('Your Offer')}
              </Text>
            </View>

            <ScrollView contentContainerStyle={styles.modalContent}>
              <View style={styles.modalWrap}>
                <View style={styles.modalBanner}>
                  <MaterialCommunityIcons name="handshake-outline" size={20} color="#15803D"/>
                  <Text style={styles.modalSub}>
                    {t('Offering to lend for "{{name}}" · {{duration}}', {
                        name: request.itemName,
                        duration: formatDuration(request.durationValue, request.durationType, t),
                    })}
                  </Text>
                </View>

                {myItems.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Text style={styles.fieldLabel}>
                      {t('Pick from your listed items (or fill manually below):')}
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                      {myItems
                        .filter((i) => i.status === 'PUBLISHED' && i.isAvailable)
                        .map((item) => (
                          <TouchableOpacity
                            key={item._id}
                            style={styles.quickItemChip}
                            onPress={() => {
                                setOfferItemName(item.name);
                                setOfferCondition(item.condition);
                                if (item.chargeHourlyPaise)
                                    setOfferHourly(String(item.chargeHourlyPaise / 100));
                                if (item.chargeDailyPaise)
                                    setOfferDaily(String(item.chargeDailyPaise / 100));
                                setOfferDeposit(String(item.safeDepositPaise / 100));
                            }}
                          >
                            <TranslatedText style={styles.quickItemText}>{item.name}</TranslatedText>
                          </TouchableOpacity>
                        ))}
                    </ScrollView>
                  </View>
                )}

                <TextInput
                  label={t('Item Name *')}
                  value={offerItemName}
                  onChangeText={setOfferItemName}
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={styles.modalInput}
                />

                <Text style={styles.fieldLabel}>{t('Condition')}</Text>
                <View style={styles.conditionRow}>
                  {CONDITIONS.map((c) => {
                      const active = offerCondition === c.value;
                      return (
                        <TouchableOpacity
                          key={c.value}
                          style={[styles.condPill, active && styles.condPillActive]}
                          onPress={() => setOfferCondition(c.value)}
                        >
                          <Text style={[styles.condPillText, active && styles.condPillTextActive]}>
                            {c.label}
                          </Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>

                <View style={styles.freeToggleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.freeToggleTitle}>{t('Lend for Free (Goodwill)')}</Text>
                    <Text style={styles.freeToggleSub}>{t('Offer at ₹0 rental charge; optional deposit still applies')}</Text>
                  </View>
                  <Switch value={offerFree} color="#16A34A" onValueChange={setOfferFree}/>
                </View>

                {!offerFree && (
                  <>
                    <View style={styles.row}>
                      <TextInput
                        label={t('Charge / Hour (₹)')}
                        value={offerHourly}
                        onChangeText={setOfferHourly}
                        keyboardType="numeric"
                        mode="outlined"
                        outlineColor="#CBD5E1"
                        activeOutlineColor="#16A34A"
                        style={[styles.modalInput, styles.half]}
                      />
                      <TextInput
                        label={t('Charge / Day (₹)')}
                        value={offerDaily}
                        onChangeText={setOfferDaily}
                        keyboardType="numeric"
                        mode="outlined"
                        outlineColor="#CBD5E1"
                        activeOutlineColor="#16A34A"
                        style={[styles.modalInput, styles.half]}
                      />
                    </View>
                    <HelperText type="info" style={{ marginTop: -6 }}>{t('At least one rate required.')}</HelperText>
                  </>
                )}

                <TextInput
                  label={t('Refundable Safe Deposit (₹) *')}
                  value={offerDeposit}
                  onChangeText={setOfferDeposit}
                  keyboardType="numeric"
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={styles.modalInput}
                />

                <TextInput
                  label={t('Note to requester (optional)')}
                  value={offerMessage}
                  onChangeText={setOfferMessage}
                  placeholder={t('e.g. Available from 10am, good working condition, indoor use only')}
                  multiline
                  numberOfLines={2}
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={styles.modalInput}
                />

                {offerError ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 10, padding: 10 }}>
                    <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
                    <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: '#B91C1C' }}>{offerError}</Text>
                  </View>
                ) : null}

                <Button
                  mode="contained"
                  buttonColor="#16A34A"
                  icon="send"
                  loading={isOfferSubmitting}
                  disabled={isOfferSubmitting}
                  onPress={handleMakeOffer}
                  style={{ marginTop: 8, borderRadius: 12 }}
                  contentStyle={{ height: 48 }}
                >
                  {t('Submit Offer')}
                </Button>
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 16 },
    card: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        borderLeftColor: '#16A34A',
    },
    reqHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    reqTitle: { fontWeight: '900', color: '#0F172A' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    metaText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    catBadge: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
    catBadgeText: { fontSize: 10, fontWeight: '800', color: '#475569' },
    statusBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    purposeBox: {
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 10,
        padding: 12,
        gap: 2,
    },
    purposeLabel: { fontSize: 11, fontWeight: '800', color: '#92400E', textTransform: 'uppercase' },
    purposeText: { fontSize: 13, color: '#78350F', lineHeight: 19 },
    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statTile: {
        flex: 1,
        minWidth: 150,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
        gap: 4,
    },
    statLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
    statValue: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    reqActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    editReqBtn: {
        flex: 1,
        minWidth: 120,
        minHeight: 40,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    editReqText: { fontSize: 13, fontWeight: '700', color: '#15803D', textAlign: 'center', flexShrink: 1 },
    cancelReqBtn: {
        flex: 1,
        minWidth: 120,
        minHeight: 40,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    cancelReqText: { fontSize: 13, fontWeight: '700', color: '#DC2626', textAlign: 'center', flexShrink: 1 },
    handoverCard: {
        borderRadius: 16,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#86EFAC',
    },
    handoverHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    handoverIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    handoverTitle: { fontSize: 15, fontWeight: '800', color: '#14532D' },
    handoverSub: { fontSize: 13, color: '#15803D', marginTop: 2 },
    handoverMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    handoverPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    handoverPillText: { fontSize: 12, fontWeight: '700', color: '#15803D' },
    offersSection: { gap: 10 },
    sectionHeader: { fontSize: 13, fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: 0.6 },
    ctaCard: {
        borderRadius: 16,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
    },
    ctaContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        flexWrap: 'wrap',
    },
    ctaIconBox: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    ctaTitle: { fontSize: 15, fontWeight: '800', color: '#14532D' },
    ctaSub: { fontSize: 12, color: '#15803D', marginTop: 2 },
    ctaBtn: {
        minHeight: 42,
        paddingVertical: 9,
        paddingHorizontal: 18,
        borderRadius: 10,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    ctaBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
    offerCard: {
        borderRadius: 14,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    offerHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    offerLender: { fontWeight: '800', color: '#0F172A' },
    offerItemMeta: { color: '#64748B', marginTop: 2 },
    quoteBox: {
        backgroundColor: '#F8FAFC',
        borderLeftWidth: 3,
        borderLeftColor: '#CBD5E1',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 6,
    },
    offerMessage: { fontSize: 13, color: '#334155', fontStyle: 'italic' },
    offerRates: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    ratePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F0F9FF',
        borderWidth: 1,
        borderColor: '#BAE6FD',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    ratePillText: { fontSize: 12, fontWeight: '700', color: '#0369A1' },
    aiNote: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#EEF2FF',
        padding: 10,
        borderRadius: 8,
    },
    aiNoteText: { fontSize: 12, color: '#312E81', flex: 1 },
    offerActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, paddingTop: 4 },
    acceptBtn: {
        minHeight: 38,
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 10,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    acceptBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF', textAlign: 'center', flexShrink: 1 },
    withdrawBtn: {
        minHeight: 36,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    withdrawBtnText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
    emptyCard: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    emptyContent: { alignItems: 'center', padding: 28, gap: 10 },
    emptyIconBox: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyText: { fontSize: 13, color: '#64748B', textAlign: 'center' },
    modalContainer: { flex: 1, backgroundColor: '#F1F5F9' },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    closeBtn: { padding: 4 },
    modalContent: { padding: 16, paddingBottom: 40 },
    modalWrap: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 12 },
    modalBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        padding: 12,
        borderRadius: 12,
    },
    modalSub: { flex: 1, fontSize: 13, fontWeight: '600', color: '#14532D' },
    modalInput: { backgroundColor: '#FFFFFF' },
    fieldLabel: { fontSize: 12, color: '#475569', fontWeight: '700' },
    quickItemChip: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
    },
    quickItemText: { fontSize: 12, fontWeight: '700', color: '#15803D' },
    conditionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    condPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    condPillActive: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
    condPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    condPillTextActive: { color: '#FFFFFF' },
    row: { flexDirection: 'row', gap: 10 },
    half: { flex: 1 },
    freeToggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        borderRadius: 12,
        padding: 12,
    },
    freeToggleTitle: { fontSize: 13, fontWeight: '800', color: '#14532D' },
    freeToggleSub: { fontSize: 11, color: '#15803D', marginTop: 1 },
});
