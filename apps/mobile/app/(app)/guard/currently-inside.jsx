import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator, Alert, } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getCurrentlyInside, markManualVisitorExit, confirmVisitorExit } from '../../../src/services/society-help';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber, formatLocaleTime } from '../../../src/i18n/index';
import TranslatedText from '../../../src/components/TranslatedText';
export default function CurrentlyInsideScreen() {
    const { t, i18n } = useTranslation();
    const translateKnown = (val) => (val && i18n.exists(val) ? t(val) : val);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [manualVisitors, setManualVisitors] = useState([]);
    const [passesInside, setPassesInside] = useState([]);
    const [approvedVisitorsInside, setApprovedVisitorsInside] = useState([]);
    const [totalInsideApproved, setTotalInsideApproved] = useState(0);
    const [totalInsideManual, setTotalInsideManual] = useState(0);
    const [totalInsidePasses, setTotalInsidePasses] = useState(0);
    const [activeTab, setActiveTab] = useState('ALL');
    const [actionLoadingId, setActionLoadingId] = useState(null);
    const loadData = async () => {
        try {
            const res = await getCurrentlyInside();
            setManualVisitors(res.data.manualVisitors || []);
            setPassesInside(res.data.passesInside || []);
            setApprovedVisitorsInside(res.data.approvedVisitorsInside || []);
            setTotalInsideApproved(res.data.totalInsideApproved || 0);
            setTotalInsideManual(res.data.totalInsideManual || 0);
            setTotalInsidePasses(res.data.totalInsidePasses || 0);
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
    const handle1TapExit = async (logId, visitorName, itemType = 'MANUAL') => {
        try {
            setActionLoadingId(logId);
            if (itemType === 'APPROVED_VISITOR') {
                await confirmVisitorExit(logId);
            }
            else {
                await markManualVisitorExit(logId);
            }
            Alert.alert(t('Exit Recorded'), t('{{visitorName}} marked exited successfully.', { visitorName }));
            loadData();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to record exit.'));
        }
        finally {
            setActionLoadingId(null);
        }
    };
    const grandTotal = totalInsideApproved + totalInsideManual + totalInsidePasses;
    return (<View style={styles.container}>
      
      <View style={styles.headerCard}>
        <View style={styles.headcountBadge}>
          <Text style={styles.headcountNum}>{formatLocaleNumber(grandTotal, i18n.language)}</Text>
          <Text style={styles.headcountLabel}>{t('TOTAL PEOPLE INSIDE')}</Text>
        </View>
        <View style={styles.splitRow}>
          <View style={styles.splitBox}>
            <Text style={styles.splitNum}>{formatLocaleNumber(totalInsidePasses, i18n.language)}</Text>
            <Text style={styles.splitLabel}>{t('Via QR Passes')}</Text>
          </View>
          <View style={styles.splitBox}>
            <Text style={styles.splitNum}>{formatLocaleNumber(totalInsideManual, i18n.language)}</Text>
            <Text style={styles.splitLabel}>{t('Via Notepad')}</Text>
          </View>
        </View>
      </View>

      
      <View style={styles.tabRow}>
        {['ALL', 'MANUAL', 'PASSES'].map((tab) => (<TouchableOpacity key={tab} style={[styles.tabBtn, activeTab === tab && styles.tabBtnActive]} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab === 'ALL'
                ? t('All ({{count}})', { count: formatLocaleNumber(grandTotal, i18n.language) })
                : tab === 'MANUAL'
                    ? t('Visitors ({{count}})', { count: formatLocaleNumber(totalInsideApproved + totalInsideManual, i18n.language) })
                    : t('QR Passes ({{count}})', { count: formatLocaleNumber(totalInsidePasses, i18n.language) })}
            </Text>
          </TouchableOpacity>))}
      </View>

      {loading ? (<View style={styles.centered}>
          <ActivityIndicator size="large" color="#1E3A8A"/>
        </View>) : (<FlatList contentContainerStyle={{ padding: 16 }} data={activeTab === 'ALL'
                ? [
                    ...approvedVisitorsInside.map((v) => ({ ...v, _id: v.id, itemType: 'APPROVED_VISITOR' })),
                    ...manualVisitors.map((m) => ({ ...m, itemType: 'MANUAL' })),
                    ...passesInside.map((p) => ({ ...p, itemType: 'PASS' })),
                ]
                : activeTab === 'MANUAL'
                    ? [
                        ...approvedVisitorsInside.map((v) => ({ ...v, _id: v.id, itemType: 'APPROVED_VISITOR' })),
                        ...manualVisitors.map((m) => ({ ...m, itemType: 'MANUAL' })),
                    ]
                    : passesInside.map((p) => ({ ...p, itemType: 'PASS' }))} keyExtractor={(item) => `${item.itemType}-${item._id}`} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
                    setRefreshing(true);
                    loadData();
                }}/>} ListEmptyComponent={<View style={styles.emptyBox}>
              <MaterialCommunityIcons name="check-circle-outline" size={48} color="#94A3B8"/>
              <Text style={styles.emptyText}>{t('No visitors or passes currently inside')}</Text>
            </View>} renderItem={({ item }) => {
                if (item.itemType === 'APPROVED_VISITOR') {
                    const v = item;
                    const isExiting = actionLoadingId === v.id;
                    return (<View style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={[styles.iconCircle, { backgroundColor: '#CCFBF1' }]}>
                      <MaterialCommunityIcons name="account-check" size={22} color="#0F766E"/>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <TranslatedText style={styles.cardName}>{v.visitorName}</TranslatedText>
                      <Text style={styles.cardSubtitle}>
                        <TranslatedText style={styles.cardSubtitle}>{v.purpose}</TranslatedText> • {v.requestCode}
                      </Text>
                    </View>
                    <View style={styles.flatPill}>
                      <Text style={styles.flatPillText}>{t('Flat {{flatCode}}', { flatCode: v.flatCode })}</Text>
                    </View>
                  </View>

                  <View style={styles.cardBody}>
                    <Text style={styles.timeText}>
                      {t('In')}: {formatLocaleTime(v.entryConfirmedAt, { hour: '2-digit', minute: '2-digit' }, i18n.language)} •{' '}
                      {formatLocaleNumber(v.peopleCount || 1, i18n.language)} {(v.peopleCount || 1) > 1 ? t('Persons') : t('Person')}
                    </Text>
                    {v.decisionByName ? (<Text style={styles.timeText}>{t('Approved by: {{name}}', { name: v.decisionByName })}</Text>) : null}
                  </View>

                  <TouchableOpacity style={styles.exitBtn} onPress={() => handle1TapExit(v.id, v.visitorName, 'APPROVED_VISITOR')} disabled={isExiting}>
                    {isExiting ? (<ActivityIndicator size="small" color="#FFFFFF"/>) : (<>
                        <MaterialCommunityIcons name="logout" size={16} color="#FFFFFF"/>
                        <Text style={styles.exitBtnText}>{t('1-Tap Mark Exit')}</Text>
                      </>)}
                  </TouchableOpacity>
                </View>);
                }
                if (item.itemType === 'MANUAL') {
                    const m = item;
                    const isExiting = actionLoadingId === m._id;
                    return (<View style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.iconCircle}>
                      <MaterialCommunityIcons name={m.visitorType === 'DELIVERY' ? 'moped' : 'account'} size={22} color="#1E3A8A"/>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <TranslatedText style={styles.cardName}>{m.visitorName}</TranslatedText>
                      <Text style={styles.cardSubtitle}>
                        {m.visitorType === 'DELIVERY' ? t('Delivery ({{company}})', { company: translateKnown(m.deliveryCompany) || t('Courier') }) : translateKnown(m.purpose)}
                      </Text>
                    </View>
                    <View style={styles.flatPill}>
                      <Text style={styles.flatPillText}>{t('Flat {{flatCode}}', { flatCode: m.flatCode })}</Text>
                    </View>
                  </View>

                  <View style={styles.cardBody}>
                    <Text style={styles.timeText}>
                      {t('In')}: {formatLocaleTime(m.inTime, { hour: '2-digit', minute: '2-digit' }, i18n.language)} •{' '}
                      {formatLocaleNumber(m.peopleCount, i18n.language)} {m.peopleCount > 1 ? t('Persons') : t('Person')}
                    </Text>
                    {m.vehicleNumber ? (<Text style={styles.timeText}>{t('Vehicle: {{num}}', { num: m.vehicleNumber })}</Text>) : null}
                  </View>

                  
                  <TouchableOpacity style={styles.exitBtn} onPress={() => handle1TapExit(m._id, m.visitorName)} disabled={isExiting}>
                    {isExiting ? (<ActivityIndicator size="small" color="#FFFFFF"/>) : (<>
                        <MaterialCommunityIcons name="logout" size={16} color="#FFFFFF"/>
                        <Text style={styles.exitBtnText}>{t('1-Tap Mark Exit')}</Text>
                      </>)}
                  </TouchableOpacity>
                </View>);
                }
                else {
                    const p = item;
                    return (<View style={[styles.card, { borderColor: '#BFDBFE' }]}>
                  <View style={styles.cardHeader}>
                    <View style={[styles.iconCircle, { backgroundColor: '#DBEAFE' }]}>
                      <MaterialCommunityIcons name="qrcode" size={22} color="#1E40AF"/>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <TranslatedText style={styles.cardName}>{p.visitorName || p.ownerName}</TranslatedText>
                      <Text style={[styles.cardSubtitle, { color: '#1E40AF' }]}>
                        {(p.passType && i18n.exists(p.passType) ? t(p.passType) : p.passType.replace('_', ' '))} • {t('Code')}: {p.passCode}
                      </Text>
                    </View>
                    {p.flatCode ? (<View style={styles.flatPill}>
                        <Text style={styles.flatPillText}>{t('Flat {{flatCode}}', { flatCode: p.flatCode })}</Text>
                      </View>) : null}
                  </View>

                  <View style={styles.cardBody}>
                    <Text style={styles.timeText}>
                      {t('Entered')}: {formatLocaleNumber(p.peopleEnteredTotal, i18n.language)} • {t('Exited')}: {formatLocaleNumber(p.peopleExitedTotal, i18n.language)} •{' '}
                      <Text style={{ fontWeight: '700', color: '#16A34A' }}>
                        {t('Inside')}: {formatLocaleNumber(p.peopleCurrentlyInside, i18n.language)}
                      </Text>
                    </Text>
                    {p.serviceCategory ? (<Text style={styles.timeText}>{t('Service')}: {translateKnown(p.serviceCategory)}</Text>) : null}
                  </View>
                </View>);
                }
            }}/>)}
    </View>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    headerCard: {
        backgroundColor: '#1E3A8A',
        padding: 16,
        borderBottomLeftRadius: 20,
        borderBottomRightRadius: 20,
    },
    headcountBadge: { alignItems: 'center', marginBottom: 12 },
    headcountNum: { fontSize: 36, fontWeight: '900', color: '#FFFFFF' },
    headcountLabel: { fontSize: 12, fontWeight: '700', color: '#93C5FD', letterSpacing: 1 },
    splitRow: { flexDirection: 'row', gap: 10 },
    splitBox: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderRadius: 12,
        padding: 10,
        alignItems: 'center',
    },
    splitNum: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
    splitLabel: { fontSize: 11, color: '#BFDBFE', marginTop: 2 },
    tabRow: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 12, gap: 8 },
    tabBtn: {
        flex: 1,
        paddingVertical: 8,
        paddingHorizontal: 6,
        borderRadius: 20,
        backgroundColor: '#E2E8F0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabBtnActive: { backgroundColor: '#1E3A8A' },
    tabText: { fontSize: 12, fontWeight: '700', color: '#475569', textAlign: 'center' },
    tabTextActive: { color: '#FFFFFF' },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    emptyBox: { alignItems: 'center', marginTop: 50 },
    emptyText: { marginTop: 10, fontSize: 14, color: '#94A3B8', fontWeight: '600' },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    iconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardName: { fontSize: 15, fontWeight: '700', color: '#1E293B' },
    cardSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
    flatPill: {
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    flatPillText: { fontSize: 12, fontWeight: '700', color: '#1E40AF' },
    cardBody: { marginTop: 10 },
    timeText: { fontSize: 12, color: '#475569', marginBottom: 2 },
    exitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#DC2626',
        borderRadius: 8,
        paddingVertical: 8,
        marginTop: 10,
    },
    exitBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
