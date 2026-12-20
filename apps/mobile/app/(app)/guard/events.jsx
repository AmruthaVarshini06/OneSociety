import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getEventsDashboard } from '../../../src/services/society-help';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber } from '../../../src/i18n/index';
import TranslatedText from '../../../src/components/TranslatedText';
import { getSecurityEventType, isSecurityEvent, isSecurityRelevantEvent } from '../../../src/utils/security-events';
export default function GuardEventsScreen() {
    const { t, i18n } = useTranslation();
    const translateKnown = (val) => (val && i18n.exists(val) ? t(val) : val);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [todayEvents, setTodayEvents] = useState([]);
    const [upcomingEvents, setUpcomingEvents] = useState([]);
    const [loadError, setLoadError] = useState('');
    const loadData = async () => {
        setLoadError('');
        try {
            const res = await getEventsDashboard();
            const data = res.data || {};
            const today = Array.isArray(data.today) ? data.today : data.todayEvents;
            const upcoming = Array.isArray(data.upcoming) ? data.upcoming : data.upcomingEvents;
            setTodayEvents((Array.isArray(today) ? today : []).filter(isSecurityRelevantEvent));
            setUpcomingEvents((Array.isArray(upcoming) ? upcoming : []).filter(isSecurityRelevantEvent));
        }
        catch (error) {
            setLoadError(error?.response?.data?.error || error?.message || t('Failed to load events. Pull to retry.'));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    };
    useFocusEffect(useCallback(() => {
        loadData();
    }, []));
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
                setRefreshing(true);
                loadData();
            }}/>}>
      <Text style={styles.headerTitle}>{t('Society Events & Gatherings')}</Text>
      <Text style={styles.headerSubtitle}>
        {t('Anticipate visitor influx, parking demand, and sound volume limits.')}
      </Text>

      
      <View style={styles.sectionHeaderRow}>
        <MaterialCommunityIcons name="calendar-today" size={18} color="#1E3A8A"/>
        <Text style={styles.sectionTitle}>{t("Today's Active Events ({{count}})", { count: formatLocaleNumber(todayEvents.length, i18n.language) })}</Text>
      </View>

      {loading ? (<ActivityIndicator color="#1E3A8A" style={{ marginTop: 20 }}/>) : loadError ? (<View style={styles.emptyCard}>
          <Text style={styles.emptyText}>{loadError}</Text>
        </View>) : todayEvents.length > 0 ? (todayEvents.map((ev) => (<View key={ev._id} style={styles.activeCard}>
            <View style={styles.cardTop}>
              <View style={styles.flatBadge}>
                <Text style={styles.flatBadgeText}>
                  {ev.hostFlatCode === 'Common' ? t('Common Area') : t('Flat {{flatCode}}', { flatCode: ev.hostFlatCode })}
                </Text>
              </View>
              <Text style={styles.eventTime}>
                {ev.dailyTimeFrom} - {ev.dailyTimeTo}
              </Text>
            </View>

            <TranslatedText style={styles.eventTitle}>{translateKnown(ev.title)}</TranslatedText>
            <View style={[styles.relevanceBadge, isSecurityEvent(ev.eventType) && styles.securityBadge]}>
              <Text style={[styles.relevanceBadgeText, isSecurityEvent(ev.eventType) && styles.securityBadgeText]}>
                {isSecurityEvent(ev.eventType) ? t('Security Duty') : t('Gate & Visitor Event')}
              </Text>
            </View>
            <Text style={styles.eventType}>{translateKnown(getSecurityEventType(ev.eventType))}</Text>

            
            <View style={styles.metricsRow}>
              <View style={styles.metricItem}>
                <MaterialCommunityIcons name="account-group" size={16} color="#1E3A8A"/>
                <Text style={styles.metricLabel}>{t('Expected Visitors:')}</Text>
                <Text style={styles.metricVal}>{formatLocaleNumber(ev.estimatedVisitors, i18n.language)}</Text>
              </View>
              <View style={styles.metricItem}>
                <MaterialCommunityIcons name="car" size={16} color="#059669"/>
                <Text style={styles.metricLabel}>{t('Vehicles:')}</Text>
                <Text style={styles.metricVal}>{formatLocaleNumber(ev.expectedVehicles, i18n.language)}</Text>
              </View>
            </View>

            
            {ev.hasLoudSound ? (<View style={styles.soundWarning}>
                <MaterialCommunityIcons name="volume-high" size={16} color="#B45309"/>
                <Text style={styles.soundText}>
                  {t('Loud Sound ({{type}}) till {{time}}', { type: ev.loudSoundType || t('Music'), time: ev.loudSoundEndTime || ev.dailyTimeTo })}
                </Text>
              </View>) : null}

            {ev.isQuietHoursFlagged ? (<View style={styles.quietFlag}>
                <MaterialCommunityIcons name="alert" size={16} color="#DC2626"/>
                <Text style={styles.quietText}>
                  {t('Quiet Hours Alert: Sound permitted strictly till 10:00 PM!')}
                </Text>
              </View>) : null}

            {ev.presidentNotes ? (<View style={styles.presNote}>
                <Text style={styles.presNoteTitle}>{t('President Instruction:')}</Text>
                <TranslatedText style={styles.presNoteText}>{ev.presidentNotes}</TranslatedText>
              </View>) : null}
          </View>))) : (<View style={styles.emptyCard}>
          <Text style={styles.emptyText}>{t('No events scheduled for today')}</Text>
        </View>)}

      
      <View style={[styles.sectionHeaderRow, { marginTop: 24 }]}>
        <MaterialCommunityIcons name="calendar-clock" size={18} color="#475569"/>
        <Text style={[styles.sectionTitle, { color: '#475569' }]}>
          {t('Upcoming Events ({{count}})', { count: formatLocaleNumber(upcomingEvents.length, i18n.language) })}
        </Text>
      </View>

      {upcomingEvents.map((ev) => (<View key={ev._id} style={styles.upcomingCard}>
          <View style={styles.cardTop}>
            <View style={[styles.flatBadge, { backgroundColor: '#F1F5F9' }]}>
              <Text style={[styles.flatBadgeText, { color: '#475569' }]}>
                {ev.hostFlatCode === 'Common' ? t('Common Area') : t('Flat {{flatCode}}', { flatCode: ev.hostFlatCode })}
              </Text>
            </View>
            <Text style={styles.eventTime}>
              {formatLocaleDate(ev.startDate, { month: 'short', day: 'numeric' }, i18n.language)}
            </Text>
          </View>
          <TranslatedText style={styles.upcomingTitle}>{translateKnown(ev.title)}</TranslatedText>
          <View style={[styles.relevanceBadge, isSecurityEvent(ev.eventType) && styles.securityBadge]}>
            <Text style={[styles.relevanceBadgeText, isSecurityEvent(ev.eventType) && styles.securityBadgeText]}>
              {isSecurityEvent(ev.eventType) ? t('Security Duty') : t('Gate & Visitor Event')}
            </Text>
          </View>
          <Text style={styles.upcomingSub}>
            {t('{{eventType}} • ~{{count}} visitors • {{from}} - {{to}}', { eventType: translateKnown(getSecurityEventType(ev.eventType)), count: formatLocaleNumber(ev.estimatedVisitors, i18n.language), from: ev.dailyTimeFrom, to: ev.dailyTimeTo })}
          </Text>
        </View>))}
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16 },
    headerTitle: { fontSize: 20, fontWeight: '800', color: '#1E293B' },
    headerSubtitle: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 16 },
    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
    sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1E3A8A' },
    activeCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 2,
        borderColor: '#3B82F6',
        marginBottom: 12,
        shadowColor: '#1E3A8A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 2,
    },
    cardTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
    flatBadge: {
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    flatBadgeText: { fontSize: 13, fontWeight: '800', color: '#1E40AF' },
    eventTime: { fontSize: 13, fontWeight: '700', color: '#475569' },
    eventTitle: { fontSize: 17, fontWeight: '800', color: '#1E293B', marginTop: 8 },
    eventType: { fontSize: 13, color: '#64748B', marginTop: 2 },
    relevanceBadge: { alignSelf: 'flex-start', backgroundColor: '#EFF6FF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, marginTop: 6 },
    relevanceBadgeText: { color: '#1D4ED8', fontSize: 11, fontWeight: '800' },
    securityBadge: { backgroundColor: '#FEF3C7' },
    securityBadgeText: { color: '#92400E' },
    metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 10 },
    metricItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    metricLabel: { fontSize: 12, color: '#64748B' },
    metricVal: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    soundWarning: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF3C7',
        padding: 8,
        borderRadius: 8,
        marginTop: 10,
        gap: 6,
    },
    soundText: { fontSize: 12, fontWeight: '700', color: '#92400E', flex: 1 },
    quietFlag: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        padding: 8,
        borderRadius: 8,
        marginTop: 6,
        gap: 6,
    },
    quietText: { fontSize: 12, fontWeight: '700', color: '#991B1B', flex: 1 },
    presNote: {
        backgroundColor: '#F8FAFC',
        borderRadius: 8,
        padding: 8,
        marginTop: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    presNoteTitle: { fontSize: 11, fontWeight: '700', color: '#475569' },
    presNoteText: { fontSize: 12, color: '#1E293B', marginTop: 2 },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    emptyText: { color: '#94A3B8', fontSize: 13 },
    upcomingCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 12,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    upcomingTitle: { fontSize: 15, fontWeight: '700', color: '#1E293B', marginTop: 6 },
    upcomingSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
});
