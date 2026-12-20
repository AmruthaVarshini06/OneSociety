import React, { useState, useEffect, useMemo } from 'react';
import { View, ScrollView, StyleSheet, Image, TouchableOpacity, Modal } from 'react-native';
import { Text, Divider, TextInput, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
import { useAuthStore } from '../../../src/store/auth';
import { getRentalItem } from '../../../src/services/rentals';
import { previewBookingCharge, createBooking, } from '../../../src/services/rental-bookings';
import apiClient from '../../../src/api/client';

function resolvePhotoUri(uri) {
    if (!uri)
        return null;
    if (uri.startsWith('http') || uri.startsWith('data:'))
        return uri;
    const base = (apiClient.defaults.baseURL || 'http://localhost:3000').replace(/\/$/, '');
    return `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
}

function formatLocalDateTime(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatReadableDateTime(date) {
    return date.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });
}

function getStartPreset(type) {
    const now = new Date();
    if (type === '1H') {
        return formatLocalDateTime(new Date(now.getTime() + 60 * 60 * 1000));
    }
    if (type === '6PM') {
        const d = new Date(now);
        d.setHours(18, 0, 0, 0);
        if (d <= now)
            d.setDate(d.getDate() + 1);
        return formatLocalDateTime(d);
    }
    if (type === 'TOM_9AM') {
        const d = new Date(now);
        d.setDate(d.getDate() + 1);
        d.setHours(9, 0, 0, 0);
        return formatLocalDateTime(d);
    }
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    d.setHours(17, 0, 0, 0);
    return formatLocalDateTime(d);
}

export default function BookItemScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const user = useAuthStore((s) => s.user);
    const queryClient = useQueryClient();
    const [billingUnit, setBillingUnit] = useState('HOUR');
    const [bookedUnits, setBookedUnits] = useState('4');
    const [startAt, setStartAt] = useState(() => getStartPreset('1H'));
    const [serverPreview, setServerPreview] = useState(null);
    const [confirmVisible, setConfirmVisible] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const { data: item, isLoading } = useQuery({
        queryKey: ['rental-item', id],
        queryFn: () => getRentalItem(id),
        enabled: !!id,
    });

    useEffect(() => {
        if (!item)
            return;
        if (!item.chargeHourlyPaise && item.chargeDailyPaise) {
            setBillingUnit('DAY');
            setBookedUnits('1');
        }
    }, [item]);

    const unitsNum = useMemo(() => {
        const parsed = parseInt(bookedUnits, 10);
        return Number.isFinite(parsed) && parsed >= 1 ? parsed : 0;
    }, [bookedUnits]);

    useEffect(() => {
        if (!id || !item || unitsNum < 1) {
            setServerPreview(null);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await previewBookingCharge(id, billingUnit, unitsNum);
                if (!cancelled)
                    setServerPreview(res);
            }
            catch {
                if (!cancelled)
                    setServerPreview(null);
            }
        }, 200);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [id, item, billingUnit, unitsNum]);

    const liveCalc = useMemo(() => {
        if (serverPreview?.calc)
            return serverPreview.calc;
        if (!item || unitsNum < 1)
            return null;
        const rate = billingUnit === 'HOUR' ? (item.chargeHourlyPaise || 0) : (item.chargeDailyPaise || 0);
        const chargePaise = rate * unitsNum;
        const depositPaise = item.safeDepositPaise || 0;
        return {
            rate,
            units: unitsNum,
            chargePaise,
            depositPaise,
            totalPaise: chargePaise + depositPaise,
        };
    }, [serverPreview, item, billingUnit, unitsNum]);

    const scheduleWindow = useMemo(() => {
        if (!startAt.trim() || unitsNum < 1)
            return { valid: false, error: t('Enter a valid start time and duration.') };
        const startDate = new Date(startAt.trim());
        if (isNaN(startDate.getTime()))
            return { valid: false, error: t('Use format YYYY-MM-DDTHH:MM (e.g. 2026-12-16T10:00).') };
        if (startDate <= new Date())
            return { valid: false, error: t('Start time must be in the future.') };
        const endDate = new Date(startDate.getTime());
        if (billingUnit === 'HOUR') {
            endDate.setHours(endDate.getHours() + unitsNum);
        }
        else {
            endDate.setDate(endDate.getDate() + unitsNum);
        }
        return {
            valid: true,
            startDate,
            endDate,
            startLabel: formatReadableDateTime(startDate),
            endLabel: formatReadableDateTime(endDate),
        };
    }, [startAt, unitsNum, billingUnit, t]);

    const bookMutation = useMutation({
        mutationFn: () => createBooking({
            itemId: id,
            billingUnit,
            bookedUnits: unitsNum,
            startAt: scheduleWindow.startDate.toISOString(),
        }),
        onSuccess: (booking) => {
            setConfirmVisible(false);
            setErrorMsg('');
            queryClient.invalidateQueries({ queryKey: ['bookings'] });
            router.replace(`/(app)/rentals/bookings/${booking._id}`);
        },
        onError: (err) => {
            setConfirmVisible(false);
            setErrorMsg(err?.response?.data?.message || (err instanceof Error ? err.message : t('Failed to send booking request')));
        },
    });

    if (isLoading || !item) {
        return (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#16A34A"/>
          </View>
        );
    }

    const ownerId = typeof item.ownerId === 'object' && item.ownerId ? (item.ownerId._id || item.ownerId.id) : item.ownerId;
    const currentUserId = user?.userId || user?.id;
    const isOwnItem = Boolean(currentUserId && ownerId && String(currentUserId) === String(ownerId));
    const hasHourly = !!item.chargeHourlyPaise;
    const hasDaily = !!item.chargeDailyPaise;
    const photoUri = resolvePhotoUri(item.photos?.[0]);
    const pickupText = item.pickupLocation || (item.flatId?.number ? t('Flat {{flat}}', { flat: item.flatId.number }) : t('Owner Flat'));
    const ownerName = typeof item.ownerId === 'object' && item.ownerId ? (item.ownerId.username || item.ownerId.fullName) : null;
    const durationPresets = billingUnit === 'HOUR' ? ['2', '4', '8', '12'] : ['1', '2', '3', '7'];
    const canSubmit = !isOwnItem && item.isAvailable && scheduleWindow.valid && !!liveCalc && !bookMutation.isPending;

    const adjustUnits = (delta) => {
        const next = Math.max(1, (unitsNum || 1) + delta);
        setBookedUnits(String(next));
    };

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.summaryCard}>
              <View style={styles.summaryTop}>
                <View style={styles.thumbBox}>
                  {photoUri ? (
                    <Image source={{ uri: photoUri }} style={styles.thumbImg} resizeMode="contain"/>
                  ) : (
                    <MaterialCommunityIcons name="package-variant" size={32} color="#16A34A"/>
                  )}
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <TranslatedText variant="titleLarge" style={styles.itemTitle}>{item.name}</TranslatedText>
                  <View style={styles.metaRow}>
                    <View style={styles.catPill}>
                      <Text style={styles.catPillText}>{translateIfKnown(item.category || 'GENERAL', t(item.category || 'General'))}</Text>
                    </View>
                    {!!item.condition && (
                      <View style={styles.condPill}>
                        <Text style={styles.condPillText}>{translateIfKnown(item.condition, t(item.condition.replace(/_/g, ' ')))}</Text>
                      </View>
                    )}
                    <View style={styles.pickupPill}>
                      <MaterialCommunityIcons name="map-marker-outline" size={14} color="#475569"/>
                      <Text style={styles.pickupText}>
                        <TranslatedText>{pickupText}</TranslatedText>
                        {ownerName ? <> • <TranslatedText>{ownerName}</TranslatedText></> : null}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.ratesRow}>
                {hasHourly && (
                  <View style={styles.rateBox}>
                    <Text style={styles.rateVal}>₹{(item.chargeHourlyPaise / 100).toFixed(0)}</Text>
                    <Text style={styles.rateUnit}>{t('per hour')}</Text>
                  </View>
                )}
                {hasDaily && (
                  <View style={styles.rateBox}>
                    <Text style={styles.rateVal}>₹{(item.chargeDailyPaise / 100).toFixed(0)}</Text>
                    <Text style={styles.rateUnit}>{t('per day')}</Text>
                  </View>
                )}
                <View style={[styles.rateBox, styles.depositBox]}>
                  <Text style={[styles.rateVal, { color: '#15803D' }]}>
                    ₹{((item.safeDepositPaise || 0) / 100).toFixed(0)}
                  </Text>
                  <Text style={[styles.rateUnit, { color: '#166534' }]}>{t('refundable deposit')}</Text>
                </View>
              </View>

              {Array.isArray(item.usageRules) && item.usageRules.length > 0 && (
                <View style={styles.rulesStrip}>
                  <MaterialCommunityIcons name="clipboard-check-outline" size={16} color="#15803D"/>
                  <Text style={styles.rulesText} numberOfLines={2}>
                    <Text style={{ fontWeight: '700' }}>{t('Owner Rules:')} </Text>
                    {item.usageRules.map((rule, idx) => (
                      <Text key={idx}>{idx > 0 ? ' • ' : ''}<TranslatedText>{rule}</TranslatedText></Text>
                    ))}
                  </Text>
                </View>
              )}
            </View>

            {isOwnItem && (
              <View style={styles.warnBanner}>
                <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B45309"/>
                <Text style={styles.warnBannerText}>
                  {t('This is your own listing. You cannot book your own item.')}
                </Text>
              </View>
            )}

            {!!errorMsg && (
              <View style={styles.errBanner}>
                <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
                <Text style={styles.errBannerText}>{errorMsg}</Text>
              </View>
            )}

            <View style={styles.formCard}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>1</Text>
                </View>
                <Text variant="titleMedium" style={styles.sectionTitle}>{t('Rental Schedule')}</Text>
              </View>

              {(hasHourly && hasDaily) && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{t('Billing Type')}</Text>
                  <View style={styles.unitSwitch}>
                    <TouchableOpacity
                      style={[styles.unitOption, billingUnit === 'HOUR' && styles.unitOptionActive]}
                      onPress={() => {
                          setBillingUnit('HOUR');
                          setBookedUnits('4');
                      }}
                    >
                      <MaterialCommunityIcons
                        name="clock-outline"
                        size={16}
                        color={billingUnit === 'HOUR' ? '#FFFFFF' : '#475569'}
                      />
                      <Text style={[styles.unitOptionText, billingUnit === 'HOUR' && styles.unitOptionTextActive]}>
                        {t('Per Hour')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.unitOption, billingUnit === 'DAY' && styles.unitOptionActive]}
                      onPress={() => {
                          setBillingUnit('DAY');
                          setBookedUnits('1');
                      }}
                    >
                      <MaterialCommunityIcons
                        name="calendar-today"
                        size={16}
                        color={billingUnit === 'DAY' ? '#FFFFFF' : '#475569'}
                      />
                      <Text style={[styles.unitOptionText, billingUnit === 'DAY' && styles.unitOptionTextActive]}>
                        {t('Per Day')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  {billingUnit === 'HOUR' ? t('Duration (Hours)') : t('Duration (Days)')}
                </Text>
                <View style={styles.durationBar}>
                  <View style={styles.stepper}>
                    <TouchableOpacity style={styles.stepperBtn} onPress={() => adjustUnits(-1)}>
                      <MaterialCommunityIcons name="minus" size={18} color="#0F172A"/>
                    </TouchableOpacity>
                    <TextInput
                      value={bookedUnits}
                      onChangeText={setBookedUnits}
                      keyboardType="numeric"
                      mode="flat"
                      underlineColor="transparent"
                      activeUnderlineColor="transparent"
                      style={styles.stepperInput}
                    />
                    <TouchableOpacity style={styles.stepperBtn} onPress={() => adjustUnits(1)}>
                      <MaterialCommunityIcons name="plus" size={18} color="#0F172A"/>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.presetRow}>
                    {durationPresets.map((val) => {
                        const active = bookedUnits === val;
                        return (
                          <TouchableOpacity
                            key={val}
                            style={[styles.presetPill, active && styles.presetPillActive]}
                            onPress={() => setBookedUnits(val)}
                          >
                            <Text style={[styles.presetPillText, active && styles.presetPillTextActive]}>
                              {val} {billingUnit === 'HOUR' ? t('hrs') : (val === '1' ? t('day') : t('days'))}
                            </Text>
                          </TouchableOpacity>
                        );
                    })}
                  </View>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('Pickup Date & Time')}</Text>
                <View style={styles.presetRow}>
                  {[
                    { key: '1H', label: t('In 1 Hour') },
                    { key: '6PM', label: t('Today 6 PM') },
                    { key: 'TOM_9AM', label: t('Tomorrow 9 AM') },
                    { key: 'TOM_5PM', label: t('Tomorrow 5 PM') },
                  ].map((p) => {
                      const target = getStartPreset(p.key);
                      const active = startAt === target;
                      return (
                        <TouchableOpacity
                          key={p.key}
                          style={[styles.presetPill, active && styles.presetPillActive]}
                          onPress={() => setStartAt(target)}
                        >
                          <Text style={[styles.presetPillText, active && styles.presetPillTextActive]}>
                            {p.label}
                          </Text>
                        </TouchableOpacity>
                      );
                  })}
                </View>
                <TextInput
                  label={t('Custom Start (YYYY-MM-DDTHH:MM)')}
                  value={startAt}
                  onChangeText={setStartAt}
                  placeholder="2026-12-16T10:00"
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={styles.input}
                />
              </View>

              {scheduleWindow.valid ? (
                <View style={styles.windowBanner}>
                  <View style={styles.windowCol}>
                    <Text style={styles.windowLabel}>{t('PICKUP')}</Text>
                    <Text style={styles.windowVal}>{scheduleWindow.startLabel}</Text>
                  </View>
                  <MaterialCommunityIcons name="arrow-right" size={18} color="#15803D"/>
                  <View style={[styles.windowCol, { alignItems: 'flex-end' }]}>
                    <Text style={styles.windowLabel}>{t('ESTIMATED RETURN')}</Text>
                    <Text style={styles.windowVal}>{scheduleWindow.endLabel}</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.inlineErr}>
                  <MaterialCommunityIcons name="clock-alert-outline" size={15} color="#DC2626"/>
                  <Text style={styles.inlineErrText}>{scheduleWindow.error}</Text>
                </View>
              )}
            </View>

            {liveCalc && (
              <View style={styles.formCard}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.stepBadge}>
                    <Text style={styles.stepBadgeText}>2</Text>
                  </View>
                  <Text variant="titleMedium" style={styles.sectionTitle}>{t('Price & Escrow Breakdown')}</Text>
                </View>

                <View style={styles.previewBox}>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>
                      ₹{(liveCalc.rate / 100).toFixed(0)} × {liveCalc.units}{' '}
                      {billingUnit === 'HOUR' ? (liveCalc.units > 1 ? t('hrs') : t('hr')) : (liveCalc.units > 1 ? t('days') : t('day'))}
                    </Text>
                    <Text style={styles.previewAmt}>₹{(liveCalc.chargePaise / 100).toFixed(0)}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: '#15803D' }]}>{t('+ Refundable Safe Deposit')}</Text>
                    <Text style={[styles.previewAmt, { color: '#15803D' }]}>
                      ₹{(liveCalc.depositPaise / 100).toFixed(0)}
                    </Text>
                  </View>
                  <Divider style={{ backgroundColor: '#BBF7D0', marginVertical: 10 }}/>
                  <View style={styles.previewRow}>
                    <Text style={styles.totalLabel}>{t('Total Escrow Hold')}</Text>
                    <Text style={styles.totalAmt}>₹{(liveCalc.totalPaise / 100).toFixed(0)}</Text>
                  </View>
                  <Text style={styles.escrowNote}>
                    {t('You are not charged right now. Payment enters escrow only after the owner accepts your request.')}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.trustCard}>
              <View style={styles.trustGrid}>
                <View style={styles.trustItem}>
                  <View style={[styles.trustIconBox, { backgroundColor: '#DCFCE7' }]}>
                    <MaterialCommunityIcons name="shield-lock-outline" size={18} color="#15803D"/>
                  </View>
                  <Text style={styles.trustTitle}>{t('Escrow Protected')}</Text>
                  <Text style={styles.trustSub}>{t('Released only after return is confirmed')}</Text>
                </View>

                <View style={styles.trustItem}>
                  <View style={[styles.trustIconBox, { backgroundColor: '#DBEAFE' }]}>
                    <MaterialCommunityIcons name="camera-outline" size={18} color="#1D4ED8"/>
                  </View>
                  <Text style={styles.trustTitle}>{t('Photo Proof')}</Text>
                  <Text style={styles.trustSub}>{t('Pickup & return photos protect both sides')}</Text>
                </View>

                <View style={styles.trustItem}>
                  <View style={[styles.trustIconBox, { backgroundColor: '#FEF3C7' }]}>
                    <MaterialCommunityIcons name="cash-refund" size={18} color="#B45309"/>
                  </View>
                  <Text style={styles.trustTitle}>{t('Auto Refund')}</Text>
                  <Text style={styles.trustSub}>{t('Full deposit returned on clean handover')}</Text>
                </View>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={!canSubmit}
              style={[styles.bookBtn, !canSubmit && styles.bookBtnDisabled]}
              onPress={() => {
                  setErrorMsg('');
                  setConfirmVisible(true);
              }}
            >
              {bookMutation.isPending ? (
                <ActivityIndicator size="small" color="#FFFFFF"/>
              ) : (
                <MaterialCommunityIcons name="calendar-check" size={20} color="#FFFFFF"/>
              )}
              <Text style={styles.bookBtnText}>
                {!item.isAvailable
                  ? t('Item Currently Unavailable')
                  : liveCalc
                    ? t('Send Booking Request • ₹{{total}}', { total: (liveCalc.totalPaise / 100).toFixed(0) })
                    : t('Send Booking Request')}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <Modal
          visible={confirmVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setConfirmVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={styles.modalIconWrap}>
                  <MaterialCommunityIcons name="calendar-check" size={24} color="#15803D" />
                </View>
                <View style={styles.modalHeaderText}>
                  <Text style={styles.modalTitle}>{t('Confirm Booking Request')}</Text>
                  <TranslatedText style={styles.modalItemName} numberOfLines={1}>{item.name}</TranslatedText>
                </View>
              </View>

              {scheduleWindow.valid ? (
                <View style={styles.modalTimePill}>
                  <MaterialCommunityIcons name="clock-outline" size={15} color="#0369A1" />
                  <Text style={styles.modalTimeText}>
                    {scheduleWindow.startLabel} → {scheduleWindow.endLabel}
                  </Text>
                </View>
              ) : null}

              {liveCalc ? (
                <View style={styles.dialogSummary}>
                  <View style={styles.previewRow}>
                    <Text style={styles.summaryMuted}>{t('Rental Charge')}</Text>
                    <Text style={styles.summaryBold}>₹{(liveCalc.chargePaise / 100).toFixed(0)}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.summaryGreen}>{t('Refundable Deposit')}</Text>
                    <Text style={styles.summaryGreenBold}>₹{(liveCalc.depositPaise / 100).toFixed(0)}</Text>
                  </View>
                  <Divider style={styles.summaryDivider} />
                  <View style={styles.previewRow}>
                    <Text style={styles.summaryTotalLabel}>{t('Total Escrow Hold')}</Text>
                    <Text style={styles.summaryTotalVal}>₹{(liveCalc.totalPaise / 100).toFixed(0)}</Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.modalTrustBox}>
                <MaterialCommunityIcons name="shield-check-outline" size={16} color="#15803D" />
                <Text style={styles.modalTrustText}>
                  {t('The owner has 12 hours to accept. Deposit is refunded in full on clean return.')}
                </Text>
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  activeOpacity={0.85}
                  onPress={() => setConfirmVisible(false)}
                >
                  <Text style={styles.modalCancelText}>{t('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, bookMutation.isPending && { opacity: 0.65 }]}
                  activeOpacity={0.85}
                  disabled={bookMutation.isPending}
                  onPress={() => bookMutation.mutate()}
                >
                  {bookMutation.isPending ? (
                    <ActivityIndicator size={16} color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="check-circle-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.modalConfirmText}>{t('Confirm & Send')}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    summaryCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        borderLeftColor: '#16A34A',
        gap: 14,
    },
    summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    thumbBox: {
        width: 84,
        height: 84,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 4,
        overflow: 'hidden',
    },
    thumbImg: { width: '100%', height: '100%' },
    itemTitle: { fontWeight: '800', color: '#0F172A' },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 2 },
    catPill: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    catPillText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    condPill: { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    condPillText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
    pickupPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    pickupText: { fontSize: 12, color: '#475569', fontWeight: '600' },
    ratesRow: { flexDirection: 'row', gap: 10 },
    rateBox: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingVertical: 10,
        alignItems: 'center',
    },
    depositBox: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    rateVal: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    rateUnit: { fontSize: 11, color: '#64748B', marginTop: 2 },
    rulesStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        padding: 10,
    },
    rulesText: { flex: 1, fontSize: 12, color: '#334155', lineHeight: 17 },
    warnBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 12,
        padding: 12,
    },
    warnBannerText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#B45309' },
    errBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        padding: 12,
    },
    errBannerText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#DC2626' },
    formCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBadge: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: '#16A34A',
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepBadgeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    fieldGroup: { gap: 8 },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    unitSwitch: {
        flexDirection: 'row',
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 4,
        gap: 6,
    },
    unitOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 9,
    },
    unitOptionActive: { backgroundColor: '#16A34A' },
    unitOptionText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    unitOptionTextActive: { color: '#FFFFFF' },
    durationBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
    stepper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        overflow: 'hidden',
    },
    stepperBtn: {
        width: 38,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F1F5F9',
    },
    stepperInput: {
        width: 52,
        height: 40,
        backgroundColor: '#FFFFFF',
        textAlign: 'center',
        fontSize: 15,
        fontWeight: '700',
    },
    presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flex: 1 },
    presetPill: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    presetPillActive: { backgroundColor: '#DCFCE7', borderColor: '#16A34A' },
    presetPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
    presetPillTextActive: { color: '#15803D' },
    input: { backgroundColor: '#FFFFFF' },
    windowBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        borderRadius: 12,
        padding: 12,
        gap: 10,
    },
    windowCol: { flex: 1 },
    windowLabel: { fontSize: 10, fontWeight: '800', color: '#15803D', letterSpacing: 0.5 },
    windowVal: { fontSize: 13, fontWeight: '700', color: '#0F172A', marginTop: 2 },
    inlineErr: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FEF2F2',
        borderRadius: 10,
        padding: 10,
    },
    inlineErrText: { fontSize: 12, color: '#DC2626', fontWeight: '600' },
    previewBox: {
        backgroundColor: '#F0FDF4',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#BBF7D0',
    },
    previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 2 },
    previewLabel: { fontSize: 13, color: '#334155', fontWeight: '600' },
    previewAmt: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    totalLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    totalAmt: { fontSize: 18, fontWeight: '800', color: '#15803D' },
    escrowNote: { fontSize: 12, color: '#166534', marginTop: 8, lineHeight: 17 },
    trustCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    trustGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    trustItem: { flex: 1, minWidth: 200, gap: 4 },
    trustIconBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 2,
    },
    trustTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    trustSub: { fontSize: 12, color: '#64748B', lineHeight: 16 },
    bookBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#16A34A',
        paddingVertical: 15,
        borderRadius: 12,
    },
    bookBtnDisabled: { backgroundColor: '#94A3B8' },
    bookBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.52)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCard: {
        width: '100%',
        maxWidth: 460,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 22,
        gap: 14,
        shadowColor: '#0F172A',
        shadowOpacity: 0.22,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
    },
    modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    modalIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#DCFCE7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalHeaderText: { flex: 1, gap: 2 },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalItemName: { fontSize: 13, fontWeight: '600', color: '#475569' },
    modalTimePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: '#F0F9FF',
        borderWidth: 1,
        borderColor: '#BAE6FD',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    modalTimeText: { fontSize: 12, fontWeight: '700', color: '#0369A1', flex: 1 },
    dialogSummary: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    summaryMuted: { fontSize: 13, color: '#475569' },
    summaryBold: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
    summaryGreen: { fontSize: 13, color: '#15803D' },
    summaryGreenBold: { fontSize: 13, fontWeight: '700', color: '#15803D' },
    summaryDivider: { marginVertical: 4 },
    summaryTotalLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    summaryTotalVal: { fontSize: 16, fontWeight: '800', color: '#15803D' },
    modalTrustBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: '#ECFDF5',
        borderRadius: 10,
        padding: 10,
    },
    modalTrustText: { flex: 1, fontSize: 12, color: '#065F46', lineHeight: 17 },
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 2 },
    modalCancelBtn: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 11,
        borderRadius: 11,
        backgroundColor: '#F1F5F9',
    },
    modalCancelText: { fontSize: 13, fontWeight: '700', color: '#334155' },
    modalConfirmBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 11,
        borderRadius: 11,
        backgroundColor: '#16A34A',
    },
    modalConfirmText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
