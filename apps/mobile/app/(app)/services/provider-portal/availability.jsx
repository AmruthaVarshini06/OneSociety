import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, Alert } from 'react-native';
import { Card, Text, Button, Chip, TextInput } from 'react-native-paper';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateMyAvailability } from '../../../../src/services/service-hub-providers';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
const DAYS = [
    { label: 'Mon', value: 1 },
    { label: 'Tue', value: 2 },
    { label: 'Wed', value: 3 },
    { label: 'Thu', value: 4 },
    { label: 'Fri', value: 5 },
    { label: 'Sat', value: 6 },
    { label: 'Sun', value: 0 },
];
export default function ProviderAvailabilityScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const [selectedDays, setSelectedDays] = useState([1, 2, 3, 4, 5, 6]);
    const [fromTime, setFromTime] = useState('09:00');
    const [toTime, setToTime] = useState('18:00');
    const [newBlockedDate, setNewBlockedDate] = useState('');
    const [blockedDates, setBlockedDates] = useState([]);
    const saveMutation = useMutation({
        mutationFn: async () => {
            if (!user)
                return;
            const dayNames = DAYS.filter((d) => selectedDays.includes(d.value)).map((d) => d.label).join(', ');
            const hoursStr = `${fromTime} - ${toTime}`;
            return updateMyAvailability(dayNames, hoursStr);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['external-provider-dashboard'] });
            Alert.alert(t('Saved'), t('Your working days and hours have been saved.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message || err.message);
        },
    });
    const toggleDay = (d) => {
        if (selectedDays.includes(d)) {
            if (selectedDays.length === 1)
                return;
            setSelectedDays(selectedDays.filter((x) => x !== d));
        }
        else {
            setSelectedDays([...selectedDays, d].sort());
        }
    };
    const addBlockedDate = () => {
        if (!newBlockedDate.trim())
            return;
        setBlockedDates([...blockedDates, newBlockedDate.trim()]);
        setNewBlockedDate('');
    };
    const removeBlockedDate = (idx) => {
        setBlockedDates(blockedDates.filter((_, i) => i !== idx));
    };
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.card} mode="elevated">
        <Card.Title title={t('Availability Settings')} subtitle={t('Residents cannot book time slots outside your availability')}/>
        <Card.Content style={{ gap: 14 }}>
          
          <Text variant="labelMedium" style={styles.label}>{t('Working Days of Week')}</Text>
          <View style={styles.daysRow}>
            {DAYS.map((d) => {
            const active = selectedDays.includes(d.value);
            return (<Chip key={d.value} selected={active} onPress={() => toggleDay(d.value)} style={[styles.dayChip, active && styles.activeChip]}>
                  {t(d.label)}
                </Chip>);
        })}
          </View>

          
          <Text variant="labelMedium" style={styles.label}>{t('Daily Working Hours')}</Text>
          <View style={styles.row}>
            <TextInput label={t('From (HH:MM)')} value={fromTime} onChangeText={setFromTime} style={[styles.input, { flex: 1 }]} mode="outlined"/>
            <TextInput label={t('To (HH:MM)')} value={toTime} onChangeText={setToTime} style={[styles.input, { flex: 1 }]} mode="outlined"/>
          </View>

          
          <Text variant="labelMedium" style={styles.label}>{t('Blocked Dates (Holidays / Leave)')}</Text>
          <View style={styles.row}>
            <TextInput label={t('Date (YYYY-MM-DD)')} value={newBlockedDate} onChangeText={setNewBlockedDate} placeholder="2026-12-25" style={[styles.input, { flex: 1 }]} mode="outlined"/>
            <Button mode="contained" onPress={addBlockedDate} style={{ justifyContent: 'center' }}>
              {t('Add Date')}
            </Button>
          </View>

          <View style={styles.blockedList}>
            {blockedDates.map((d, i) => (<Chip key={i} onClose={() => removeBlockedDate(i)} style={styles.blockedChip}>
                {d}
              </Chip>))}
            {blockedDates.length === 0 && (<Text variant="bodySmall" style={{ color: '#9E9E9E' }}>{t('No blocked leave dates configured.')}</Text>)}
          </View>

          <Button mode="contained" buttonColor="#1565C0" loading={saveMutation.isPending} onPress={() => saveMutation.mutate()} style={{ marginTop: 8 }}>
            {t('Save Availability')}
          </Button>
        </Card.Content>
      </Card>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16 },
    card: { borderRadius: 12, backgroundColor: '#ffffff', elevation: 2 },
    label: { fontWeight: '600', color: '#37474F' },
    daysRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    dayChip: { backgroundColor: '#ECEFF1' },
    activeChip: { backgroundColor: '#C8E6C9' },
    row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
    input: { backgroundColor: '#ffffff' },
    blockedList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 32 },
    blockedChip: { backgroundColor: '#FFEBEE' },
});
