import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Switch, ActivityIndicator, Alert, Modal, Share, Platform, } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { createCommunityEvent } from '../../../../src/services/society-help';
import { QrCodeDisplay } from '../../../../src/components/QrCodeDisplay';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
    validateTextField,
    validateDateStringField,
    validateTimeStringField,
    validateIntegerRangeField,
    extractApiError,
} from '../../../../src/utils/validation';
export default function NewEventScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const [title, setTitle] = useState('');
    const [eventType, setEventType] = useState('Birthday');
    const [startDateStr, setStartDateStr] = useState(todayStr);
    const [endDateStr, setEndDateStr] = useState(todayStr);
    const [dailyTimeFrom, setDailyTimeFrom] = useState('11:00');
    const [dailyTimeTo, setDailyTimeTo] = useState('18:00');
    const [estimatedVisitors, setEstimatedVisitors] = useState('25');
    const [expectedVehicles, setExpectedVehicles] = useState('6');
    const [hasLoudSound, setHasLoudSound] = useState(false);
    const [loudSoundType, setLoudSoundType] = useState('Speakers / Music');
    const [loudSoundEndTime, setLoudSoundEndTime] = useState('21:00');
    const [useCommonAreas, setUseCommonAreas] = useState(false);
    const [commonAreaName, setCommonAreaName] = useState('');
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState('');
    const [createdEvent, setCreatedEvent] = useState(null);
    const [copiedBanner, setCopiedBanner] = useState('');
    const getShareableUrl = (code) => {
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
            return `${window.location.origin}/visitor-pass/${code}`;
        }
        return `https://onesociety.local/visitor-pass/${code}`;
    };
    const handleCopyEventLink = async () => {
        if (!createdEvent?.guestPassCode)
            return;
        const url = getShareableUrl(createdEvent.guestPassCode);
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            try {
                await navigator.clipboard.writeText(url);
                setCopiedBanner(url);
                setTimeout(() => setCopiedBanner(''), 3000);
                return;
            }
            catch {
            }
        }
        if (Platform.OS !== 'web') {
            try {
                await Share.share({ message: t('OneSociety Event Guest Pass ({{title}}): {{url}}', { title: createdEvent.title, url }), url });
                return;
            }
            catch {
            }
        }
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.prompt(t('Copy guest pass link:'), url);
        }
    };
    const isQuietHoursWarning = hasLoudSound &&
        (loudSoundEndTime >= '22:00' || loudSoundEndTime < '06:00' || dailyTimeTo > '22:00');
    const handleSubmit = async () => {
        setFormError('');
        const titleErr = validateTextField(title, { required: true, label: 'Event title', min: 3, max: 150 });
        if (titleErr) {
            setFormError(t(titleErr));
            return;
        }
        const cleanDate = startDateStr.trim();
        const startErr = validateDateStringField(cleanDate, { required: true, label: 'Start date', disallowPast: true });
        if (startErr) {
            setFormError(t(startErr));
            return;
        }
        const cleanEnd = endDateStr.trim() || cleanDate;
        const endErr = validateDateStringField(cleanEnd, { required: true, label: 'End date', disallowPast: true });
        if (endErr) {
            setFormError(t(endErr));
            return;
        }
        if (cleanEnd < cleanDate) {
            setFormError(t('End date must be on or after start date.'));
            return;
        }
        const fromTimeErr = validateTimeStringField(dailyTimeFrom, { required: true, label: 'Start time' });
        if (fromTimeErr) {
            setFormError(t(fromTimeErr));
            return;
        }
        const toTimeErr = validateTimeStringField(dailyTimeTo, { required: true, label: 'End time' });
        if (toTimeErr) {
            setFormError(t(toTimeErr));
            return;
        }
        const visitorsErr = validateIntegerRangeField(estimatedVisitors, { required: true, label: 'Estimated visitors', min: 1, max: 5000 });
        if (visitorsErr) {
            setFormError(t(visitorsErr));
            return;
        }
        const vehiclesErr = validateIntegerRangeField(expectedVehicles || '0', { required: false, label: 'Expected vehicles', min: 0, max: 2000 });
        if (vehiclesErr) {
            setFormError(t(vehiclesErr));
            return;
        }
        if (hasLoudSound) {
            const soundEndErr = validateTimeStringField(loudSoundEndTime, { required: true, label: 'Music end time' });
            if (soundEndErr) {
                setFormError(t(soundEndErr));
                return;
            }
        }
        if (useCommonAreas && !commonAreaName.trim()) {
            setFormError(t('Please specify the exact clubhouse or common area venue.'));
            return;
        }
        try {
            setSubmitting(true);
            const res = await createCommunityEvent({
                title: title.trim(),
                eventType,
                startDate: new Date(`${cleanDate}T00:00:00`).toISOString(),
                endDate: new Date(`${cleanEnd}T23:59:59`).toISOString(),
                dailyTimeFrom: dailyTimeFrom.trim(),
                dailyTimeTo: dailyTimeTo.trim(),
                estimatedVisitors: Number(estimatedVisitors),
                expectedVehicles: Number(expectedVehicles || 0),
                hasLoudSound,
                loudSoundType: hasLoudSound ? loudSoundType : undefined,
                loudSoundEndTime: hasLoudSound ? loudSoundEndTime : undefined,
                useCommonAreas,
                commonAreaName: useCommonAreas ? commonAreaName.trim() : undefined,
                notes: notes.trim() || undefined,
            });
            setCreatedEvent(res.data);
        }
        catch (err) {
            const { message } = extractApiError(err, t('Failed to create event.'));
            setFormError(message);
        }
        finally {
            setSubmitting(false);
        }
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.screenTitle}>{t('Announce Society Event')}</Text>
      <Text style={styles.screenSubtitle}>
        {t('Notifies security guard for visitor parking and keeps society informed. Single event guest pass will be auto-generated.')}
      </Text>

      {formError ? (<View style={styles.errorBanner}>
          <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
          <Text style={styles.errorBannerText}>{formError}</Text>
        </View>) : null}

      
      <View style={styles.formGroup}>
        <Text style={styles.label}>{t('Event Title *')}</Text>
        <TextInput style={styles.input} placeholder={t("e.g. Aarav's 5th Birthday Party")} value={title} onChangeText={setTitle}/>
      </View>

      
      <View style={styles.formGroup}>
        <Text style={styles.label}>{t('Community Event Category')}</Text>
        <View style={styles.chipRow}>
          {['Birthday', 'Puja', 'Housewarming', 'Engagement / Wedding', 'Other'].map((cat) => (<TouchableOpacity key={cat} style={[styles.chip, eventType === cat && styles.chipActive]} onPress={() => setEventType(cat)}>
              <Text style={[styles.chipText, eventType === cat && styles.chipTextActive]}>
                {t(cat)}
              </Text>
            </TouchableOpacity>))}
        </View>
      </View>

      
      <View style={styles.row}>
        <View style={[styles.formGroup, { flex: 1 }]}>
          <Text style={styles.label}>{t('Date (YYYY-MM-DD)')}</Text>
          <TextInput style={styles.input} value={startDateStr} onChangeText={(v) => {
            setStartDateStr(v);
            setEndDateStr(v);
        }}/>
        </View>
        <View style={[styles.formGroup, { flex: 1 }]}>
          <Text style={styles.label}>{t('Hours (From - To)')}</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TextInput style={[styles.input, { flex: 1 }]} value={dailyTimeFrom} onChangeText={setDailyTimeFrom} placeholder="11:00"/>
            <TextInput style={[styles.input, { flex: 1 }]} value={dailyTimeTo} onChangeText={setDailyTimeTo} placeholder="20:00"/>
          </View>
        </View>
      </View>

      
      <View style={styles.row}>
        <View style={[styles.formGroup, { flex: 1 }]}>
          <Text style={styles.label}>{t('Estimated Visitors')}</Text>
          <TextInput style={styles.input} keyboardType="number-pad" value={estimatedVisitors} onChangeText={setEstimatedVisitors} placeholder="25"/>
        </View>
        <View style={[styles.formGroup, { flex: 1 }]}>
          <Text style={styles.label}>{t('Expected Vehicles')}</Text>
          <TextInput style={styles.input} keyboardType="number-pad" value={expectedVehicles} onChangeText={setExpectedVehicles} placeholder="5"/>
        </View>
      </View>

      
      <View style={styles.toggleCard}>
        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>{t('Will there be loud music / speakers?')}</Text>
            <Text style={styles.toggleSub}>{t('Sound permitted until 10:00 PM (Quiet Hours start)')}</Text>
          </View>
          <Switch value={hasLoudSound} onValueChange={setHasLoudSound} trackColor={{ false: '#CBD5E1', true: '#93C5FD' }} thumbColor={hasLoudSound ? '#1E3A8A' : '#F1F5F9'}/>
        </View>

        {hasLoudSound ? (<View style={{ marginTop: 12 }}>
            <Text style={styles.label}>{t('Music End Time (e.g. 21:30)')}</Text>
            <TextInput style={styles.input} value={loudSoundEndTime} onChangeText={setLoudSoundEndTime} placeholder="21:00"/>
          </View>) : null}
      </View>

      
      {isQuietHoursWarning ? (<View style={styles.warningBox}>
          <MaterialCommunityIcons name="alert-octagon" size={24} color="#DC2626"/>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.warningTitle}>{t('Society Quiet Hours Warning (10 PM - 6 AM)')}</Text>
            <Text style={styles.warningDesc}>
              {t('Loud sound scheduled past 22:00 (10:00 PM) will be automatically flagged to the society president and security guards. Please plan to reduce volume by 10 PM.')}
            </Text>
          </View>
        </View>) : null}

      
      <View style={styles.toggleCard}>
        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>{t('Using Clubhouse / Common Areas?')}</Text>
            <Text style={styles.toggleSub}>{t('e.g. Lawn, terrace, clubhouse hall')}</Text>
          </View>
          <Switch value={useCommonAreas} onValueChange={setUseCommonAreas} trackColor={{ false: '#CBD5E1', true: '#93C5FD' }} thumbColor={useCommonAreas ? '#1E3A8A' : '#F1F5F9'}/>
        </View>
        {useCommonAreas ? (<View style={{ marginTop: 12 }}>
            <Text style={styles.label}>{t('Exact Venue / Place *')}</Text>
            <TextInput style={styles.input} placeholder={t('e.g. Clubhouse Hall, Main Lawn, Block A Terrace')} value={commonAreaName} onChangeText={setCommonAreaName}/>
          </View>) : null}
      </View>

      
      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? (<ActivityIndicator color="#FFFFFF"/>) : (<Text style={styles.submitBtnText}>{t('Announce Event & Generate Guest Pass')}</Text>)}
      </TouchableOpacity>

      <Modal visible={!!createdEvent} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('Event Announced! 🎉')}</Text>
            <Text style={styles.modalSub}>
              {createdEvent?.title} • {t('Share this single pass code with all guests for gate entry')}
            </Text>
            {createdEvent?.guestPassCode ? (<>
                <QrCodeDisplay code={createdEvent.guestPassCode} size={180}/>
                <View style={styles.linkBox}>
                  <Text style={styles.linkLabel}>{t('Shareable Pass Link:')}</Text>
                  <Text style={styles.linkText} numberOfLines={1}>{getShareableUrl(createdEvent.guestPassCode)}</Text>
                </View>
                {copiedBanner ? (<Text style={styles.copiedText}>{t('✓ Link copied to clipboard!')}</Text>) : null}
                <TouchableOpacity style={styles.copyLinkBtn} onPress={handleCopyEventLink}>
                  <MaterialCommunityIcons name="content-copy" size={18} color="#FFFFFF"/>
                  <Text style={styles.copyLinkBtnText}>{t('Copy Pass Link')}</Text>
                </TouchableOpacity>
              </>) : null}
            <TouchableOpacity style={styles.doneBtn} onPress={() => {
                setCreatedEvent(null);
                router.replace('/(app)/society-help/events');
            }}>
              <Text style={styles.doneBtnText}>{t('View Community Events')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16 },
    screenTitle: { fontSize: 20, fontWeight: '800', color: '#1E293B' },
    screenSubtitle: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 16 },
    formGroup: { marginBottom: 14 },
    row: { flexDirection: 'row', gap: 10 },
    label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 6 },
    input: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    chipActive: { backgroundColor: '#DBEAFE', borderColor: '#93C5FD' },
    chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    chipTextActive: { color: '#1E40AF' },
    securityCategoryLabel: { marginTop: 14 },
    toggleCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: 14,
    },
    toggleRow: { flexDirection: 'row', alignItems: 'center' },
    toggleTitle: { fontSize: 14, fontWeight: '700', color: '#1E293B' },
    toggleSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
    warningBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        borderWidth: 1.5,
        borderColor: '#FCA5A5',
        borderRadius: 12,
        padding: 12,
        marginBottom: 14,
    },
    warningTitle: { fontSize: 13, fontWeight: '800', color: '#991B1B' },
    warningDesc: { fontSize: 12, color: '#7F1D1D', marginTop: 2, lineHeight: 16 },
    submitBtn: {
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 10,
        marginBottom: 30,
    },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
    errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', borderRadius: 10, padding: 12, marginBottom: 14 },
    errorBannerText: { color: '#991B1B', fontSize: 13, fontWeight: '700', flex: 1 },
    modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    modalCard: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, alignItems: 'center' },
    modalTitle: { fontSize: 18, fontWeight: '900', color: '#15803D', marginBottom: 4 },
    modalSub: { fontSize: 13, color: '#475569', textAlign: 'center', marginBottom: 12 },
    doneBtn: { width: '100%', backgroundColor: '#1E3A8A', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 12 },
    doneBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
    linkBox: { width: '100%', backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#E2E8F0', marginTop: 10 },
    linkLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', marginBottom: 2 },
    linkText: { fontSize: 12, color: '#1E40AF', fontWeight: '600' },
    copiedText: { color: '#15803D', fontWeight: '700', fontSize: 13, marginTop: 8 },
    copyLinkBtn: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#16A34A', borderRadius: 12, paddingVertical: 12, marginTop: 10 },
    copyLinkBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
