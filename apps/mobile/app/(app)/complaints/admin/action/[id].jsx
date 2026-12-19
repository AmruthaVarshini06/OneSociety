import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, Alert, TouchableOpacity } from 'react-native';
import { Text, Card, TextInput, Button, Chip, SegmentedButtons, ActivityIndicator, Divider, RadioButton, Switch, } from 'react-native-paper';
import { useLocalSearchParams, useRouter } from 'expo-router';
<<<<<<< Updated upstream
import { getClusterDetails, getSuggestedVendors, markContacted, startWorkInProgress, markSolved, recordCost, recordPayment, markOutOfScope, overridePriority, checkVendorClash, } from '../../../../../src/services/complaints';
=======
import {
    getClusterDetails,
    getSuggestedVendors,
    markContacted,
    startWorkInProgress,
    markSolved,
    recordCost,
    recordPayment,
    markOutOfScope,
    overridePriority,
    checkVendorClash,
    correctAiCategory,
} from '../../../../../src/services/complaints';
>>>>>>> Stashed changes
import { useTranslation } from 'react-i18next';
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
<<<<<<< Updated upstream
            const vRes = await getSuggestedVendors(data.category);
            setSuggestedVendors(vRes.data.vendors || []);
            if (vRes.data.vendors?.length > 0) {
                const first = vRes.data.vendors[0];
                setVendorType(first.source);
                setSelectedVendorId(first.id);
                setVendorName(first.name);
                setVendorPhone(first.phone);
                setVendorTrade(first.trade);
=======
            const suggestedCategory = data.effectiveCategory || data.category;
            const vRes = await getSuggestedVendors(suggestedCategory);
            const vendorsList = vRes.data.vendors || [];
            setSuggestedVendors(vendorsList);
            if (!hasAssigned) {
                if (vendorsList.length > 0) {
                    const first = vendorsList[0];
                    setVendorType(first.source);
                    setSelectedVendorId(first.id);
                    setVendorName(first.name);
                    setVendorPhone(first.phone);
                    setVendorTrade(first.trade);
                }
                else {
                    setSelectedVendorId('');
                    setVendorName('');
                    setVendorPhone('');
                    setVendorTrade(suggestedCategory || '');
                }
>>>>>>> Stashed changes
            }
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to load issue'));
        }
        finally {
            setLoading(false);
        }
    }, [id]);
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
          <Text style={styles.summaryTitle}>{issue.title}</Text>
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
                  <Text style={styles.vendorCardTrade}>{v.trade} • {v.source === 'SERVICE_HUB' ? t('ServiceHub') : t('Local')}</Text>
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

<<<<<<< Updated upstream
            <TextInput label={t('Expected Completion Date (YYYY-MM-DD)')} value={expectedCompletion} onChangeText={setExpectedCompletion} mode="outlined" style={styles.input}/>

            <TextInput label={t('Instructions / Notes for Vendor')} value={contactNotes} onChangeText={setContactNotes} mode="outlined" multiline numberOfLines={2} style={styles.input}/>
=======
                {activeTab === 'contact' && (
                    <View style={styles.card}>
                        {issue.step1AutoCompleted && issue.assignedProvider ? (
                            <View style={{ backgroundColor: '#DCFCE7', borderRadius: 12, padding: 12, gap: 4, borderWidth: 1, borderColor: '#86EFAC' }}>
                                <Text style={{ fontSize: 14, fontWeight: '800', color: '#15803D' }}>
                                    ✅ Step 1 – Contact Automatically Completed
                                </Text>
                                <Text style={{ fontSize: 12, color: '#166534' }}>
                                    Assigned Worker: {issue.assignedProvider.name} ({issue.assignedProvider.category})
                                    {issue.assignedProvider.phone ? ` • ${issue.assignedProvider.phone}` : ''}
                                </Text>
                                <Text style={{ fontSize: 12, color: '#166534' }}>
                                    Accepted At: {issue.assignedProvider.acceptedAt ? new Date(issue.assignedProvider.acceptedAt).toLocaleString('en-IN') : '-'} • SLA: {issue.slaStatus}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#15803D' }}>
                                    No manual contact step required. Proceed directly to Step 2 (WIP).
                                </Text>
                            </View>
                        ) : issue.slaStatus === 'ESCALATED' && !issue.assignedProvider ? (
                            <View style={{ backgroundColor: '#FEE2E2', borderRadius: 12, padding: 12, gap: 4, borderWidth: 1, borderColor: '#FCA5A5' }}>
                                <Text style={{ fontSize: 14, fontWeight: '800', color: '#B91C1C' }}>
                                    ⚠️ SLA Overdue Escalation — Manual Assignment Active
                                </Text>
                                <Text style={{ fontSize: 12, color: '#991B1B' }}>
                                    No {issue.effectiveCategory || issue.category} worker accepted within the SLA window. Please select a vendor below to complete Step 1 manually.
                                </Text>
                            </View>
                        ) : null}

                        <View style={{ backgroundColor: '#EEF2FF', borderRadius: 12, padding: 10, gap: 6, borderWidth: 1, borderColor: '#C7D2FE' }}>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#3730A3' }}>
                                🤖 AI Category: {issue.effectiveCategory || issue.category}
                                {issue.aiConfidence !== null && issue.aiConfidence !== undefined ? ` (${Math.round(issue.aiConfidence * 100)}% confidence)` : ''}
                                {issue.slaDeadlineAt ? ` • SLA: ${new Date(issue.slaDeadlineAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
                            </Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                                {['Plumbing', 'Electrical', 'Security', 'Housekeeping', 'Other'].map((cat) => {
                                    const active = (issue.effectiveCategory || issue.category) === cat;
                                    return (
                                        <TouchableOpacity
                                            key={cat}
                                            style={{
                                                paddingHorizontal: 10,
                                                paddingVertical: 5,
                                                borderRadius: 8,
                                                backgroundColor: active ? '#4338CA' : '#FFFFFF',
                                                borderWidth: 1,
                                                borderColor: active ? '#4338CA' : '#C7D2FE',
                                            }}
                                            onPress={async () => {
                                                try {
                                                    await correctAiCategory(id, cat, true);
                                                    Alert.alert('Category Updated', `AI category corrected to ${cat}.`);
                                                    fetchDetails();
                                                } catch (err) {
                                                    Alert.alert('Error', err.response?.data?.error || 'Failed to update category.');
                                                }
                                            }}
                                        >
                                            <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFFFFF' : '#3730A3' }}>
                                                {cat}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>

                        <View style={styles.cardHeader}>
                            <View style={styles.cardIconWrap}>
                                <MaterialCommunityIcons name="phone-outgoing-outline" size={20} color="#B45309" />
                            </View>
                            <View style={styles.cardHeaderText}>
                                <Text style={styles.cardTitle}>{t('Step 1: Contact & Assign Vendor')}</Text>
                                <Text style={styles.cardSub}>
                                    {t('Selecting a vendor and marking CONTACTED moves this issue out of "Needs Action".')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.vendorSectionHeader}>
                            <Text style={styles.fieldLabel}>
                                {t('Suggested Vendors ({{category}})', { category: t(issue.effectiveCategory || issue.category || 'General') })}
                            </Text>
                            <TouchableOpacity
                                style={styles.manageVendorsLink}
                                onPress={() => router.push('/(app)/complaints/admin/vendors')}
                            >
                                <MaterialCommunityIcons name="plus-circle-outline" size={14} color="#B45309" />
                                <Text style={styles.manageVendorsLinkText}>{t('Manage Local Vendors')}</Text>
                            </TouchableOpacity>
                        </View>
>>>>>>> Stashed changes

            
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

<<<<<<< Updated upstream
              <Button mode="contained" onPress={handleMarkOutOfScope} loading={saving} disabled={saving} style={[styles.actionBtn, { backgroundColor: '#DC2626' }]}>
                {t('Mark Out of Scope')}
              </Button>
            </Card.Content>
          </Card>
        </View>)}
    </ScrollView>);
=======
                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>{t('Payment Reference / Transaction ID')}</Text>
                            <TextInput
                                style={styles.textInput}
                                value={paymentRef}
                                onChangeText={setPaymentRef}
                                placeholder="UPI-REF-..."
                                placeholderTextColor="#94A3B8"
                            />
                        </View>

                        <TouchableOpacity
                            style={[styles.primaryBtn, { backgroundColor: '#059669' }, saving && styles.btnDisabled]}
                            activeOpacity={0.85}
                            onPress={handleRecordCostAndPayment}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator size={18} color="#FFFFFF" />
                            ) : (
                                <MaterialCommunityIcons name="check-all" size={18} color="#FFFFFF" />
                            )}
                            <Text style={styles.primaryBtnText}>{t('Record Cost & Mark Paid')}</Text>
                        </TouchableOpacity>

                        <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 8 }}>
                            <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>⭐ Resident Rating & Feedback</Text>
                            {issue.ratings && issue.ratings.length > 0 ? (
                                issue.ratings.map((rt) => (
                                    <View key={rt.id} style={{ backgroundColor: '#FFFBEB', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#FDE68A' }}>
                                        <Text style={{ fontWeight: '800', color: '#B45309', fontSize: 14 }}>
                                            {'★'.repeat(rt.rating)}{'☆'.repeat(5 - rt.rating)} ({rt.rating}/5)
                                        </Text>
                                        <Text style={{ fontSize: 12, color: '#334155', marginTop: 2 }}>
                                            By {rt.residentName}{issue.assignedProvider ? ` • Provider: ${issue.assignedProvider.name}` : ''}
                                        </Text>
                                        {rt.review ? <Text style={{ fontSize: 12, color: '#475569', fontStyle: 'italic', marginTop: 3 }}>"{rt.review}"</Text> : null}
                                    </View>
                                ))
                            ) : (
                                <Text style={{ fontSize: 12, color: '#64748B' }}>
                                    No resident rating submitted yet (available after complaint is marked resolved).
                                </Text>
                            )}
                        </View>

                        <View style={{ marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 6 }}>
                            <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>⏱️ Working & Resolution Time</Text>
                            <View style={{ backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, gap: 4, borderWidth: 1, borderColor: '#E2E8F0' }}>
                                <Text style={{ fontSize: 12, color: '#334155' }}>Complaint Created: {issue.firstReportedAt ? new Date(issue.firstReportedAt).toLocaleString('en-IN') : '-'}</Text>
                                <Text style={{ fontSize: 12, color: '#334155' }}>Worker Accepted: {issue.assignedProvider?.acceptedAt ? new Date(issue.assignedProvider.acceptedAt).toLocaleString('en-IN') : 'Pending / Manual'}</Text>
                                <Text style={{ fontSize: 12, color: '#334155' }}>Work Started: {issue.workStartedAt ? new Date(issue.workStartedAt).toLocaleString('en-IN') : 'Not started'}</Text>
                                <Text style={{ fontSize: 12, color: '#334155' }}>Work Completed: {issue.workCompletedAt ? new Date(issue.workCompletedAt).toLocaleString('en-IN') : (issue.solvedAt ? new Date(issue.solvedAt).toLocaleString('en-IN') : 'Pending')}</Text>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#0369A1', marginTop: 4 }}>
                                    Active Working Time: {issue.activeWorkMinutes !== null && issue.activeWorkMinutes !== undefined ? `${(issue.activeWorkMinutes / 60).toFixed(2)} hrs (${issue.activeWorkMinutes} min)` : 'Not recorded yet'}
                                </Text>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#15803D' }}>
                                    Total Elapsed Resolution Time: {issue.totalResolutionMinutes !== null && issue.totalResolutionMinutes !== undefined ? `${(issue.totalResolutionMinutes / 60).toFixed(2)} hrs (${issue.totalResolutionMinutes} min)` : 'Not resolved yet'}
                                </Text>
                            </View>
                        </View>
                    </View>
                )}

                {activeTab === 'admin' && (
                    <View style={styles.adminStack}>
                        <View style={styles.card}>
                            <View style={styles.cardHeader}>
                                <View style={styles.cardIconWrap}>
                                    <MaterialCommunityIcons name="flash-outline" size={20} color="#B45309" />
                                </View>
                                <View style={styles.cardHeaderText}>
                                    <Text style={styles.cardTitle}>{t('Override AI Priority')}</Text>
                                    <Text style={styles.cardSub}>
                                        {t('Adjust urgency level and score; changes are logged in the audit trail.')}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.prioRow}>
                                {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((p) => {
                                    const selected = overrideLevel === p;
                                    const meta = PRIORITY_STYLES[p];
                                    return (
                                        <TouchableOpacity
                                            key={p}
                                            style={[
                                                styles.prioPill,
                                                selected && { backgroundColor: meta.bg, borderColor: meta.color },
                                            ]}
                                            activeOpacity={0.85}
                                            onPress={() => setOverrideLevel(p)}
                                        >
                                            <Text style={[styles.prioPillText, selected && { color: meta.color }]}>
                                                {t(p)}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <View style={styles.formGrid}>
                                <View style={styles.inputHalf}>
                                    <Text style={styles.inputLabel}>{t('Custom Priority Score (0 - 100)')}</Text>
                                    <TextInput
                                        style={styles.textInput}
                                        value={overrideScore}
                                        onChangeText={setOverrideScore}
                                        keyboardType="numeric"
                                    />
                                </View>
                                <View style={styles.inputHalf}>
                                    <Text style={styles.inputLabel}>{t('Reason for Override *')}</Text>
                                    <TextInput
                                        style={styles.textInput}
                                        value={overrideReason}
                                        onChangeText={setOverrideReason}
                                        placeholder={t('e.g. Safety hazard near kids play area')}
                                        placeholderTextColor="#94A3B8"
                                    />
                                </View>
                            </View>

                            <TouchableOpacity
                                style={[styles.primaryBtn, saving && styles.btnDisabled]}
                                activeOpacity={0.85}
                                onPress={handleOverridePriority}
                                disabled={saving}
                            >
                                <MaterialCommunityIcons name="shield-edit-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Save Priority Override')}</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={[styles.card, styles.dangerCard]}>
                            <View style={styles.cardHeader}>
                                <View style={[styles.cardIconWrap, { backgroundColor: '#FEE2E2' }]}>
                                    <MaterialCommunityIcons name="cancel" size={20} color="#DC2626" />
                                </View>
                                <View style={styles.cardHeaderText}>
                                    <Text style={styles.cardTitle}>{t('Mark Out of Society Scope')}</Text>
                                    <Text style={styles.cardSub}>
                                        {t('Closes flat-internal requests and directs residents to ServiceHub providers.')}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>{t('Reason for marking out of scope *')}</Text>
                                <TextInput
                                    style={[styles.textInput, styles.textArea]}
                                    value={outOfScopeReason}
                                    onChangeText={setOutOfScopeReason}
                                    multiline
                                    numberOfLines={2}
                                    placeholder={t('e.g. Internal bathroom tap leak inside flat')}
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>

                            <TouchableOpacity
                                style={[styles.primaryBtn, { backgroundColor: '#DC2626' }, saving && styles.btnDisabled]}
                                activeOpacity={0.85}
                                onPress={handleMarkOutOfScope}
                                disabled={saving}
                            >
                                <MaterialCommunityIcons name="close-octagon-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.primaryBtnText}>{t('Mark Out of Scope')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            </View>
        </ScrollView>
    );
>>>>>>> Stashed changes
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
