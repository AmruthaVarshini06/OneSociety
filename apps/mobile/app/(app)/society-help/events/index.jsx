import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Alert, Modal, Share, Platform, } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getEventsDashboard } from '../../../../src/services/society-help';
import { QrCodeDisplay } from '../../../../src/components/QrCodeDisplay';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, translateIfKnown } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
import { getSecurityEventType } from '../../../../src/utils/security-events';
export default function EventsIndexScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const [activeTab, setActiveTab] = useState('TODAY');
    const [events, setEvents] = useState({ today: [], upcoming: [], past: [] });
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [passModalEvent, setPassModalEvent] = useState(null);
    const [copiedBanner, setCopiedBanner] = useState('');
    const getShareableUrl = (code) => {
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
            return `${window.location.origin}/visitor-pass/${code}`;
        }
        return `https://onesociety.local/visitor-pass/${code}`;
    };
    const handleCopyEventLink = async (ev) => {
        const url = getShareableUrl(ev.guestPassCode);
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
                await Share.share({ message: `OneSociety Event Guest Pass (${translateIfKnown(ev.title, ev.title)}): ${url}`, url });
                return;
            }
            catch {
            }
        }
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.prompt('Copy guest pass link:', url);
        }
    };
    const loadData = async () => {
        try {
            const res = await getEventsDashboard();
            const d = res.data || {};
            setEvents({
                today: Array.isArray(d.today) ? d.today : (Array.isArray(d.todayEvents) ? d.todayEvents : []),
                upcoming: Array.isArray(d.upcoming) ? d.upcoming : (Array.isArray(d.upcomingEvents) ? d.upcomingEvents : []),
                past: Array.isArray(d.past) ? d.past : (Array.isArray(d.pastEvents) ? d.pastEvents : []),
            });
        }
        catch {
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    };
    useFocusEffect(useCallback(() => {
        loadData();
    }, []));
    const currentList = (activeTab === 'TODAY'
        ? events?.today
        : activeTab === 'UPCOMING'
            ? events?.upcoming
            : events?.past) || [];
    return (<View style={styles.container}>
      
      <View style={styles.tabBar}>
        {['TODAY', 'UPCOMING', 'PAST'].map((tab) => (<TouchableOpacity key={tab} style={[styles.tabItem, activeTab === tab && styles.tabItemActive]} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabLabel, activeTab === tab && styles.tabLabelActive]}>
              {tab === 'TODAY'
                ? t('Today ({{count}})', { count: (events?.today || []).length })
                : tab === 'UPCOMING'
                    ? t('Upcoming ({{count}})', { count: (events?.upcoming || []).length })
                    : t('Past ({{count}})', { count: (events?.past || []).length })}
            </Text>
          </TouchableOpacity>))}
      </View>

      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
                setRefreshing(true);
                loadData();
            }}/>}>
        {loading ? (<ActivityIndicator color="#1E3A8A" style={{ marginTop: 40 }}/>) : currentList.length > 0 ? (currentList.map((ev) => (<View key={ev._id} style={styles.eventCard}>
              <View style={styles.cardHeader}>
                <View style={styles.flatPill}>
                  <Text style={styles.flatPillText}>{t('Flat {{flatCode}}', { flatCode: ev.hostFlatCode })}</Text>
                </View>
                <Text style={styles.eventDate}>
                  {formatLocaleDate(ev.startDate, { month: 'short', day: 'numeric' })}{' '}
                  • {ev.dailyTimeFrom} - {ev.dailyTimeTo}
                </Text>
              </View>

              <TranslatedText style={styles.eventTitle}>{ev.title}</TranslatedText>
              <Text style={styles.eventType}>
                {translateIfKnown(getSecurityEventType(ev.eventType), getSecurityEventType(ev.eventType))}{ev.useCommonAreas && ev.commonAreaName ? (<> • 📍 <TranslatedText style={styles.eventType}>{ev.commonAreaName}</TranslatedText></>) : ''}
              </Text>

              
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <MaterialCommunityIcons name="account-group" size={16} color="#1E3A8A"/>
                  <Text style={styles.statText}>
                    {ev.estimatedVisitors != null
                      ? t('Visitors: {{entered}} entered / ~{{est}} exp', { entered: ev.guestsEnteredCount || 0, est: ev.estimatedVisitors })
                      : t('Visitors: {{entered}} entered', { entered: ev.guestsEnteredCount || 0 })}
                  </Text>
                </View>
                {ev.expectedVehicles ? (<View style={styles.statItem}>
                    <MaterialCommunityIcons name="car" size={16} color="#059669"/>
                    <Text style={styles.statText}>{t('Vehicles: {{count}}', { count: ev.expectedVehicles })}</Text>
                  </View>) : null}
              </View>

              
              {ev.hasLoudSound ? (<View style={styles.soundBadge}>
                  <MaterialCommunityIcons name="volume-high" size={16} color="#B45309"/>
                  <Text style={styles.soundBadgeText}>
                    {t('Loud sound ({{type}}) permitted till {{time}}', { type: ev.loudSoundType || t('Music'), time: ev.loudSoundEndTime })}
                  </Text>
                </View>) : null}

              {ev.isQuietHoursFlagged ? (<View style={styles.quietBadge}>
                  <MaterialCommunityIcons name="alert" size={16} color="#DC2626"/>
                  <Text style={styles.quietBadgeText}>
                    {ev.quietHoursWarning || t('Quiet Hours Alert: Loud noise not permitted past 10 PM')}
                  </Text>
                </View>) : null}

              
              {ev.isOverEstimateAlertSent ? (<View style={styles.overEstBadge}>
                  <MaterialCommunityIcons name="alert-circle" size={16} color="#C2410C"/>
                  <Text style={styles.overEstText}>
                    {t('Headcount Alert: Guests have exceeded 115% of estimate!')}
                  </Text>
                </View>) : null}

              
              {ev.presidentNotes ? (<View style={styles.presBox}>
                  <Text style={styles.presTitle}>{t('President Note:')}</Text>
                  <TranslatedText style={styles.presText}>{ev.presidentNotes}</TranslatedText>
                </View>) : null}

              
              {ev.guestPassCode ? (<TouchableOpacity style={styles.sharePassBtn} onPress={() => setPassModalEvent(ev)}>
                  <MaterialCommunityIcons name="qrcode" size={16} color="#1E3A8A"/>
                  <Text style={styles.sharePassText}>
                    {t('Event Guest Pass: {{code}} (Tap to Share)', { code: ev.guestPassCode })}
                  </Text>
                </TouchableOpacity>) : null}
            </View>))) : (<View style={styles.emptyCard}>
            <MaterialCommunityIcons name="party-popper" size={48} color="#94A3B8"/>
            <Text style={styles.emptyText}>{t('No events in this tab')}</Text>
          </View>)}
      </ScrollView>

      
      <TouchableOpacity style={styles.fab} onPress={() => router.push('/(app)/society-help/events/new')} activeOpacity={0.8}>
        <MaterialCommunityIcons name="plus" size={24} color="#FFFFFF"/>
        <Text style={styles.fabText}>{t('Announce Event')}</Text>
      </TouchableOpacity>

      <Modal visible={!!passModalEvent} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Event Guest Pass')}</Text>
              <TouchableOpacity onPress={() => setPassModalEvent(null)}>
                <MaterialCommunityIcons name="close" size={24} color="#64748B"/>
              </TouchableOpacity>
            </View>
            {passModalEvent ? (<>
                <Text style={styles.modalSub}>{translateIfKnown(passModalEvent.title, passModalEvent.title)}</Text>
                <QrCodeDisplay code={passModalEvent.guestPassCode} size={180} sublabel={t('Share this single pass code with all guests for gate entry')}/>
                <View style={styles.linkBox}>
                  <Text style={styles.linkLabel}>{t('Shareable Pass Link:')}</Text>
                  <Text style={styles.linkText} numberOfLines={1}>{getShareableUrl(passModalEvent.guestPassCode)}</Text>
                </View>
                {copiedBanner ? (<Text style={styles.copiedText}>{t('✓ Link copied to clipboard!')}</Text>) : null}
                <TouchableOpacity style={styles.copyLinkBtn} onPress={() => handleCopyEventLink(passModalEvent)}>
                  <MaterialCommunityIcons name="content-copy" size={18} color="#FFFFFF"/>
                  <Text style={styles.copyLinkBtnText}>{t('Copy Pass Link')}</Text>
                </TouchableOpacity>
              </>) : null}
          </View>
        </View>
      </Modal>
    </View>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    tabBar: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
    tabItem: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    tabItemActive: { borderBottomWidth: 2, borderBottomColor: '#1E3A8A' },
    tabLabel: { fontSize: 13, fontWeight: '700', color: '#64748B' },
    tabLabelActive: { color: '#1E3A8A' },
    content: { padding: 16, paddingBottom: 80 },
    eventCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    flatPill: { backgroundColor: '#EFF6FF', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    flatPillText: { fontSize: 12, fontWeight: '800', color: '#1E40AF' },
    eventDate: { fontSize: 12, fontWeight: '600', color: '#64748B' },
    eventTitle: { fontSize: 18, fontWeight: '800', color: '#1E293B', marginTop: 8 },
    eventType: { fontSize: 13, color: '#64748B', marginTop: 2 },
    statsRow: { flexDirection: 'row', gap: 16, marginTop: 10 },
    statItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    statText: { fontSize: 12, color: '#334155' },
    soundBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF3C7',
        padding: 8,
        borderRadius: 8,
        marginTop: 10,
        gap: 6,
    },
    soundBadgeText: { fontSize: 12, fontWeight: '700', color: '#92400E' },
    quietBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        padding: 8,
        borderRadius: 8,
        marginTop: 6,
        gap: 6,
    },
    quietBadgeText: { fontSize: 12, fontWeight: '700', color: '#991B1B' },
    overEstBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF7ED',
        padding: 8,
        borderRadius: 8,
        marginTop: 6,
        gap: 6,
    },
    overEstText: { fontSize: 12, fontWeight: '700', color: '#C2410C' },
    presBox: { backgroundColor: '#F8FAFC', padding: 8, borderRadius: 8, marginTop: 8, borderWidth: 1, borderColor: '#E2E8F0' },
    presTitle: { fontSize: 11, fontWeight: '700', color: '#475569' },
    presText: { fontSize: 12, color: '#1E293B', marginTop: 2 },
    sharePassBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        paddingVertical: 10,
        marginTop: 12,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    sharePassText: { fontSize: 13, fontWeight: '800', color: '#1E3A8A' },
    emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 32, alignItems: 'center', marginTop: 40 },
    emptyText: { marginTop: 10, fontSize: 14, color: '#94A3B8' },
    fab: {
        position: 'absolute',
        bottom: 20,
        right: 20,
        backgroundColor: '#1E3A8A',
        borderRadius: 24,
        paddingVertical: 12,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        shadowColor: '#1E3A8A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 4,
    },
    fabText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    modalCard: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, alignItems: 'center' },
    modalHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalSub: { fontSize: 14, fontWeight: '700', color: '#1E3A8A', marginBottom: 8, textAlign: 'center' },
    linkBox: { width: '100%', backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#E2E8F0', marginTop: 10 },
    linkLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', marginBottom: 2 },
    linkText: { fontSize: 12, color: '#1E40AF', fontWeight: '600' },
    copiedText: { color: '#15803D', fontWeight: '700', fontSize: 13, marginTop: 8 },
    copyLinkBtn: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#16A34A', borderRadius: 12, paddingVertical: 12, marginTop: 10 },
    copyLinkBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
