import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, Alert, TouchableOpacity } from 'react-native';
import { Text, Card, TextInput, Button, Chip, SegmentedButtons, ActivityIndicator, Divider, RadioButton, Switch, } from 'react-native-paper';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getClusterDetails, getSuggestedVendors, markContacted, startWorkInProgress, markSolved, recordCost, recordPayment, markOutOfScope, overridePriority, checkVendorClash, } from '../../../../../src/services/complaints';
import { useTranslation } from 'react-i18next';
import { translateIfKnown } from '../../../../../src/i18n';
import TranslatedText from '../../../../../src/components/TranslatedText';
export default function PresidentIssueActionScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { id } = useLocalSearchParams();
    const [loading, setLoading] = useState(true);
    const [issue, setIssue] = useState(null);
    const [activeTab, setActiveTab] = useState('contact');
    const [suggestedVendors, setSuggestedVendors] = useState([]);
    const [vendorType, setVendorType] = useState('SERVICE_HUB');
    const [selectedVendorId, setSelectedVendorId] = useState('');
    const [vendorName, setVendorName] = useState('');
    const [vendorPhone, setVendorPhone] = useState('');
    const [vendorTrade, setVendorTrade] = useState('');
    const [visitDate, setVisitDate] = useState('2026-11-25');
    const [expectedCompletion, setExpectedCompletion] = useState('2026-11-26');
    const [contactNotes, setContactNotes] = useState('');
    const [allowAdditionalVendor, setAllowAdditionalVendor] = useState(false);
    const [clashWarning, setClashWarning] = useState(null);
    const [wipNote, setWipNote] = useState('Technician arrived on site with spare parts. Disassembled panel.');
    const [wipPhotos, setWipPhotos] = useState([
        'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=500',
    ]);
    const [solvedPhotos, setSolvedPhotos] = useState([
        'https://images.unsplash.com/photo-1541888946425-d0fbb186c5f8?w=500',
    ]);
    const [solvedNote, setSolvedNote] = useState('Wiring and breaker replaced. Tested under load, all working.');
    const [serviceChargeRs, setServiceChargeRs] = useState('1200');
    const [partsChargeRs, setPartsChargeRs] = useState('650');
    const [otherChargeRs, setOtherChargeRs] = useState('0');
    const [paymentMode, setPaymentMode] = useState('UPI');
    const [paymentRef, setPaymentRef] = useState('UPI-REF-984321');
    const [costWarning, setCostWarning] = useState(null);
    const [overrideLevel, setOverrideLevel] = useState('HIGH');
    const [overrideScore, setOverrideScore] = useState('75');
    const [overrideReason, setOverrideReason] = useState('');
    const [outOfScopeReason, setOutOfScopeReason] = useState('');
    const [saving, setSaving] = useState(false);
    const fetchDetails = useCallback(async () => {
        try {
            const res = await getClusterDetails(id);
            const data = res.data;
            setIssue(data);
            if (data.assignedVendors?.length > 0) {
                const v = data.assignedVendors[0];
                setVendorName(v.vendorName || '');
                setVendorPhone(v.vendorPhone || '');
                setVendorTrade(v.trade || '');
            }
            const vRes = await getSuggestedVendors(data.category);
            setSuggestedVendors(vRes.data.vendors || []);
            if (vRes.data.vendors?.length > 0) {
                const first = vRes.data.vendors[0];
                setVendorType(first.source);
                setSelectedVendorId(first.id);
                setVendorName(first.name);
                setVendorPhone(first.phone);
                setVendorTrade(first.trade);
            }
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to load issue'));
        }
        finally {
            setLoading(false);
        }
    }, [id, t]);
    useEffect(() => {
        fetchDetails();
    }, [fetchDetails]);
    const runClashCheck = async (phone, date) => {
        if (!phone || !date)
            return;
        try {
            const res = await checkVendorClash(phone, date, id);
            if (res.data.hasClash) {
                setClashWarning(t('Schedule clash warning: Vendor has other jobs on this date ({{issues}})', {
                    issues: res.data.clashingIssues.map((i) => i.title).join(', '),
                }));
            }
            else {
                setClashWarning(null);
            }
        }
        catch (err) {
            console.warn('Clash check failed:', err);
        }
    };
    const handleSelectVendor = (v) => {
        setVendorType(v.source);
        setSelectedVendorId(v.id);
        setVendorName(v.name);
        setVendorPhone(v.phone);
        setVendorTrade(v.trade);
        runClashCheck(v.phone, visitDate);
    };
    const handleMarkContacted = async () => {
        if (!vendorName.trim() || !vendorPhone.trim() || !vendorTrade.trim()) {
            Alert.alert(t('Required Fields'), t('Vendor name, phone, and trade are required.'));
            return;
        }
        setSaving(true);
        try {
            await markContacted(id, {
                vendorType,
                vendorId: selectedVendorId || undefined,
                vendorName: vendorName.trim(),
                vendorPhone: vendorPhone.trim(),
                trade: vendorTrade.trim(),
                visitDate: visitDate ? new Date(visitDate) : undefined,
                expectedCompletion: expectedCompletion ? new Date(expectedCompletion) : undefined,
                notes: contactNotes.trim(),
                allowAdditionalVendor,
                clientVersion: issue.version,
            });
            Alert.alert(t('Vendor Contacted'), t('Status updated to CONTACTED. This issue has now left your "Needs Action" list.'), [{ text: t('OK'), onPress: () => fetchDetails() }]);
        }
        catch (err) {
            if (err.response?.status === 409) {
                Alert.alert(t('Conflict'), t('This issue was updated from another device. Please refresh.'), [
                    { text: t('Refresh'), onPress: () => fetchDetails() },
                ]);
            }
            else {
                Alert.alert(t('Error'), err.response?.data?.error || err.message);
            }
        }
        finally {
            setSaving(false);
        }
    };
    const handleStartWip = async () => {
        setSaving(true);
        try {
            await startWorkInProgress(id, {
                note: wipNote.trim(),
                photos: wipPhotos,
                clientVersion: issue.version,
            });
            Alert.alert(t('Work In Progress'), t('Status updated to IN_PROGRESS. Residents have been notified.'));
            fetchDetails();
        }
        catch (err) {
            if (err.response?.status === 409) {
                Alert.alert(t('Conflict'), t('This issue was updated from another device. Please refresh.'));
            }
            else {
                Alert.alert(t('Error'), err.response?.data?.error || err.message);
            }
        }
        finally {
            setSaving(false);
        }
    };
    const handleMarkSolved = async () => {
        if (solvedPhotos.length === 0) {
            Alert.alert(t('Photo Required'), t('At least one after photo is required to mark an issue as solved.'));
            return;
        }
        setSaving(true);
        try {
            await markSolved(id, {
                afterPhotos: solvedPhotos,
                completionNote: solvedNote.trim(),
                clientVersion: issue.version,
            });
            Alert.alert(t('Issue Solved'), t('Status updated to SOLVED. 7-day resident review window has opened.'));
            fetchDetails();
        }
        catch (err) {
            if (err.response?.status === 409) {
                Alert.alert(t('Conflict'), t('This issue was updated from another device. Please refresh.'));
            }
            else {
                Alert.alert(t('Error'), err.response?.data?.error || err.message);
            }
        }
        finally {
            setSaving(false);
        }
    };
    const handleRecordCostAndPayment = async () => {
        const servicePaise = (parseFloat(serviceChargeRs) || 0) * 100;
        const partsPaise = (parseFloat(partsChargeRs) || 0) * 100;
        const otherPaise = (parseFloat(otherChargeRs) || 0) * 100;
        const totalPaise = servicePaise + partsPaise + otherPaise;
        if (totalPaise <= 0) {
            Alert.alert(t('Amount Required'), t('Please enter a valid cost breakdown.'));
            return;
        }
        setSaving(true);
        try {
            const costRes = await recordCost(id, {
                breakdown: [
                    { itemType: 'VENDOR_SERVICE', description: 'Vendor service / labor charges', amountPaise: servicePaise },
                    { itemType: 'GOODS_PARTS', description: 'Parts and materials replaced', amountPaise: partsPaise },
                    ...(otherPaise > 0 ? [{ itemType: 'OTHER', description: 'Other expenses', amountPaise: otherPaise }] : []),
                ],
                clientVersion: issue.version,
            });
            if (costRes.data.isHighCostWarning) {
                setCostWarning(costRes.data.warningMessage);
            }
            await recordPayment(id, {
                paidToVendor: vendorName || 'Vendor',
                amountPaise: totalPaise,
                paymentMode,
                referenceNumber: paymentRef.trim(),
                clientVersion: costRes.data.cluster?.version || issue.version + 1,
            });
            Alert.alert(t('Cost & Payment Recorded'), t('Cost breakdown and payment record saved and visible for audit.'));
            fetchDetails();
        }
        catch (err) {
            if (err.response?.status === 409) {
                Alert.alert(t('Conflict'), t('This issue was updated from another device. Please refresh.'));
            }
            else {
                Alert.alert(t('Error'), err.response?.data?.error || err.message);
            }
        }
        finally {
            setSaving(false);
        }
    };
    const handleOverridePriority = async () => {
        if (!overrideReason.trim()) {
            Alert.alert(t('Reason Required'), t('Please provide a clear reason for overriding the AI priority.'));
            return;
        }
        setSaving(true);
        try {
            await overridePriority(id, {
                priorityLevel: overrideLevel,
                priorityScore: parseInt(overrideScore, 10) || 75,
                reason: overrideReason.trim(),
                clientVersion: issue.version,
            });
            Alert.alert(t('Priority Overridden'), t('Priority updated and logged in the audit trail.'));
            fetchDetails();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || err.message);
        }
        finally {
            setSaving(false);
        }
    };
    const handleMarkOutOfScope = async () => {
        if (!outOfScopeReason.trim()) {
            Alert.alert(t('Reason Required'), t('Please explain why this is out of society scope.'));
            return;
        }
        setSaving(true);
        try {
            await markOutOfScope(id, {
                reason: outOfScopeReason.trim(),
                pointsToServiceHub: true,
                clientVersion: issue.version,
            });
            Alert.alert(t('Marked Out of Scope'), t('Residents notified with a link to ServiceHub.'));
            router.back();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || err.message);
        }
        finally {
            setSaving(false);
        }
    };
    if (loading || !issue) {
        return (<View style={styles.centerContainer}>
        <ActivityIndicator size="large"/>
      </View>);
    }
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      
      <Card style={styles.summaryCard} mode="contained">
        <Card.Content>
          <View style={styles.summaryHeader}>
            <Text style={styles.summaryId}>#{issue.clusterNumber}</Text>
            <Chip style={styles.statusChip}>{t(issue.status)}</Chip>
            <Chip style={styles.prioChip}>{t(issue.priorityLevel)} ({issue.priorityScore})</Chip>
          </View>
          <TranslatedText style={styles.summaryTitle}>{issue.title}</TranslatedText>
          <Text style={styles.versionTag}>{t('Version: v{{version}} (Optimistic Locking Guard)', { version: issue.version })}</Text>
        </Card.Content>
      </Card>

      
      <SegmentedButtons value={activeTab} onValueChange={v => setActiveTab(v)} buttons={[
            { value: 'contact', label: t('1. Contact') },
            { value: 'wip', label: t('2. WIP') },
            { value: 'solve', label: t('3. Solved') },
            { value: 'cost', label: t('4. Cost') },
            { value: 'admin', label: t('Admin') },
        ]} style={styles.segButtons}/>

      
      {activeTab === 'contact' && (<Card style={styles.formCard} mode="elevated">
          <Card.Content>
            <Text style={styles.formTitle}>{t('📞 Step 3: Contact Vendor')}</Text>
            <Text style={styles.formSub}>
              {t('Selecting a vendor and marking CONTACTED removes this issue from your "Needs Action" list.')}
            </Text>

            
            <Text style={styles.fieldLabel}>{t('Suggested Vendors ({{category}})', { category: t(issue.category) })}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.vendorScroll}>
              {suggestedVendors.map((v, i) => (<TouchableOpacity key={i} style={[
                    styles.vendorCardOption,
                    selectedVendorId === v.id && styles.vendorCardSelected,
                ]} onPress={() => handleSelectVendor(v)}>
                  <Text style={styles.vendorCardName}>{v.name}</Text>
                  <Text style={styles.vendorCardTrade}>{translateIfKnown(`vendor.trade.${v.trade}`, v.trade)} • {v.source === 'SERVICE_HUB' ? t('ServiceHub') : t('Local')}</Text>
                  <Text style={styles.vendorCardRating}>⭐ {v.rating} ({t('{{count}} jobs', { count: v.jobsCompleted })})</Text>
                  <Text style={styles.vendorCardPhone}>📞 {v.phone}</Text>
                </TouchableOpacity>))}
            </ScrollView>

            <Divider style={styles.divider}/>

            <TextInput label={t('Vendor Name *')} value={vendorName} onChangeText={setVendorName} mode="outlined" style={styles.input}/>

            <TextInput label={t('Vendor Phone Number *')} value={vendorPhone} onChangeText={val => {
                setVendorPhone(val);
                runClashCheck(val, visitDate);
            }} mode="outlined" keyboardType="phone-pad" style={styles.input}/>

            <TextInput label={t('Trade / Specialty *')} value={vendorTrade} onChangeText={setVendorTrade} mode="outlined" style={styles.input}/>

            <TextInput label={t('Scheduled Visit Date (YYYY-MM-DD)')} value={visitDate} onChangeText={d => {
                setVisitDate(d);
                runClashCheck(vendorPhone, d);
            }} mode="outlined" style={styles.input}/>

            <TextInput label={t('Expected Completion Date (YYYY-MM-DD)')} value={expectedCompletion} onChangeText={setExpectedCompletion} mode="outlined" style={styles.input}/>

            <TextInput label={t('Instructions / Notes for Vendor')} value={contactNotes} onChangeText={setContactNotes} mode="outlined" multiline numberOfLines={2} style={styles.input}/>

            
            {clashWarning && (<Card style={styles.warningCard} mode="contained">
                <Card.Content>
                  <Text style={styles.warningText}>⚠️ {clashWarning}</Text>
                </Card.Content>
              </Card>)}

            
            {issue.assignedVendors?.length > 0 && (<View style={styles.switchRow}>
                <Text style={styles.switchLabel}>{t('Explicitly add another vendor to this job')}</Text>
                <Switch value={allowAdditionalVendor} onValueChange={setAllowAdditionalVendor}/>
              </View>)}

            <Button mode="contained" onPress={handleMarkContacted} loading={saving} disabled={saving} style={styles.actionBtn}>
              {t('Mark Contacted (Move Out of Needs Action)')}
            </Button>
          </Card.Content>
        </Card>)}

      
      {activeTab === 'wip' && (<Card style={styles.formCard} mode="elevated">
          <Card.Content>
            <Text style={styles.formTitle}>{t('🔨 Step 4: Work In Progress')}</Text>
            <Text style={styles.formSub}>{t('Add progress updates, notes, and photos from the site.')}</Text>

            <TextInput label={t('Progress Note *')} value={wipNote} onChangeText={setWipNote} multiline numberOfLines={3} mode="outlined" style={styles.input}/>

            <Text style={styles.fieldLabel}>{t('Site Photos: {{count}} attached', { count: wipPhotos.length })}</Text>

            <Button mode="contained" onPress={handleStartWip} loading={saving} disabled={saving} style={styles.actionBtn}>
              {t('Update to WORK IN PROGRESS')}
            </Button>
          </Card.Content>
        </Card>)}

      
      {activeTab === 'solve' && (<Card style={styles.formCard} mode="elevated">
          <Card.Content>
            <Text style={styles.formTitle}>{t('✅ Step 5: Mark Solved')}</Text>
            <Text style={styles.formSub}>{t('Upload after photos to prove the repair is complete.')}</Text>

            <TextInput label={t('Completion Note')} value={solvedNote} onChangeText={setSolvedNote} multiline numberOfLines={3} mode="outlined" style={styles.input}/>

            <Text style={styles.fieldLabel}>{t('After Photos (Required) *')}</Text>
            <Chip icon="camera" style={styles.chipUploaded}>
              {t('{{count}} After photo(s) ready', { count: solvedPhotos.length })}
            </Chip>

            <Button mode="contained" onPress={handleMarkSolved} loading={saving} disabled={saving} style={[styles.actionBtn, { backgroundColor: '#16A34A' }]}>
              {t('Mark Issue Solved')}
            </Button>
          </Card.Content>
        </Card>)}

      
      {activeTab === 'cost' && (<Card style={styles.formCard} mode="elevated">
          <Card.Content>
            <Text style={styles.formTitle}>{t('💰 Step 6: Cost & Payment')}</Text>
            <Text style={styles.formSub}>{t('Transparent accounting visible to all residents.')}</Text>

            <TextInput label={t('Vendor Service Charges (Rs.) *')} value={serviceChargeRs} onChangeText={setServiceChargeRs} keyboardType="numeric" mode="outlined" style={styles.input}/>

            <TextInput label={t('New Goods / Spare Parts (Rs.)')} value={partsChargeRs} onChangeText={setPartsChargeRs} keyboardType="numeric" mode="outlined" style={styles.input}/>

            <TextInput label={t('Other Charges (Rs.)')} value={otherChargeRs} onChangeText={setOtherChargeRs} keyboardType="numeric" mode="outlined" style={styles.input}/>

            {costWarning && (<Card style={styles.warningCard} mode="contained">
                <Card.Content>
                  <Text style={styles.warningText}>⚠️ {costWarning}</Text>
                </Card.Content>
              </Card>)}

            <Divider style={styles.divider}/>

            <Text style={styles.fieldLabel}>{t('Payment Mode')}</Text>
            <RadioButton.Group onValueChange={v => setPaymentMode(v)} value={paymentMode}>
              <View style={styles.radioRow}>
                <RadioButton value="UPI"/>
                <Text style={styles.radioText}>{t('UPI')}</Text>
                <RadioButton value="CASH"/>
                <Text style={styles.radioText}>{t('Cash')}</Text>
                <RadioButton value="BANK_TRANSFER"/>
                <Text style={styles.radioText}>{t('Bank Transfer')}</Text>
              </View>
            </RadioButton.Group>

            <TextInput label={t('Payment Reference / Transaction ID')} value={paymentRef} onChangeText={setPaymentRef} mode="outlined" style={styles.input}/>

            <Button mode="contained" onPress={handleRecordCostAndPayment} loading={saving} disabled={saving} style={[styles.actionBtn, { backgroundColor: '#059669' }]}>
              {t('Record Cost & Mark Paid')}
            </Button>
          </Card.Content>
        </Card>)}

      
      {activeTab === 'admin' && (<View>
          
          <Card style={styles.formCard} mode="elevated">
            <Card.Content>
              <Text style={styles.formTitle}>{t('⚡ Override AI Priority')}</Text>
              <View style={styles.prioRow}>
                {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map(p => (<Chip key={p} selected={overrideLevel === p} onPress={() => setOverrideLevel(p)} style={styles.prioChipItem}>
                    {t(p)}
                  </Chip>))}
              </View>

              <TextInput label={t('Custom Priority Score (0 - 100)')} value={overrideScore} onChangeText={setOverrideScore} keyboardType="numeric" mode="outlined" style={styles.input}/>

              <TextInput label={t('Reason for Override *')} value={overrideReason} onChangeText={setOverrideReason} mode="outlined" style={styles.input}/>

              <Button mode="contained" onPress={handleOverridePriority} loading={saving} disabled={saving} style={styles.actionBtn}>
                {t('Save Priority Override')}
              </Button>
            </Card.Content>
          </Card>

          
          <Card style={[styles.formCard, { marginTop: 12 }]} mode="elevated">
            <Card.Content>
              <Text style={styles.formTitle}>{t('🚫 Mark Out of Society Scope')}</Text>
              <Text style={styles.formSub}>
                {t('Rejects flat-internal issues and directs residents to ServiceHub providers.')}
              </Text>

              <TextInput label={t('Reason for marking out of scope *')} value={outOfScopeReason} onChangeText={setOutOfScopeReason} multiline numberOfLines={2} mode="outlined" style={styles.input}/>

              <Button mode="contained" onPress={handleMarkOutOfScope} loading={saving} disabled={saving} style={[styles.actionBtn, { backgroundColor: '#DC2626' }]}>
                {t('Mark Out of Scope')}
              </Button>
            </Card.Content>
          </Card>
        </View>)}
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    content: { padding: 14, paddingBottom: 60 },
    summaryCard: { backgroundColor: '#FFFFFF', borderRadius: 10, marginBottom: 12 },
    summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
    summaryId: { fontSize: 14, fontWeight: '700', color: '#64748B' },
    statusChip: { height: 24 },
    prioChip: { height: 24, backgroundColor: '#EEF2FF' },
    summaryTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
    versionTag: { fontSize: 11, color: '#94A3B8', marginTop: 4 },
    segButtons: { marginBottom: 12 },
    formCard: { backgroundColor: '#FFFFFF', borderRadius: 12 },
    formTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 2 },
    formSub: { fontSize: 12, color: '#64748B', marginBottom: 12 },
    fieldLabel: { fontSize: 13, fontWeight: '600', color: '#1E293B', marginBottom: 6 },
    vendorScroll: { marginBottom: 10 },
    vendorCardOption: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 8,
        padding: 10,
        marginRight: 8,
        width: 170,
    },
    vendorCardSelected: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
    vendorCardName: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
    vendorCardTrade: { fontSize: 11, color: '#64748B', marginVertical: 2 },
    vendorCardRating: { fontSize: 11, color: '#D97706', fontWeight: '600' },
    vendorCardPhone: { fontSize: 11, color: '#0284C7', marginTop: 2 },
    divider: { marginVertical: 12 },
    input: { marginBottom: 10, backgroundColor: '#FFFFFF' },
    warningCard: { backgroundColor: '#FEF3C7', borderRadius: 8, marginBottom: 10 },
    warningText: { fontSize: 12, color: '#92400E' },
    switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 8 },
    switchLabel: { fontSize: 12, color: '#475569', flex: 1, marginRight: 8 },
    actionBtn: { marginTop: 8, borderRadius: 8 },
    chipUploaded: { backgroundColor: '#DCFCE7', alignSelf: 'flex-start', marginBottom: 12 },
    radioRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    radioText: { marginRight: 16, fontSize: 13 },
    prioRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
    prioChipItem: { height: 32 },
});
