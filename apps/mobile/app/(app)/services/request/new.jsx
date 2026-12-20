import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity, Modal } from 'react-native';
import { Card, Text, Button, TextInput, Chip, Divider, Avatar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { createRequest } from '../../../../src/services/service-hub-requests';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { translateServiceOption } from '../../../../src/i18n';
import {
    validateDateStringField,
    validateTimeStringField,
    validateFlatCodeField,
    validatePositiveNumberField,
    extractApiError,
} from '../../../../src/utils/validation';
const DAYS = [
    { label: 'Mon', value: 1 },
    { label: 'Tue', value: 2 },
    { label: 'Wed', value: 3 },
    { label: 'Thu', value: 4 },
    { label: 'Fri', value: 5 },
    { label: 'Sat', value: 6 },
    { label: 'Sun', value: 0 },
];
function getLocalDateStr(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export default function NewServiceRequestScreen() {
    const { t } = useTranslation();
    const { providerId, providerName, categorySlug, options } = useLocalSearchParams();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const parsedOptions = (() => {
        if (Array.isArray(options)) return options;
        if (typeof options !== 'string' || !options.trim()) return [];
        try {
            const parsed = JSON.parse(options);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    })();
    const todayStr = getLocalDateStr(0);
    const [selectedOption, setSelectedOption] = useState(parsedOptions[0] || 'General Service');
    const [workType, setWorkType] = useState('TEMPORARY');
    const [isOngoing, setIsOngoing] = useState(false);
    const [startDate, setStartDate] = useState(todayStr);
    const [endDate, setEndDate] = useState(getLocalDateStr(7));
    const [timeFrom, setTimeFrom] = useState('10:00');
    const [timeTo, setTimeTo] = useState('14:00');
    const [selectedDays, setSelectedDays] = useState([1, 2, 3, 4, 5]);
    const [flatNumber, setFlatNumber] = useState(user?.flatCode || 'A-102');
    const [requirementsText, setRequirementsText] = useState('');
    const [proposedBudgetRs, setProposedBudgetRs] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [peopleCount, setPeopleCount] = useState('4');
    const [dietPreference, setDietPreference] = useState('VEG');
    const [subjectOrClass, setSubjectOrClass] = useState('Class 8 Maths');
    const [createdRequest, setCreatedRequest] = useState(null);
    const createMutation = useMutation({
        mutationFn: async () => {
            setErrorMsg('');
            const startErr = validateDateStringField(startDate, { required: true, label: 'Start date', disallowPast: true });
            if (startErr) throw new Error(t(startErr));
            if (!(workType === 'PERMANENT' && isOngoing)) {
                const endErr = validateDateStringField(endDate, { required: true, label: 'End date', disallowPast: true });
                if (endErr) throw new Error(t(endErr));
                if (endDate.trim() < startDate.trim()) {
                    throw new Error(t('End date must be on or after start date.'));
                }
            }
            const fromErr = validateTimeStringField(timeFrom, { required: true, label: 'Start time' });
            if (fromErr) throw new Error(t(fromErr));
            const toErr = validateTimeStringField(timeTo, { required: true, label: 'End time' });
            if (toErr) throw new Error(t(toErr));
            if (timeTo.trim() <= timeFrom.trim()) {
                throw new Error(t('End time must be later than start time.'));
            }
            const flatErr = validateFlatCodeField(flatNumber, { required: true, label: 'Flat number' });
            if (flatErr) throw new Error(t(flatErr));
            if (proposedBudgetRs.trim()) {
                const budgetErr = validatePositiveNumberField(proposedBudgetRs, { required: false, label: 'Proposed budget', min: 1, max: 1000000 });
                if (budgetErr) throw new Error(t(budgetErr));
            }
            const extraFieldValues = {};
            if (categorySlug?.includes('domestic') || categorySlug?.includes('maid')) {
                extraFieldValues.numberOfPeople = parseInt(peopleCount, 10) || 4;
                extraFieldValues.diet = dietPreference;
            }
            else if (categorySlug?.includes('education') || categorySlug?.includes('tutor')) {
                extraFieldValues.subjectOrClass = subjectOrClass;
            }
            const budgetPaise = proposedBudgetRs.trim() ? Math.round(parseFloat(proposedBudgetRs) * 100) : undefined;
            const payload = {
                providerProfileId: providerId,
                categorySlug: categorySlug || 'general',
                optionSlug: selectedOption.toLowerCase().replace(/\s+/g, '-'),
                workType,
                isOngoing: workType === 'PERMANENT' ? isOngoing : false,
                startDate: new Date(`${startDate.trim()}T00:00:00`),
                endDate: workType === 'PERMANENT' && isOngoing ? undefined : new Date(`${endDate.trim()}T23:59:59`),
                dailyTimeSlot: { from: timeFrom.trim(), to: timeTo.trim() },
                daysOfWeek: selectedDays,
                flatNumber: flatNumber.trim().toUpperCase(),
                requirementsText: requirementsText.trim() || `${selectedOption} for Flat ${flatNumber.trim().toUpperCase()}`,
                extraFieldValues,
                proposedBudgetPaise: budgetPaise,
            };
            const res = await createRequest(payload);
            return res.data;
        },
        onSuccess: (data) => {
            setCreatedRequest(data);
        },
        onError: (err) => {
            const { message } = extractApiError(err, t('Failed to send request'));
            setErrorMsg(message);
        },
    });
    const toggleDay = (day) => {
        if (selectedDays.includes(day)) {
            if (selectedDays.length === 1)
                return;
            setSelectedDays(selectedDays.filter((d) => d !== day));
        }
        else {
            setSelectedDays([...selectedDays, day].sort());
        }
    };
    const initials = String(providerName || 'PR').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.innerWrap}>
        <Card style={styles.heroCard} mode="elevated">
          <Card.Content style={styles.heroRow}>
            <Avatar.Text size={52} label={initials} style={{ backgroundColor: '#2563EB' }} color="#FFFFFF"/>
            <View style={{ flex: 1 }}>
              <Text variant="titleLarge" style={styles.heroTitle}>
                {t('Booking with {{name}}', { name: providerName || t('Provider') })}
              </Text>
              <Text variant="bodySmall" style={styles.heroSub}>
                {t('Fill in your schedule and service requirements')}
              </Text>
            </View>
          </Card.Content>
        </Card>

        {errorMsg ? (<View style={styles.errorBox}>
            <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>) : null}

        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 14 }}>
            <Text style={styles.sectionTitle}>{t('Select Service Option')}</Text>
            <View style={styles.chipRow}>
              {(parsedOptions.length > 0 ? parsedOptions : ['General Service']).map((opt) => (<TouchableOpacity key={opt} style={[styles.selectPill, selectedOption === opt && styles.selectPillActive]} onPress={() => setSelectedOption(opt)}>
                  <Text style={[styles.selectPillText, selectedOption === opt && styles.selectPillTextActive]}>
                    {translateServiceOption(opt)}
                  </Text>
                </TouchableOpacity>))}
            </View>

            <Divider />

            <Text style={styles.sectionTitle}>{t('Duration Type')}</Text>
            <View style={styles.pillRow}>
              {[
            { value: 'TEMPORARY', label: t('Temporary (Days/Weeks)') },
            { value: 'PERMANENT', label: t('Permanent (Monthly/Ongoing)') },
        ].map((item) => (<TouchableOpacity key={item.value} style={[styles.durationPill, workType === item.value && styles.durationPillActive]} onPress={() => setWorkType(item.value)}>
                  <Text style={[styles.durationText, workType === item.value && styles.durationTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>))}
            </View>

            {workType === 'PERMANENT' && (<Chip selected={isOngoing} onPress={() => setIsOngoing(!isOngoing)} icon={isOngoing ? 'check-circle' : 'circle-outline'} style={{ alignSelf: 'flex-start', backgroundColor: isOngoing ? '#DCFCE7' : '#F1F5F9' }}>
                {t('Ongoing Monthly Service (no fixed end date)')}
              </Chip>)}
          </Card.Content>
        </Card>

        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 14 }}>
            <Text style={styles.sectionTitle}>{t('Daily Time Slot')}</Text>

            <View style={styles.row}>
              <TextInput label={t('Start Date (YYYY-MM-DD)')} value={startDate} onChangeText={setStartDate} mode="outlined" dense style={styles.halfInput}/>
              {!(workType === 'PERMANENT' && isOngoing) && (<TextInput label={t('End Date (YYYY-MM-DD)')} value={endDate} onChangeText={setEndDate} mode="outlined" dense style={styles.halfInput}/>)}
            </View>

            <View style={styles.row}>
              <TextInput label={t('From (HH:MM)')} value={timeFrom} onChangeText={setTimeFrom} mode="outlined" dense style={styles.halfInput}/>
              <TextInput label={t('To (HH:MM)')} value={timeTo} onChangeText={setTimeTo} mode="outlined" dense style={styles.halfInput}/>
            </View>

            <View>
              <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>{t('Working Days')}</Text>
              <View style={styles.daysRow}>
                {DAYS.map((d) => {
            const active = selectedDays.includes(d.value);
            return (<TouchableOpacity key={d.value} style={[styles.dayPill, active && styles.dayPillActive]} onPress={() => toggleDay(d.value)}>
                      <Text style={[styles.dayPillText, active && styles.dayPillTextActive]}>{t(d.label)}</Text>
                    </TouchableOpacity>);
        })}
              </View>
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 12 }}>
            <Text style={styles.sectionTitle}>{t('Domestic Details')}</Text>
            <View style={styles.row}>
              <TextInput label={t('Flat / Unit Number')} value={flatNumber} onChangeText={setFlatNumber} mode="outlined" dense style={styles.halfInput}/>
              <TextInput label={t('Proposed Budget (₹, optional)')} value={proposedBudgetRs} onChangeText={setProposedBudgetRs} keyboardType="numeric" mode="outlined" dense left={<TextInput.Affix text="₹ "/>} style={styles.halfInput}/>
            </View>

            {(categorySlug?.includes('domestic') || categorySlug?.includes('maid')) && (<View style={styles.extraBox}>
                <TextInput label={t('Number of People in Household')} value={peopleCount} onChangeText={setPeopleCount} keyboardType="numeric" mode="outlined" dense style={{ backgroundColor: '#FFFFFF' }}/>
                <View style={styles.pillRow}>
                  {[
                { value: 'VEG', label: t('Vegetarian Only') },
                { value: 'NON_VEG', label: t('Veg & Non-Veg') },
            ].map((d) => (<TouchableOpacity key={d.value} style={[styles.durationPill, dietPreference === d.value && styles.durationPillActive]} onPress={() => setDietPreference(d.value)}>
                      <Text style={[styles.durationText, dietPreference === d.value && styles.durationTextActive]}>{d.label}</Text>
                    </TouchableOpacity>))}
                </View>
              </View>)}

            {(categorySlug?.includes('education') || categorySlug?.includes('tutor')) && (<TextInput label={t('Subject & Class / Standard')} value={subjectOrClass} onChangeText={setSubjectOrClass} mode="outlined" dense placeholder={t('e.g. Class 10 ICSE Physics, 3 days/week')} style={{ backgroundColor: '#FFFFFF' }}/>)}

            <TextInput label={t('Specific Requirements / Scope of Work')} value={requirementsText} onChangeText={setRequirementsText} mode="outlined" multiline numberOfLines={3} placeholder={t('e.g. Deep clean 3BHK, wash utensils twice daily, prefer morning slot...')} style={{ backgroundColor: '#FFFFFF' }}/>
          </Card.Content>
        </Card>

        <Button mode="contained" icon="send" buttonColor="#1E3A8A" contentStyle={{ paddingVertical: 6 }} style={styles.submitBtn} loading={createMutation.isPending} onPress={() => createMutation.mutate()}>
          {t('Send Service Request')}
        </Button>
      </View>

      <Modal visible={!!createdRequest} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.successIcon}>
              <MaterialCommunityIcons name="check-decagram" size={38} color="#15803D"/>
            </View>
            <Text style={styles.modalTitle}>{t('Request Sent!')}</Text>
            <Text style={styles.modalSub}>
              {t('Your request has been sent to {{name}}. They will be notified to accept and discuss terms.', { name: providerName || t('the provider') })}
            </Text>
            <Button mode="contained" buttonColor="#1E3A8A" style={{ width: '100%', marginTop: 14 }} onPress={() => {
            const reqId = createdRequest?.id || createdRequest?._id;
            setCreatedRequest(null);
            if (reqId) {
                router.replace(`/(app)/services/chat/${reqId}`);
            }
            else {
                router.replace('/(app)/services/my-services');
            }
        }}>
              {t('Chat with Provider')}
            </Button>
            <Button mode="outlined" style={{ width: '100%', marginTop: 8 }} onPress={() => {
            const reqId = createdRequest?.id || createdRequest?._id;
            setCreatedRequest(null);
            if (reqId) {
                router.replace(`/(app)/services/request/${reqId}`);
            }
            else {
                router.replace('/(app)/services/my-services');
            }
        }}>
              {t('View Request')}
            </Button>
          </View>
        </View>
      </Modal>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 780, alignSelf: 'center', gap: 14 },
    heroCard: { backgroundColor: '#1E3A8A', borderRadius: 20 },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    heroTitle: { fontWeight: '900', color: '#FFFFFF' },
    heroSub: { color: '#BFDBFE', marginTop: 2 },
    errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', padding: 12, borderRadius: 12 },
    errorText: { color: '#991B1B', fontSize: 13, fontWeight: '700', flex: 1 },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    sectionTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    selectPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' },
    selectPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    selectPillText: { fontSize: 13, fontWeight: '700', color: '#334155' },
    selectPillTextActive: { color: '#FFFFFF' },
    pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    durationPill: { flex: 1, minWidth: 160, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
    durationPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    durationText: { fontSize: 13, fontWeight: '700', color: '#334155' },
    durationTextActive: { color: '#FFFFFF' },
    row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    halfInput: { flex: 1, minWidth: 180, backgroundColor: '#FFFFFF' },
    daysRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    dayPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' },
    dayPillActive: { backgroundColor: '#DCFCE7', borderColor: '#16A34A' },
    dayPillText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    dayPillTextActive: { color: '#15803D' },
    extraBox: { backgroundColor: '#F8FAFC', padding: 12, borderRadius: 12, gap: 10, borderWidth: 1, borderColor: '#E2E8F0' },
    submitBtn: { borderRadius: 14 },
    modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    modalCard: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, alignItems: 'center' },
    successIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#DCFCE7', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    modalSub: { fontSize: 13, color: '#475569', textAlign: 'center', marginTop: 6 },
});
