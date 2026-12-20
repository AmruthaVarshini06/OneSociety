import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, Alert, TouchableOpacity, TextInput as RNTextInput } from 'react-native';
import { Text, TextInput, Portal, Modal, ActivityIndicator, Switch } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLocalVendors, createLocalVendor, updateLocalVendor } from '../../../../src/services/complaints';
import { useTranslation } from 'react-i18next';
import { translateIfKnown } from '../../../../src/i18n';
import TranslatedText from '../../../../src/components/TranslatedText';
import {
    validateTextField,
    validatePhoneField,
    validatePositiveNumberField,
    cleanPhone,
    extractApiError,
} from '../../../../src/utils/validation';

const TRADE_FILTERS = [
    { key: 'ALL', label: 'All Trades' },
    { key: 'ELECTRICAL', label: 'Electrical' },
    { key: 'LIFT', label: 'Lift' },
    { key: 'WATER', label: 'Water / Plumbing' },
];

function getTradeIcon(trade) {
    const t = (trade || '').toLowerCase();
    if (t.includes('elec'))
        return 'lightning-bolt-outline';
    if (t.includes('lift') || t.includes('elev'))
        return 'elevator-passenger-outline';
    if (t.includes('water') || t.includes('plumb'))
        return 'water-outline';
    return 'wrench-outline';
}

export default function LocalVendorsDirectoryScreen() {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [vendors, setVendors] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [tradeFilter, setTradeFilter] = useState('ALL');
    const [dialogVisible, setDialogVisible] = useState(false);
    const [editingVendor, setEditingVendor] = useState(null);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [trade, setTrade] = useState('');
    const [visitRate, setVisitRate] = useState('');
    const [isActiveVendor, setIsActiveVendor] = useState(true);
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    const fetchVendors = useCallback(async () => {
        try {
            const res = await getLocalVendors();
            setVendors(res.data?.vendors || []);
        }
        catch (err) {
            Alert.alert(t('Error'), err?.response?.data?.error || t('Failed to load vendors'));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchVendors();
    }, [fetchVendors]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchVendors();
    };

    const openAddDialog = () => {
        setEditingVendor(null);
        setName('');
        setPhone('');
        setTrade('');
        setVisitRate('');
        setIsActiveVendor(true);
        setNotes('');
        setDialogVisible(true);
    };

    const openEditDialog = (v) => {
        setEditingVendor(v);
        setName(v.name || '');
        setPhone(v.phone || '');
        setTrade(v.trade || v.serviceType || v.service_type || '');
        const ratePaise = Number(v.visitRatePaise ?? v.visit_rate_paise ?? 0);
        setVisitRate(ratePaise > 0 ? String(Math.round(ratePaise / 100)) : '');
        setIsActiveVendor(v.isActive !== undefined ? Boolean(v.isActive) : (v.is_active !== undefined ? Boolean(v.is_active) : true));
        setNotes(v.notes || '');
        setDialogVisible(true);
    };

    const handleSave = async () => {
        const nameErr = validateTextField(name, { required: true, label: 'Vendor name', min: 2, max: 120 });
        if (nameErr) {
            Alert.alert(t('Invalid Name'), t(nameErr));
            return;
        }
        const phoneErr = validatePhoneField(phone, { required: true, label: 'Phone number' });
        if (phoneErr) {
            Alert.alert(t('Invalid Phone'), t(phoneErr));
            return;
        }
        const tradeErr = validateTextField(trade, { required: true, label: 'Trade', min: 2, max: 100 });
        if (tradeErr) {
            Alert.alert(t('Invalid Trade'), t(tradeErr));
            return;
        }
        if (visitRate.trim()) {
            const rateErr = validatePositiveNumberField(visitRate, { required: false, label: 'Visit rate', min: 0, max: 1000000 });
            if (rateErr) {
                Alert.alert(t('Invalid Visit Rate'), t(rateErr));
                return;
            }
        }
        const cleanedPhone = cleanPhone(phone);
        const visitRatePaise = visitRate.trim() ? Math.round(parseFloat(visitRate) * 100) : 0;
        setSaving(true);
        try {
            if (editingVendor) {
                await updateLocalVendor(editingVendor._id || editingVendor.id, {
                    name: name.trim(),
                    phone: cleanedPhone,
                    trade: trade.trim(),
                    visitRatePaise,
                    isActive: isActiveVendor,
                    notes: notes.trim(),
                });
                Alert.alert(t('Saved'), t('Vendor details updated.'));
            }
            else {
                await createLocalVendor({
                    name: name.trim(),
                    phone: cleanedPhone,
                    trade: trade.trim(),
                    visitRatePaise,
                    isActive: isActiveVendor,
                    notes: notes.trim(),
                });
                Alert.alert(t('Created'), t('New local vendor registered.'));
            }
            setDialogVisible(false);
            fetchVendors();
        }
        catch (err) {
            const { message } = extractApiError(err, t('Failed to save vendor'));
            Alert.alert(t('Error'), message);
        }
        finally {
            setSaving(false);
        }
    };

    const filteredVendors = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return vendors.filter((v) => {
            const tr = (v.trade || v.serviceType || v.service_type || '').toLowerCase();
            if (tradeFilter === 'ELECTRICAL' && !tr.includes('elec'))
                return false;
            if (tradeFilter === 'LIFT' && !tr.includes('lift') && !tr.includes('elev'))
                return false;
            if (tradeFilter === 'WATER' && !tr.includes('water') && !tr.includes('plumb'))
                return false;
            if (!q)
                return true;
            return (v.name || '').toLowerCase().includes(q) ||
                (v.phone || '').toLowerCase().includes(q) ||
                tr.includes(q);
        });
    }, [vendors, searchQuery, tradeFilter]);

    const totalJobs = useMemo(() => vendors.reduce((s, v) => s + Number(v.jobsCompleted || 0), 0), [vendors]);

    if (loading) {
        return (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#D97706"/>
          </View>
        );
    }

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}
        >
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroEyebrow}>{t('PRESIDENT • VENDOR DIRECTORY')}</Text>
                  <Text style={styles.heroTitle}>{t('Vendors & Rates')}</Text>
                  <Text style={styles.heroSub}>
                    {t('Saved vendors can be immediately assigned to common-area repairs when no resident provider is available.')}
                  </Text>
                </View>
                <TouchableOpacity style={styles.addBtn} onPress={openAddDialog}>
                  <MaterialCommunityIcons name="plus" size={18} color="#B45309"/>
                  <Text style={styles.addBtnText}>{t('Add Vendor')}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statTile}>
                  <Text style={styles.statVal}>{vendors.length}</Text>
                  <Text style={styles.statLbl}>{t('Saved Vendors')}</Text>
                </View>
                <View style={styles.statTile}>
                  <Text style={styles.statVal}>{totalJobs}</Text>
                  <Text style={styles.statLbl}>{t('Jobs Completed')}</Text>
                </View>
              </View>
            </View>

            <View style={styles.controlsCard}>
              <View style={styles.searchWrap}>
                <MaterialCommunityIcons name="magnify" size={20} color="#64748B"/>
                <RNTextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={t('Search vendor name, trade, or phone...')}
                  placeholderTextColor="#94A3B8"
                  style={styles.searchInput}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8"/>
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                {TRADE_FILTERS.map((f) => {
                    const active = tradeFilter === f.key;
                    return (
                      <TouchableOpacity
                        key={f.key}
                        style={[styles.filterPill, active && styles.filterPillActive]}
                        onPress={() => setTradeFilter(f.key)}
                      >
                        <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                          {t(f.label)}
                        </Text>
                      </TouchableOpacity>
                    );
                })}
              </ScrollView>
            </View>

            {filteredVendors.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <MaterialCommunityIcons name="store-outline" size={34} color="#D97706"/>
                </View>
                <Text style={styles.emptyTitle}>{t('No vendors found')}</Text>
                <Text style={styles.emptySub}>
                  {t('Add your trusted society electrician, plumber, or lift technician here.')}
                </Text>
              </View>
            ) : (
              filteredVendors.map((v) => {
                  const tradeLabel = v.trade || v.serviceType || v.service_type || 'General Maintenance';
                  const isActive = v.isActive !== undefined ? Boolean(v.isActive) : (v.is_active !== undefined ? Boolean(v.is_active) : true);
                  const ratePaise = Number(v.visitRatePaise ?? v.visit_rate_paise ?? 0);
                  return (
                    <View key={v._id || v.id} style={styles.vendorCard}>
                      <View style={styles.cardTop}>
                        <View style={styles.tradeIconBox}>
                          <MaterialCommunityIcons name={getTradeIcon(tradeLabel)} size={24} color="#D97706"/>
                        </View>

                        <View style={{ flex: 1, gap: 4 }}>
                          <View style={styles.nameRow}>
                            <TranslatedText style={styles.vendorName}>{v.name}</TranslatedText>
                            <View style={[styles.statusBadge, { backgroundColor: isActive ? '#DCFCE7' : '#F1F5F9' }]}>
                              <Text style={[styles.statusBadgeText, { color: isActive ? '#15803D' : '#64748B' }]}>
                                {isActive ? t('Active') : t('Inactive')}
                              </Text>
                            </View>
                          </View>

                          <View style={styles.metaRow}>
                            <View style={styles.tradePill}>
                              <Text style={styles.tradePillText}>{translateIfKnown(tradeLabel, t(tradeLabel))}</Text>
                            </View>
                            {v.rating ? (
                              <View style={styles.ratingPill}>
                                <MaterialCommunityIcons name="star" size={13} color="#D97706"/>
                                <Text style={styles.ratingText}>{Number(v.rating).toFixed(1)}</Text>
                              </View>
                            ) : null}
                          </View>
                        </View>

                        <TouchableOpacity style={styles.editBtn} onPress={() => openEditDialog(v)}>
                          <MaterialCommunityIcons name="pencil-outline" size={15} color="#B45309"/>
                          <Text style={styles.editBtnText}>{t('Edit')}</Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.detailsRow}>
                        <View style={styles.detailChip}>
                          <MaterialCommunityIcons name="phone-outline" size={14} color="#475569"/>
                          <Text style={styles.detailText}>{v.phone}</Text>
                        </View>
                        {ratePaise > 0 && (
                          <View style={[styles.detailChip, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                            <MaterialCommunityIcons name="cash" size={14} color="#B45309"/>
                            <Text style={[styles.detailText, { color: '#B45309' }]}>
                              ₹{Math.round(ratePaise / 100)} {t('visit fee')}
                            </Text>
                          </View>
                        )}
                        <View style={styles.detailChip}>
                          <MaterialCommunityIcons name="check-all" size={14} color="#15803D"/>
                          <Text style={[styles.detailText, { color: '#15803D' }]}>
                            {t('{{count}} jobs completed', { count: v.jobsCompleted || 0 })}
                          </Text>
                        </View>
                      </View>

                      {!!v.notes && (
                        <Text style={styles.vendorNotes}>“<TranslatedText>{v.notes}</TranslatedText>”</Text>
                      )}
                    </View>
                  );
              })
            )}
          </View>
        </ScrollView>

        <Portal>
          <Modal
            visible={dialogVisible}
            onDismiss={() => setDialogVisible(false)}
            contentContainerStyle={styles.modalCard}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingVendor ? t('Edit Vendor') : t('Add Local Vendor')}
              </Text>
              <TouchableOpacity onPress={() => setDialogVisible(false)}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B"/>
              </TouchableOpacity>
            </View>

            <View style={{ gap: 10 }}>
              <TextInput
                label={t('Vendor / Agency Name *')}
                value={name}
                onChangeText={setName}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#D97706"
                style={styles.dialogInput}
              />
              <TextInput
                label={t('Phone Number *')}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#D97706"
                style={styles.dialogInput}
              />
              <TextInput
                label={t('Trade / Specialty * (e.g. Lift, Electrical, Plumbing)')}
                value={trade}
                onChangeText={setTrade}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#D97706"
                style={styles.dialogInput}
              />
              <TextInput
                label={t('Base Visit / Inspection Fee (₹)')}
                value={visitRate}
                onChangeText={(v) => setVisitRate(v.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#D97706"
                placeholder={t('e.g. 300')}
                style={styles.dialogInput}
              />
              <TextInput
                label={t('Notes (rates, contacts, availability)')}
                value={notes}
                onChangeText={setNotes}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#D97706"
                multiline
                numberOfLines={2}
                style={styles.dialogInput}
              />
              <View style={styles.activeToggleRow}>
                <Text style={styles.activeToggleLabel}>{t('Vendor Active & Available')}</Text>
                <Switch value={isActiveVendor} color="#D97706" onValueChange={setIsActiveVendor}/>
              </View>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setDialogVisible(false)}>
                <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={saving}
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSave}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF"/>
                ) : (
                  <Text style={styles.saveBtnText}>{t('Save Vendor')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </Modal>
        </Portal>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#B45309',
        borderRadius: 18,
        padding: 18,
        gap: 14,
        shadowColor: '#78350F',
        shadowOpacity: 0.16,
        shadowRadius: 10,
        elevation: 3,
    },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#FDE68A', letterSpacing: 0.6 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 13, color: '#FEF3C7', marginTop: 4, lineHeight: 18 },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    addBtnText: { fontSize: 13, fontWeight: '700', color: '#B45309' },
    statsRow: { flexDirection: 'row', gap: 10 },
    statTile: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    statVal: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
    statLbl: { fontSize: 11, fontWeight: '600', color: '#FEF3C7', marginTop: 2 },
    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 16,
        padding: 12,
        gap: 10,
    },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 44,
    },
    searchInput: { flex: 1, fontSize: 14, color: '#0F172A' },
    filterRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    filterPill: {
        paddingHorizontal: 13,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    filterPillActive: { backgroundColor: '#D97706', borderColor: '#D97706' },
    filterPillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
    filterPillTextActive: { color: '#FFFFFF', fontWeight: '700' },
    activeToggleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    activeToggleLabel: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    emptyIconCircle: {
        width: 68,
        height: 68,
        borderRadius: 34,
        backgroundColor: '#FFFBEB',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 360 },
    vendorCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        borderLeftColor: '#D97706',
        gap: 12,
    },
    cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    tradeIconBox: {
        width: 46,
        height: 46,
        borderRadius: 12,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        justifyContent: 'center',
        alignItems: 'center',
    },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    vendorName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    statusBadgeText: { fontSize: 10, fontWeight: '800' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    tradePill: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    tradePillText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    ratingPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: '#FFFBEB',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    ratingText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
    editBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    editBtnText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    detailsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    detailChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    detailText: { fontSize: 12, fontWeight: '600', color: '#334155' },
    vendorNotes: { fontSize: 12, color: '#64748B', fontStyle: 'italic' },
    modalCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        width: '92%',
        maxWidth: 500,
        alignSelf: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    dialogInput: { backgroundColor: '#FFFFFF' },
    modalFooter: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
    cancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    saveBtn: { backgroundColor: '#D97706', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
    saveBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
