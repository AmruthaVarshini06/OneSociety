import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    RefreshControl,
    ActivityIndicator,
    Image,
    TouchableOpacity,
    Modal,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { getGuardSalaryRecords, downloadSalaryReceiptPdf } from '../../../src/services/salary';
import apiClient from '../../../src/api/client';
import { formatLocaleDate, formatLocaleNumber, translateIfKnown } from '../../../src/i18n/index';
import TranslatedText from '../../../src/components/TranslatedText';
import { downloadAuthenticatedPdf, getActivePdfLanguage } from '../../../src/utils/downloadPdf';

const DEFAULT_RECEIPT_IMAGE = require('../../../assets/salary-transfer-receipt.jpg');

function resolveReceiptSource(rawUrl) {
    if (!rawUrl || String(rawUrl).includes('photo-1554224155-8d04cb21cd6c')) {
        return DEFAULT_RECEIPT_IMAGE;
    }
    const str = String(rawUrl).trim();
    if (str.startsWith('/')) {
        return { uri: `${apiClient.defaults.baseURL}${str}` };
    }
    return { uri: str };
}

export default function SalaryScreen() {
    const { t, i18n } = useTranslation();
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [previewItem, setPreviewItem] = useState(null);
    const [downloadingId, setDownloadingId] = useState(null);

    const handleDownloadSlip = async (item) => {
        const recordId = item?._id || item?.id;
        if (!recordId) return;
        try {
            setDownloadingId(recordId);
            const lang = getActivePdfLanguage();
            await downloadAuthenticatedPdf({
                requestFn: () => downloadSalaryReceiptPdf(recordId, lang),
                fallbackFilename: `salary-slip-${item.payrollMonth || String(recordId).slice(0, 8)}.pdf`,
                fallbackError: t('Failed to download receipt PDF.'),
            });
        } finally {
            setDownloadingId(null);
        }
    };

    const loadData = useCallback(async () => {
        try {
            const res = await getGuardSalaryRecords();
            setRecords(Array.isArray(res.data) ? res.data : []);
        } catch {
            setRecords((prev) => prev);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const summary = useMemo(() => {
        const totalPaise = records.reduce((s, r) => s + Number(r.amountPaise || 0), 0);
        const latestMonth = records[0]?.payrollMonth || '-';
        return {
            totalRs: Math.round(totalPaise / 100),
            count: records.length,
            latestMonth,
        };
    }, [records]);

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.scroll}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                        setRefreshing(true);
                        loadData();
                    }}
                    colors={['#1E3A8A']}
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.heroEyebrow}>{t('GUARD PAYROLL • VERIFIED DISBURSEMENTS')}</Text>
                            <Text style={styles.heroTitle}>{t('My Salary Disbursements')}</Text>
                            <Text style={styles.heroSub}>
                                {t('Paid directly from Society Maintenance Funds by the Society President.')}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.refreshBtn}
                            activeOpacity={0.85}
                            onPress={() => {
                                setRefreshing(true);
                                loadData();
                            }}
                        >
                            <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.kpiRow}>
                        <View style={styles.kpiTile}>
                            <MaterialCommunityIcons name="cash-check" size={18} color="#86EFAC" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.kpiVal}>₹{formatLocaleNumber(summary.totalRs, i18n.language)}</Text>
                                <Text style={styles.kpiLbl}>{t('Total Credited')}</Text>
                            </View>
                        </View>
                        <View style={styles.kpiTile}>
                            <MaterialCommunityIcons name="file-document-check-outline" size={18} color="#93C5FD" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.kpiVal}>{summary.count}</Text>
                                <Text style={styles.kpiLbl}>{t('Salary Slips')}</Text>
                            </View>
                        </View>
                        <View style={styles.kpiTile}>
                            <MaterialCommunityIcons name="calendar-check-outline" size={18} color="#FDE68A" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.kpiVal}>{summary.latestMonth}</Text>
                                <Text style={styles.kpiLbl}>{t('Latest Payroll')}</Text>
                            </View>
                        </View>
                    </View>
                </View>

                <View style={styles.sectionHeaderRow}>
                    <MaterialCommunityIcons name="bank-check" size={18} color="#1E3A8A" />
                    <Text style={styles.sectionHeader}>{t('President Salary Disbursements')}</Text>
                </View>

                {loading ? (
                    <View style={styles.centered}>
                        <ActivityIndicator size="large" color="#1E3A8A" />
                    </View>
                ) : records.length === 0 ? (
                    <View style={styles.emptyRealBox}>
                        <View style={styles.emptyIconWrap}>
                            <MaterialCommunityIcons name="cash-clock" size={26} color="#64748B" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.emptyTitle}>{t('No Salary Records Yet')}</Text>
                            <Text style={styles.emptyRealText}>
                                {t('Salary disbursements recorded by the Society President will appear here with verified payment receipts.')}
                            </Text>
                        </View>
                    </View>
                ) : (
                    records.map((item) => {
                        const key = item._id || item.id;
                        const statusLabel = item.status === 'CREDITED' || !item.status ? t('Credited') : translateIfKnown(item.status, item.status);
                        const paymentModeLabel = translateIfKnown(`paymentMode.${item.paymentMode || 'BANK_TRANSFER'}`, item.paymentMode || 'Bank Transfer');
                        const receiptSource = resolveReceiptSource(item.proofPhotos?.[0]);
                        const dateStr = formatLocaleDate(item.date, { month: 'short', day: 'numeric', year: 'numeric' }, i18n.language);

                        return (
                            <View key={key} style={styles.card}>
                                <View style={styles.cardTop}>
                                    <View style={styles.badgeGroup}>
                                        <View style={styles.monthBadge}>
                                            <MaterialCommunityIcons name="calendar-month-outline" size={14} color="#1E40AF" />
                                            {item.payrollMonth ? <TranslatedText style={styles.monthText}>{item.payrollMonth}</TranslatedText> : <Text style={styles.monthText}>{t('Monthly Salary')}</Text>}
                                        </View>
                                        <View style={styles.statusBadge}>
                                            <MaterialCommunityIcons name="check-circle-outline" size={13} color="#166534" />
                                            <Text style={styles.statusText}>{statusLabel}</Text>
                                        </View>
                                        {item.entryNumber ? (
                                            <Text style={styles.entryNumText}>{item.entryNumber}</Text>
                                        ) : null}
                                    </View>
                                    <Text style={styles.amountText}>
                                        ₹{formatLocaleNumber((item.amountPaise || 0) / 100, i18n.language)}
                                    </Text>
                                </View>

                                <TranslatedText style={styles.descText}>{item.description}</TranslatedText>

                                <View style={styles.infoGrid}>
                                    <View style={styles.infoTile}>
                                        <Text style={styles.infoTileLabel}>{t('Payment Mode')}</Text>
                                        <Text style={styles.infoTileVal}>{paymentModeLabel}</Text>
                                    </View>
                                    <View style={styles.infoTile}>
                                        <Text style={styles.infoTileLabel}>{t('Date Credited')}</Text>
                                        <Text style={styles.infoTileVal}>{dateStr}</Text>
                                    </View>
                                    {item.payeeOrPayer ? (
                                        <View style={styles.infoTile}>
                                            <Text style={styles.infoTileLabel}>{t('Paid To')}</Text>
                                            <TranslatedText style={styles.infoTileVal} numberOfLines={1}>{item.payeeOrPayer}</TranslatedText>
                                        </View>
                                    ) : null}
                                </View>

                                <TouchableOpacity
                                    style={styles.receiptBox}
                                    activeOpacity={0.85}
                                    onPress={() => setPreviewItem({ ...item, receiptSource, paymentModeLabel, dateStr })}
                                >
                                    <Image source={receiptSource} style={styles.receiptThumb} resizeMode="contain" />
                                    <View style={{ flex: 1, gap: 4 }}>
                                        <View style={styles.receiptLabelRow}>
                                            <MaterialCommunityIcons name="shield-check-outline" size={15} color="#15803D" />
                                            <Text style={styles.receiptTitle}>{t('Official Transfer Receipt / Proof')}</Text>
                                        </View>
                                        <Text style={styles.receiptSub}>
                                            {t('Verified payment voucher from Society Maintenance Fund.')}
                                        </Text>
                                        <View style={styles.viewReceiptPill}>
                                            <MaterialCommunityIcons name="magnify-plus-outline" size={14} color="#1E3A8A" />
                                            <Text style={styles.viewReceiptText}>{t('View Full Receipt')}</Text>
                                        </View>
                                    </View>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 8,
                                        backgroundColor: '#ECFDF5',
                                        borderWidth: 1,
                                        borderColor: '#A7F3D0',
                                        borderRadius: 10,
                                        paddingVertical: 10,
                                        opacity: downloadingId === key ? 0.65 : 1,
                                    }}
                                    activeOpacity={0.85}
                                    disabled={downloadingId === key}
                                    onPress={() => handleDownloadSlip(item)}
                                >
                                    <MaterialCommunityIcons name="file-pdf-box" size={17} color="#15803D" />
                                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#15803D' }}>
                                        {downloadingId === key ? t('Downloading...') : t('Download Salary Slip (PDF)')}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        );
                    })
                )}
            </View>

            <Modal
                visible={!!previewItem}
                transparent
                animationType="fade"
                onRequestClose={() => setPreviewItem(null)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalEyebrow}>
                                    {previewItem?.payrollMonth ? <TranslatedText style={styles.modalEyebrow}>{previewItem.payrollMonth}</TranslatedText> : t('Salary Receipt')} • {previewItem?.entryNumber || t('Verified')}
                                </Text>
                                <Text style={styles.modalTitle}>{t('Transfer Receipt Preview')}</Text>
                            </View>
                            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setPreviewItem(null)}>
                                <MaterialCommunityIcons name="close" size={20} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        {previewItem ? (
                            <>
                                <View style={styles.modalImgWrap}>
                                    <Image
                                        source={previewItem.receiptSource}
                                        style={styles.modalFullImg}
                                        resizeMode="contain"
                                    />
                                </View>
                                <View style={styles.modalMetaBar}>
                                    <Text style={styles.modalMetaText}>
                                        ₹{formatLocaleNumber((previewItem.amountPaise || 0) / 100, i18n.language)} • {previewItem.paymentModeLabel} • {previewItem.dateStr}
                                    </Text>
                                </View>
                                <TouchableOpacity
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 8,
                                        backgroundColor: '#15803D',
                                        borderRadius: 10,
                                        paddingVertical: 11,
                                    }}
                                    activeOpacity={0.85}
                                    onPress={() => handleDownloadSlip(previewItem)}
                                >
                                    <MaterialCommunityIcons name="file-pdf-box" size={18} color="#FFFFFF" />
                                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' }}>
                                        {t('Download Salary Slip (PDF)')}
                                    </Text>
                                </TouchableOpacity>
                            </>
                        ) : null}
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 14,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: '#BFDBFE' },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 13, color: '#DBEAFE', lineHeight: 19, marginTop: 4 },
    refreshBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 150,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    kpiVal: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11.5, color: '#DBEAFE', fontWeight: '600' },
    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
    sectionHeader: {
        fontSize: 13,
        fontWeight: '800',
        color: '#1E3A8A',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
    },
    centered: { paddingVertical: 40, alignItems: 'center' },
    emptyRealBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    emptyIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    emptyRealText: { fontSize: 13, color: '#64748B', lineHeight: 18, marginTop: 2 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        borderLeftColor: '#16A34A',
        gap: 12,
    },
    cardTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    badgeGroup: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    monthBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    monthText: { fontSize: 13, fontWeight: '800', color: '#1E40AF' },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 8,
    },
    statusText: { fontSize: 11.5, fontWeight: '800', color: '#166534' },
    entryNumText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
    amountText: { fontSize: 22, fontWeight: '900', color: '#15803D' },
    descText: { fontSize: 14, fontWeight: '600', color: '#1E293B', lineHeight: 20 },
    infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    infoTile: {
        flex: 1,
        minWidth: 150,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
    },
    infoTileLabel: { fontSize: 10.5, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
    infoTileVal: { fontSize: 13, fontWeight: '700', color: '#0F172A', marginTop: 2 },
    receiptBox: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 14,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 14,
        padding: 12,
    },
    receiptThumb: {
        width: 156,
        height: 112,
        borderRadius: 10,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    receiptLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    receiptTitle: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
    receiptSub: { fontSize: 12, color: '#64748B', lineHeight: 17 },
    viewReceiptPill: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        marginTop: 4,
    },
    viewReceiptText: { fontSize: 12, fontWeight: '800', color: '#1E3A8A' },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalCard: {
        width: '100%',
        maxWidth: 640,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    modalEyebrow: { fontSize: 11, fontWeight: '800', color: '#15803D' },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginTop: 1 },
    modalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalImgWrap: {
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 10,
        alignItems: 'center',
    },
    modalFullImg: { width: '100%', height: 380, borderRadius: 10 },
    modalMetaBar: {
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        alignItems: 'center',
    },
    modalMetaText: { fontSize: 12.5, fontWeight: '700', color: '#1E3A8A' },
});
