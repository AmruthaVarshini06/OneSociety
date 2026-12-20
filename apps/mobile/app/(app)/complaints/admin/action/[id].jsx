import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, StyleSheet, ScrollView, Alert, TouchableOpacity, TextInput, Image, Platform } from 'react-native';
import { Text, ActivityIndicator, Switch } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
    getClusterDetails,
    getSuggestedVendors,
    markContacted,
    startWorkInProgress,
    markSolved,
    recordCost,
    createComplaintPaymentOrder,
    recordPayment,
    markOutOfScope,
    overridePriority,
    checkVendorClash,
    correctAiCategory,
    rateComplaint,
} from '../../../../../src/services/complaints';
import { openRazorpayCheckout } from '../../../../../src/utils/razorpayCheckout';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime, translateIfKnown } from '../../../../../src/i18n';
import TranslatedText from '../../../../../src/components/TranslatedText';
const PRIORITY_STYLES = {
    CRITICAL: { color: '#B91C1C', bg: '#FEE2E2' },
    HIGH: { color: '#B45309', bg: '#FEF3C7' },
    MEDIUM: { color: '#1D4ED8', bg: '#DBEAFE' },
    LOW: { color: '#475569', bg: '#F1F5F9' },
};

const STATUS_STYLES = {
    NEW: { color: '#4338CA', bg: '#EEF2FF' },
    REOPENED: { color: '#B91C1C', bg: '#FEE2E2' },
    CONTACTED: { color: '#0369A1', bg: '#E0F2FE' },
    IN_PROGRESS: { color: '#B45309', bg: '#FEF3C7' },
    SOLVED: { color: '#15803D', bg: '#DCFCE7' },
};

const formatDateOffset = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
};
export default function PresidentIssueActionScreen() {
    const { t, i18n } = useTranslation();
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
    const [visitDate, setVisitDate] = useState(() => formatDateOffset(0));
    const [expectedCompletion, setExpectedCompletion] = useState(() => formatDateOffset(1));
    const [contactNotes, setContactNotes] = useState('');
    const [allowAdditionalVendor, setAllowAdditionalVendor] = useState(false);
    const [clashWarning, setClashWarning] = useState(null);
    const [wipNote, setWipNote] = useState('');
    const [wipPhotos, setWipPhotos] = useState([]);
    const [wipPhotoUrl, setWipPhotoUrl] = useState('');
    const [solvedPhotos, setSolvedPhotos] = useState([]);
    const [solvedPhotoUrl, setSolvedPhotoUrl] = useState('');
    const [solvedNote, setSolvedNote] = useState('');
    const [serviceChargeRs, setServiceChargeRs] = useState('');
    const [partsChargeRs, setPartsChargeRs] = useState('');
    const [otherChargeRs, setOtherChargeRs] = useState('');
    const [paymentMode, setPaymentMode] = useState('UPI');
    const [paymentRef, setPaymentRef] = useState('');
    const [costWarning, setCostWarning] = useState(null);
    const [overrideLevel, setOverrideLevel] = useState('HIGH');
    const [overrideScore, setOverrideScore] = useState('75');
    const [overrideReason, setOverrideReason] = useState('');
    const [outOfScopeReason, setOutOfScopeReason] = useState('');
    const [vendorRating, setVendorRating] = useState(5);
    const [vendorReview, setVendorReview] = useState('');
    const [submittingRating, setSubmittingRating] = useState(false);
    const [saving, setSaving] = useState(false);
    const initializedTabRef = useRef(false);

    const fetchDetails = useCallback(async () => {
        try {
            const res = await getClusterDetails(id);
            const data = res.data;
            setIssue(data);
            if (!initializedTabRef.current) {
                initializedTabRef.current = true;
                if (data.status === 'CONTACTED') setActiveTab('wip');
                else if (data.status === 'IN_PROGRESS') setActiveTab('solve');
                else if (data.status === 'SOLVED') setActiveTab('cost');
                else setActiveTab('contact');
            }
            const hasAssigned = data.assignedVendors?.length > 0;
            if (hasAssigned) {
                const v = data.assignedVendors[0];
                setVendorName(v.vendorName || '');
                setVendorPhone(v.vendorPhone || '');
                setVendorTrade(v.trade || '');
            }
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
            }
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to load issue'));
        } finally {
            setLoading(false);
        }
    }, [id]);
    useEffect(() => {
        fetchDetails();
    }, [fetchDetails]);

    const runClashCheck = async (phone, date) => {
        if (!phone || !date) return;
        try {
            const res = await checkVendorClash(phone, date, id);
            if (res.data.hasClash) {
                setClashWarning(
                    t('Schedule clash warning: Vendor has other jobs on this date ({{issues}})', {
                        issues: res.data.clashingIssues.map((i) => i.title).join(', '),
                    })
                );
            } else {
                setClashWarning(null);
            }
        } catch (err) {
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
            Alert.alert(
                t('Vendor Contacted'),
                t('Status updated to CONTACTED. This issue has now left your "Needs Action" list.'),
                [{ text: t('OK'), onPress: () => fetchDetails() }]
            );
        } catch (err) {
            if (err.response?.status === 409) {
                Alert.alert(t('Conflict'), t('This issue was updated from another device. Please refresh.'), [
                    { text: t('Refresh'), onPress: () => fetchDetails() },
                ]);
            } else {
                Alert.alert(t('Error'), err.response?.data?.error || err.message);
            }
        } finally {
            setSaving(false);
        }
    };

    const readCompressedDataUrl = (file) =>
        new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.onload = () => {
                const img = new window.Image();
                img.onerror = () => resolve(String(reader.result));
                img.onload = () => {
                    const maxDim = 1000;
                    let w = img.width;
                    let h = img.height;
                    if (w > maxDim || h > maxDim) {
                        if (w >= h) {
                            h = Math.round((h * maxDim) / w);
                            w = maxDim;
                        } else {
                            w = Math.round((w * maxDim) / h);
                            h = maxDim;
                        }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', 0.78));
                };
                img.src = String(reader.result);
            };
            reader.readAsDataURL(file);
        });

    const handlePickPhoto = async (target) => {
        const setter = target === 'wip' ? setWipPhotos : setSolvedPhotos;
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/*';
            input.onchange = async (e) => {
                const file = e.target?.files?.[0];
                if (!file) return;
                try {
                    const dataUrl = await readCompressedDataUrl(file);
                    setter((prev) => [...prev, dataUrl].slice(0, 4));
                } catch {
                    Alert.alert(t('Error'), t('Could not read the selected image.'));
                }
            };
            input.click();
            return;
        }
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
            Alert.alert(t('Permission Needed'), t('Please allow photo library access.'));
            return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.7,
            base64: true,
        });
        if (!res.canceled && res.assets?.[0]) {
            const a = res.assets[0];
            const uri = a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri;
            setter((prev) => [...prev, uri].slice(0, 4));
        }
    };

    const handleAddPhotoUrl = (target) => {
        const raw = (target === 'wip' ? wipPhotoUrl : solvedPhotoUrl).trim();
        if (!raw) return;
        if (target === 'wip') {
            setWipPhotos((prev) => [...prev, raw].slice(0, 4));
            setWipPhotoUrl('');
        } else {
            setSolvedPhotos((prev) => [...prev, raw].slice(0, 4));
            setSolvedPhotoUrl('');
        }
    };

    const handleRemovePhoto = (target, index) => {
        const setter = target === 'wip' ? setWipPhotos : setSolvedPhotos;
        setter((prev) => prev.filter((_, idx) => idx !== index));
    };

    const handleStartWip = async () => {
        if (!wipNote.trim()) {
            Alert.alert(t('Note Required'), t('Please enter a progress note before updating.'));
            return;
        }
        setSaving(true);
        try {
            await startWorkInProgress(id, {
                note: wipNote.trim(),
                photos: wipPhotos,
                clientVersion: issue.version,
            });
            Alert.alert(t('Work In Progress'), t('Status updated to IN_PROGRESS. Residents have been notified.'));
            fetchDetails();
        } catch (err) {
            if (err.response?.status === 409) {
                Alert.alert(t('Conflict'), t('This issue was updated from another device. Please refresh.'));
            } else {
                Alert.alert(t('Error'), err.response?.data?.error || err.message);
            }
        } finally {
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
        } catch (err) {
            if (err.response?.status === 409) {
                Alert.alert(t('Conflict'), t('This issue was updated from another device. Please refresh.'));
            } else {
                Alert.alert(t('Error'), err.response?.data?.error || err.message);
            }
        } finally {
            setSaving(false);
        }
    };

    const handleRecordCostAndPayment = async () => {
        const servicePaise = Math.round((parseFloat(serviceChargeRs) || 0) * 100);
        const partsPaise = Math.round((parseFloat(partsChargeRs) || 0) * 100);
        const otherPaise = Math.round((parseFloat(otherChargeRs) || 0) * 100);
        const totalPaise = servicePaise + partsPaise + otherPaise;
        if (totalPaise <= 0) {
            const msg = t('Please enter a valid cost breakdown.');
            if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(msg);
            else Alert.alert(t('Amount Required'), msg);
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

            let extraPaymentData = {};
            let resolvedRef = paymentRef.trim();
            if (paymentMode === 'RAZORPAY') {
                const orderRes = await createComplaintPaymentOrder(id, { amountPaise: totalPaise });
                const order = orderRes.data;
                let rzpPayload;
                if (Platform.OS === 'web' && !order.sandbox && order.keyId && !String(order.orderId).startsWith('mock_')) {
                    rzpPayload = await openRazorpayCheckout({
                        keyId: order.keyId,
                        orderId: order.orderId,
                        amountPaise: order.amountPaise || totalPaise,
                        currency: order.currency || 'INR',
                        name: 'OneSociety • Complaint Repair',
                        description: `${issue.title || 'Complaint Repair'} (#${issue.clusterNumber})`,
                    });
                } else {
                    rzpPayload = {
                        razorpayOrderId: order.orderId,
                        razorpayPaymentId: `pay_sandbox_${Date.now()}`,
                        razorpaySignature: `MOCK_SIG_${Date.now()}`,
                    };
                }
                extraPaymentData = rzpPayload;
                resolvedRef = resolvedRef || rzpPayload.razorpayPaymentId;
                setPaymentRef(resolvedRef);
            }

            await recordPayment(id, {
                paidToVendor: vendorName || issue.assignedProvider?.name || 'Vendor',
                amountPaise: totalPaise,
                paymentMode,
                referenceNumber: resolvedRef,
                ...extraPaymentData,
                clientVersion: costRes.data.cluster?.version || (issue.version || 1) + 1,
            });
            const okMsg = paymentMode === 'RAZORPAY'
                ? t('Razorpay payment verified and repair cost ledger updated.')
                : t('Cost breakdown and payment record saved and visible for audit.');
            if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(okMsg);
            else Alert.alert(t('Cost & Payment Recorded'), okMsg);
            fetchDetails();
        } catch (err) {
            const errMsg = err.response?.status === 409
                ? t('This issue was updated from another device. Please refresh.')
                : (err.response?.data?.error || err.message);
            if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(errMsg);
            else Alert.alert(err.response?.status === 409 ? t('Conflict') : t('Error'), errMsg);
        } finally {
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
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || err.message);
        } finally {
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
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleSubmitVendorRating = async () => {
        setSubmittingRating(true);
        try {
            await rateComplaint(id, {
                rating: vendorRating,
                review: vendorReview.trim() || undefined,
            });
            const msg = t('Vendor rating submitted successfully.');
            if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(msg);
            else Alert.alert(t('Rating Submitted'), msg);
            setVendorReview('');
            fetchDetails();
        } catch (err) {
            const msg = err.response?.data?.error || err.message || t('Failed to submit rating.');
            if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(msg);
            else Alert.alert(t('Error'), msg);
        } finally {
            setSubmittingRating(false);
        }
    };

    if (loading || !issue) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#D97706" />
            </View>
        );
    }

    const prioMeta = PRIORITY_STYLES[issue.priorityLevel] || PRIORITY_STYLES.LOW;
    const statusMeta = STATUS_STYLES[issue.status] || { color: '#475569', bg: '#F1F5F9' };
    const totalCostRupees = (parseFloat(serviceChargeRs) || 0) + (parseFloat(partsChargeRs) || 0) + (parseFloat(otherChargeRs) || 0);

    const stepTabs = [
        { key: 'contact', label: t('1. Contact'), icon: 'phone-outgoing-outline' },
        { key: 'wip', label: t('2. WIP'), icon: 'hammer-wrench' },
        { key: 'solve', label: t('3. Solved'), icon: 'check-decagram-outline' },
        { key: 'cost', label: t('4. Cost'), icon: 'cash-check' },
        { key: 'admin', label: t('Admin'), icon: 'shield-account-outline' },
    ];

    const isStepCompleted = (key) => {
        const s = issue.status;
        if (key === 'contact') return ['CONTACTED', 'IN_PROGRESS', 'SOLVED', 'CLOSED'].includes(s);
        if (key === 'wip') return ['IN_PROGRESS', 'SOLVED', 'CLOSED'].includes(s);
        if (key === 'solve') return ['SOLVED', 'CLOSED'].includes(s);
        return false;
    };

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={styles.heroTopRow}>
                        <View style={styles.heroBadgeRow}>
                            <Text style={styles.heroEyebrow}>#{issue.clusterNumber}</Text>
                            <View style={[styles.heroPill, { backgroundColor: statusMeta.bg }]}>
                                <Text style={[styles.heroPillText, { color: statusMeta.color }]}>{t(issue.status)}</Text>
                            </View>
                            <View style={[styles.heroPill, { backgroundColor: prioMeta.bg }]}>
                                <Text style={[styles.heroPillText, { color: prioMeta.color }]}>
                                    {t(issue.priorityLevel)} ({issue.priorityScore})
                                </Text>
                            </View>
                        </View>
                        <View style={styles.versionPill}>
                            <MaterialCommunityIcons name="lock-check-outline" size={13} color="#FEF3C7" />
                            <Text style={styles.versionPillText}>v{issue.version ?? 1}</Text>
                        </View>
                    </View>

                    <TranslatedText style={styles.heroTitle}>{issue.title}</TranslatedText>

                    <View style={styles.heroMetaRow}>
                        {issue.location?.specificArea ? (
                            <View style={styles.heroMetaItem}>
                                <MaterialCommunityIcons name="map-marker-outline" size={14} color="#FDE68A" />
                                <TranslatedText style={styles.heroMetaText}>{issue.location.specificArea}</TranslatedText>
                            </View>
                        ) : null}
                        {issue.category ? (
                            <View style={styles.heroMetaItem}>
                                <MaterialCommunityIcons name="tag-outline" size={14} color="#FDE68A" />
                                <Text style={styles.heroMetaText}>{t(issue.category)}</Text>
                            </View>
                        ) : null}
                        <View style={styles.heroMetaItem}>
                            <MaterialCommunityIcons name="account-group-outline" size={14} color="#FDE68A" />
                            <Text style={styles.heroMetaText}>
                                {t('{{count}} reports', { count: issue.reportCount || 1 })}
                            </Text>
                        </View>
                    </View>
                </View>

                {(issue.description || issue.assignedVendors?.length > 0 || issue.photos?.length > 0) ? (
                    <View style={styles.contextCard}>
                        {issue.assignedVendors?.length > 0 ? (
                            <View style={styles.assignedBanner}>
                                <MaterialCommunityIcons name="account-hard-hat" size={16} color="#0369A1" />
                                <Text style={styles.assignedBannerText}>
                                    {t('Assigned Vendor')}: <TranslatedText style={styles.assignedBannerText}>{issue.assignedVendors[0].vendorName}</TranslatedText> ({translateIfKnown(`vendor.trade.${issue.assignedVendors[0].trade}`, t(issue.assignedVendors[0].trade))}) • {issue.assignedVendors[0].vendorPhone}
                                </Text>
                            </View>
                        ) : null}
                        {issue.description ? (
                            <TranslatedText style={styles.contextDesc}>{issue.description}</TranslatedText>
                        ) : null}
                        {issue.photos?.length > 0 ? (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoRow}>
                                {issue.photos.map((uri, idx) => (
                                    <Image key={idx} source={{ uri }} style={styles.contextPhoto} />
                                ))}
                            </ScrollView>
                        ) : null}
                    </View>
                ) : null}

                <View style={styles.stepBar}>
                    {stepTabs.map((tab) => {
                        const active = activeTab === tab.key;
                        const done = isStepCompleted(tab.key);
                        return (
                            <TouchableOpacity
                                key={tab.key}
                                style={[styles.stepBtn, active && styles.stepBtnActive]}
                                activeOpacity={0.85}
                                onPress={() => setActiveTab(tab.key)}
                            >
                                <MaterialCommunityIcons
                                    name={done ? 'check-circle' : tab.icon}
                                    size={16}
                                    color={active ? '#FFFFFF' : done ? '#16A34A' : '#475569'}
                                />
                                <Text style={[styles.stepLabel, active && styles.stepLabelActive]} numberOfLines={1}>
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {activeTab === 'contact' && (
                    <View style={styles.card}>
                        {issue.step1AutoCompleted && issue.assignedProvider ? (
                            <View style={{ backgroundColor: '#DCFCE7', borderRadius: 12, padding: 12, gap: 4, borderWidth: 1, borderColor: '#86EFAC' }}>
                                <Text style={{ fontSize: 14, fontWeight: '800', color: '#15803D' }}>
                                    ✅ {t('Step 1 – Contact Automatically Completed')}
                                </Text>
                                <Text style={{ fontSize: 12, color: '#166534' }}>
                                    {t('Assigned Worker:')}{' '}
                                    <TranslatedText>{issue.assignedProvider.name}</TranslatedText> ({t(issue.assignedProvider.category)})
                                    {issue.assignedProvider.phone ? ` • ${issue.assignedProvider.phone}` : ''}
                                </Text>
                                <Text style={{ fontSize: 12, color: '#166534' }}>
                                    {t('Accepted At:')}{' '}{issue.assignedProvider.acceptedAt ? formatLocaleDateTime(issue.assignedProvider.acceptedAt, undefined, i18n.language) : '-'} • {t('SLA:')} {t(issue.slaStatus)}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#15803D' }}>
                                    {t('No manual contact step required. Proceed directly to Step 2 (WIP).')}
                                </Text>
                            </View>
                        ) : issue.slaStatus === 'ESCALATED' && !issue.assignedProvider ? (
                            <View style={{ backgroundColor: '#FEE2E2', borderRadius: 12, padding: 12, gap: 4, borderWidth: 1, borderColor: '#FCA5A5' }}>
                                <Text style={{ fontSize: 14, fontWeight: '800', color: '#B91C1C' }}>
                                    ⚠️ {t('SLA Overdue Escalation — Manual Assignment Active')}
                                </Text>
                                <Text style={{ fontSize: 12, color: '#991B1B' }}>
                                    {t('No {{category}} worker accepted within the SLA window. Please select a vendor below to complete Step 1 manually.', {
                                        category: t(issue.effectiveCategory || issue.category),
                                    })}
                                </Text>
                            </View>
                        ) : null}

                        <View style={{ backgroundColor: '#EEF2FF', borderRadius: 12, padding: 10, gap: 6, borderWidth: 1, borderColor: '#C7D2FE' }}>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#3730A3' }}>
                                🤖 {t('AI Category:')} {t(issue.effectiveCategory || issue.category)}
                                {issue.aiConfidence !== null && issue.aiConfidence !== undefined ? ` (${Math.round(issue.aiConfidence * 100)}% ${t('confidence')})` : ''}
                                {issue.slaDeadlineAt ? ` • ${t('SLA:')} ${formatLocaleDateTime(issue.slaDeadlineAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, i18n.language)}` : ''}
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
                                                    Alert.alert(t('Category Updated'), t('AI category corrected to {{category}}.', { category: t(cat) }));
                                                    fetchDetails();
                                                } catch (err) {
                                                    Alert.alert(t('Error'), err.response?.data?.error || t('Failed to update category.'));
                                                }
                                            }}
                                        >
                                            <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFFFFF' : '#3730A3' }}>
                                                {t(cat)}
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

                        {suggestedVendors.length === 0 ? (
                            <View style={styles.emptyVendorBox}>
                                <MaterialCommunityIcons name="account-search-outline" size={20} color="#64748B" />
                                <Text style={styles.emptyVendorText}>
                                    {t('No matching repair vendors found for this trade. Enter vendor details below or add one in Local Vendors.')}
                                </Text>
                            </View>
                        ) : (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.vendorScroll}>
                                {suggestedVendors.map((v, i) => {
                                    const selected = selectedVendorId === v.id;
                                    return (
                                        <TouchableOpacity
                                            key={i}
                                            activeOpacity={0.85}
                                            style={[styles.vendorCard, selected && styles.vendorCardSelected]}
                                            onPress={() => handleSelectVendor(v)}
                                        >
                                            <View style={styles.vendorCardTop}>
                                                <TranslatedText style={styles.vendorName} numberOfLines={1}>{v.name}</TranslatedText>
                                                {selected ? (
                                                    <MaterialCommunityIcons name="check-circle" size={16} color="#D97706" />
                                                ) : null}
                                            </View>
                                            <Text style={styles.vendorTrade} numberOfLines={1}>{translateIfKnown(`vendor.trade.${v.trade}`, t(v.trade))}</Text>
                                            <View style={styles.vendorBadgesRow}>
                                                <View style={styles.vendorSourceBadge}>
                                                    <Text style={styles.vendorSourceText}>
                                                        {v.source === 'SERVICE_HUB' ? t('ServiceHub') : t('Local')}
                                                    </Text>
                                                </View>
                                                <Text style={styles.vendorRating}>★ {v.rating} ({v.jobsCompleted})</Text>
                                            </View>
                                            <View style={styles.vendorPhoneRow}>
                                                <MaterialCommunityIcons name="phone-outline" size={12} color="#0369A1" />
                                                <Text style={styles.vendorPhone}>{v.phone}</Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        )}

                        <View style={styles.divider} />

                        <View style={styles.formGrid}>
                            <View style={styles.inputHalf}>
                                <Text style={styles.inputLabel}>{t('Vendor Name *')}</Text>
                                <TextInput
                                    style={styles.textInput}
                                    value={vendorName}
                                    onChangeText={setVendorName}
                                    placeholder={t('Enter vendor name')}
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.inputHalf}>
                                <Text style={styles.inputLabel}>{t('Vendor Phone Number *')}</Text>
                                <TextInput
                                    style={styles.textInput}
                                    value={vendorPhone}
                                    onChangeText={(val) => {
                                        setVendorPhone(val);
                                        runClashCheck(val, visitDate);
                                    }}
                                    keyboardType="phone-pad"
                                    placeholder={t('Phone number')}
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>{t('Trade / Specialty *')}</Text>
                            <TextInput
                                style={styles.textInput}
                                value={vendorTrade}
                                onChangeText={setVendorTrade}
                                placeholder={t('e.g. Electrician, Plumber, Lift Technician')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>

                        <View style={styles.formGrid}>
                            <View style={styles.inputHalf}>
                                <View style={styles.dateLabelRow}>
                                    <Text style={styles.inputLabel}>{t('Scheduled Visit Date (YYYY-MM-DD)')}</Text>
                                    <View style={styles.quickDateRow}>
                                        <TouchableOpacity
                                            style={styles.quickDatePill}
                                            onPress={() => {
                                                const d = formatDateOffset(0);
                                                setVisitDate(d);
                                                runClashCheck(vendorPhone, d);
                                            }}
                                        >
                                            <Text style={styles.quickDateText}>{t('Today')}</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.quickDatePill}
                                            onPress={() => {
                                                const d = formatDateOffset(1);
                                                setVisitDate(d);
                                                runClashCheck(vendorPhone, d);
                                            }}
                                        >
                                            <Text style={styles.quickDateText}>{t('Tomorrow')}</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                                <TextInput
                                    style={styles.textInput}
                                    value={visitDate}
                                    onChangeText={(d) => {
                                        setVisitDate(d);
                                        runClashCheck(vendorPhone, d);
                                    }}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.inputHalf}>
                                <View style={styles.dateLabelRow}>
                                    <Text style={styles.inputLabel}>{t('Expected Completion (YYYY-MM-DD)')}</Text>
                                    <View style={styles.quickDateRow}>
                                        <TouchableOpacity
                                            style={styles.quickDatePill}
                                            onPress={() => setExpectedCompletion(formatDateOffset(1))}
                                        >
                                            <Text style={styles.quickDateText}>{t('Tomorrow')}</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.quickDatePill}
                                            onPress={() => setExpectedCompletion(formatDateOffset(2))}
                                        >
                                            <Text style={styles.quickDateText}>{t('+2 Days')}</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                                <TextInput
                                    style={styles.textInput}
                                    value={expectedCompletion}
                                    onChangeText={setExpectedCompletion}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>{t('Instructions / Notes for Vendor')}</Text>
                            <TextInput
                                style={[styles.textInput, styles.textArea]}
                                value={contactNotes}
                                onChangeText={setContactNotes}
                                multiline
                                numberOfLines={2}
                                placeholder={t('Access gate details, spare parts hint, or resident contact notes...')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>

                        {clashWarning ? (
                            <View style={styles.warningBox}>
                                <MaterialCommunityIcons name="alert-outline" size={18} color="#B45309" />
                                <Text style={styles.warningText}>{clashWarning}</Text>
                            </View>
                        ) : null}

                        {issue.assignedVendors?.length > 0 ? (
                            <View style={styles.switchRow}>
                                <Text style={styles.switchLabel}>{t('Explicitly add another vendor to this job')}</Text>
                                <Switch value={allowAdditionalVendor} onValueChange={setAllowAdditionalVendor} color="#D97706" />
                            </View>
                        ) : null}

                        <TouchableOpacity
                            style={[styles.primaryBtn, saving && styles.btnDisabled]}
                            activeOpacity={0.85}
                            onPress={handleMarkContacted}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator size={18} color="#FFFFFF" />
                            ) : (
                                <MaterialCommunityIcons name="phone-check-outline" size={18} color="#FFFFFF" />
                            )}
                            <Text style={styles.primaryBtnText}>{t('Mark Contacted & Assign Vendor')}</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {activeTab === 'wip' && (
                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={styles.cardIconWrap}>
                                <MaterialCommunityIcons name="hammer-wrench" size={20} color="#B45309" />
                            </View>
                            <View style={styles.cardHeaderText}>
                                <Text style={styles.cardTitle}>{t('Step 2: Work In Progress')}</Text>
                                <Text style={styles.cardSub}>
                                    {t('Log technician arrival, repair progress notes, and site photos for residents.')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>{t('Progress Note *')}</Text>
                            <TextInput
                                style={[styles.textInput, styles.textAreaLarge]}
                                value={wipNote}
                                onChangeText={setWipNote}
                                multiline
                                numberOfLines={3}
                                placeholder={t('e.g. Technician arrived on site with spare parts and started work...')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>

                        <View style={styles.photoPreviewSection}>
                            <View style={styles.photoHeaderRow}>
                                <Text style={styles.inputLabel}>
                                    {t('Site Photos ({{count}}/4)', { count: wipPhotos.length })}
                                </Text>
                                <TouchableOpacity
                                    style={styles.uploadPhotoBtn}
                                    activeOpacity={0.85}
                                    onPress={() => handlePickPhoto('wip')}
                                    disabled={wipPhotos.length >= 4}
                                >
                                    <MaterialCommunityIcons name="camera-plus-outline" size={16} color="#B45309" />
                                    <Text style={styles.uploadPhotoBtnText}>{t('Upload Site Photo')}</Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.urlAddRow}>
                                <TextInput
                                    style={[styles.textInput, styles.urlInput]}
                                    value={wipPhotoUrl}
                                    onChangeText={setWipPhotoUrl}
                                    placeholder={t('Or paste a site photo URL (https://...)')}
                                    placeholderTextColor="#94A3B8"
                                />
                                <TouchableOpacity
                                    style={styles.urlAddBtn}
                                    activeOpacity={0.85}
                                    onPress={() => handleAddPhotoUrl('wip')}
                                >
                                    <Text style={styles.urlAddBtnText}>{t('Add')}</Text>
                                </TouchableOpacity>
                            </View>

                            {wipPhotos.length === 0 ? (
                                <View style={styles.emptyPhotoBox}>
                                    <MaterialCommunityIcons name="image-plus" size={24} color="#94A3B8" />
                                    <Text style={styles.emptyPhotoText}>
                                        {t('No site photos attached yet. Upload a relevant photo from the repair site.')}
                                    </Text>
                                </View>
                            ) : (
                                <View style={styles.photoRow}>
                                    {wipPhotos.map((uri, idx) => (
                                        <View key={idx} style={styles.photoThumbWrap}>
                                            <Image source={{ uri }} style={styles.photoThumb} />
                                            <TouchableOpacity
                                                style={styles.removePhotoBtn}
                                                onPress={() => handleRemovePhoto('wip', idx)}
                                            >
                                                <MaterialCommunityIcons name="close" size={13} color="#FFFFFF" />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </View>

                        <TouchableOpacity
                            style={[styles.primaryBtn, saving && styles.btnDisabled]}
                            activeOpacity={0.85}
                            onPress={handleStartWip}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator size={18} color="#FFFFFF" />
                            ) : (
                                <MaterialCommunityIcons name="progress-wrench" size={18} color="#FFFFFF" />
                            )}
                            <Text style={styles.primaryBtnText}>{t('Update to Work In Progress')}</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {activeTab === 'solve' && (
                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.cardIconWrap, { backgroundColor: '#DCFCE7' }]}>
                                <MaterialCommunityIcons name="check-decagram-outline" size={20} color="#15803D" />
                            </View>
                            <View style={styles.cardHeaderText}>
                                <Text style={styles.cardTitle}>{t('Step 3: Mark Solved')}</Text>
                                <Text style={styles.cardSub}>
                                    {t('Attach after-repair proof photos to open the 7-day resident verification window.')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>{t('Completion Note')}</Text>
                            <TextInput
                                style={[styles.textInput, styles.textAreaLarge]}
                                value={solvedNote}
                                onChangeText={setSolvedNote}
                                multiline
                                numberOfLines={3}
                                placeholder={t('e.g. Replaced faulty breaker and tested under load...')}
                                placeholderTextColor="#94A3B8"
                            />
                        </View>

                        <View style={styles.photoPreviewSection}>
                            <View style={styles.photoHeaderRow}>
                                <Text style={styles.inputLabel}>
                                    {t('After Photos (Required) * ({{count}}/4)', { count: solvedPhotos.length })}
                                </Text>
                                <TouchableOpacity
                                    style={[styles.uploadPhotoBtn, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}
                                    activeOpacity={0.85}
                                    onPress={() => handlePickPhoto('solved')}
                                    disabled={solvedPhotos.length >= 4}
                                >
                                    <MaterialCommunityIcons name="camera-plus-outline" size={16} color="#15803D" />
                                    <Text style={[styles.uploadPhotoBtnText, { color: '#15803D' }]}>
                                        {t('Upload After Photo')}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.urlAddRow}>
                                <TextInput
                                    style={[styles.textInput, styles.urlInput]}
                                    value={solvedPhotoUrl}
                                    onChangeText={setSolvedPhotoUrl}
                                    placeholder={t('Or paste an after-repair photo URL (https://...)')}
                                    placeholderTextColor="#94A3B8"
                                />
                                <TouchableOpacity
                                    style={styles.urlAddBtn}
                                    activeOpacity={0.85}
                                    onPress={() => handleAddPhotoUrl('solved')}
                                >
                                    <Text style={styles.urlAddBtnText}>{t('Add')}</Text>
                                </TouchableOpacity>
                            </View>

                            {solvedPhotos.length === 0 ? (
                                <View style={styles.emptyPhotoBox}>
                                    <MaterialCommunityIcons name="camera-outline" size={24} color="#94A3B8" />
                                    <Text style={styles.emptyPhotoText}>
                                        {t('Upload at least one relevant after-repair photo to mark this issue solved.')}
                                    </Text>
                                </View>
                            ) : (
                                <View style={styles.photoRow}>
                                    {solvedPhotos.map((uri, idx) => (
                                        <View key={idx} style={styles.photoThumbWrap}>
                                            <Image source={{ uri }} style={styles.photoThumb} />
                                            <TouchableOpacity
                                                style={styles.removePhotoBtn}
                                                onPress={() => handleRemovePhoto('solved', idx)}
                                            >
                                                <MaterialCommunityIcons name="close" size={13} color="#FFFFFF" />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </View>

                        <TouchableOpacity
                            style={[styles.primaryBtn, { backgroundColor: '#16A34A' }, saving && styles.btnDisabled]}
                            activeOpacity={0.85}
                            onPress={handleMarkSolved}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator size={18} color="#FFFFFF" />
                            ) : (
                                <MaterialCommunityIcons name="check-circle-outline" size={18} color="#FFFFFF" />
                            )}
                            <Text style={styles.primaryBtnText}>{t('Mark Issue Solved')}</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {activeTab === 'cost' && (
                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <View style={[styles.cardIconWrap, { backgroundColor: '#D1FAE5' }]}>
                                <MaterialCommunityIcons name="cash-check" size={20} color="#059669" />
                            </View>
                            <View style={styles.cardHeaderText}>
                                <Text style={styles.cardTitle}>{t('Step 4: Cost & Payment Ledger')}</Text>
                                <Text style={styles.cardSub}>
                                    {t('Transparent repair accounting visible to all society residents.')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.formGrid}>
                            <View style={styles.inputThird}>
                                <Text style={styles.inputLabel}>{t('Service Charges (Rs.) *')}</Text>
                                <TextInput
                                    style={styles.textInput}
                                    value={serviceChargeRs}
                                    onChangeText={setServiceChargeRs}
                                    keyboardType="numeric"
                                    placeholder="e.g. 1200"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.inputThird}>
                                <Text style={styles.inputLabel}>{t('Spare Parts (Rs.)')}</Text>
                                <TextInput
                                    style={styles.textInput}
                                    value={partsChargeRs}
                                    onChangeText={setPartsChargeRs}
                                    keyboardType="numeric"
                                    placeholder="e.g. 500"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                            <View style={styles.inputThird}>
                                <Text style={styles.inputLabel}>{t('Other Charges (Rs.)')}</Text>
                                <TextInput
                                    style={styles.textInput}
                                    value={otherChargeRs}
                                    onChangeText={setOtherChargeRs}
                                    keyboardType="numeric"
                                    placeholder="0"
                                    placeholderTextColor="#94A3B8"
                                />
                            </View>
                        </View>

                        <View style={styles.totalBanner}>
                            <Text style={styles.totalLabel}>{t('Total Payable Amount')}</Text>
                            <Text style={styles.totalValue}>Rs. {totalCostRupees.toLocaleString()}</Text>
                        </View>

                        {costWarning ? (
                            <View style={styles.warningBox}>
                                <MaterialCommunityIcons name="alert-outline" size={18} color="#B45309" />
                                <Text style={styles.warningText}>{costWarning}</Text>
                            </View>
                        ) : null}

                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>{t('Payment Mode')}</Text>
                            <View style={styles.modeRow}>
                                {[
                                    { key: 'UPI', label: t('UPI'), icon: 'cellphone-check' },
                                    { key: 'CASH', label: t('Cash'), icon: 'cash' },
                                    { key: 'BANK_TRANSFER', label: t('Bank Transfer'), icon: 'bank-transfer' },
                                    { key: 'RAZORPAY', label: t('Razorpay'), icon: 'credit-card-check-outline' },
                                ].map((m) => {
                                    const selected = paymentMode === m.key;
                                    return (
                                        <TouchableOpacity
                                            key={m.key}
                                            style={[styles.modePill, selected && styles.modePillActive]}
                                            activeOpacity={0.85}
                                            onPress={() => setPaymentMode(m.key)}
                                        >
                                            <MaterialCommunityIcons
                                                name={m.icon}
                                                size={15}
                                                color={selected ? '#FFFFFF' : '#475569'}
                                            />
                                            <Text style={[styles.modePillText, selected && styles.modePillTextActive]}>
                                                {m.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        {paymentMode === 'RAZORPAY' ? (
                            <View style={[styles.warningBox, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                                <MaterialCommunityIcons name="shield-check-outline" size={18} color="#1E40AF" />
                                <Text style={[styles.warningText, { color: '#1E40AF' }]}>
                                    {t('Razorpay Checkout will process Rs. {{amt}} and verify the transaction ID automatically.', {
                                        amt: totalCostRupees.toLocaleString(),
                                    })}
                                </Text>
                            </View>
                        ) : (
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
                        )}

                        <TouchableOpacity
                            style={[
                                styles.primaryBtn,
                                { backgroundColor: paymentMode === 'RAZORPAY' ? '#1E3A8A' : '#059669' },
                                saving && styles.btnDisabled,
                            ]}
                            activeOpacity={0.85}
                            onPress={handleRecordCostAndPayment}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator size={18} color="#FFFFFF" />
                            ) : (
                                <MaterialCommunityIcons
                                    name={paymentMode === 'RAZORPAY' ? 'credit-card-check-outline' : 'check-all'}
                                    size={18}
                                    color="#FFFFFF"
                                />
                            )}
                            <Text style={styles.primaryBtnText}>
                                {paymentMode === 'RAZORPAY' ? t('Pay via Razorpay & Mark Paid') : t('Record Cost & Mark Paid')}
                            </Text>
                        </TouchableOpacity>

                        <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 8 }}>
                            <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>⭐ {t('Vendor & Resident Ratings')}</Text>
                            {['SOLVED', 'CLOSED'].includes(String(issue.status || '').toUpperCase()) ? (
                                issue.myRating ? (
                                    <View style={{ backgroundColor: '#F0FDF4', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#BBF7D0' }}>
                                        <Text style={{ fontWeight: '800', color: '#15803D', fontSize: 13 }}>
                                            ✅ {t('You rated this repair')} {'★'.repeat(issue.myRating.rating)}{'☆'.repeat(5 - issue.myRating.rating)} ({issue.myRating.rating}/5)
                                        </Text>
                                        {issue.myRating.review ? (
                                            <Text style={{ fontSize: 12, color: '#166534', marginTop: 3 }}>"<TranslatedText style={{ fontSize: 12, color: '#166534' }}>{issue.myRating.review}</TranslatedText>"</Text>
                                        ) : null}
                                    </View>
                                ) : (
                                    <View style={{ backgroundColor: '#FFFBEB', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#FDE68A', gap: 8 }}>
                                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#92400E' }}>
                                            {t('Rate Vendor / Service Quality')}
                                            {issue.assignedProvider?.name ? (<> (<TranslatedText style={{ fontSize: 13, fontWeight: '800', color: '#92400E' }}>{issue.assignedProvider.name}</TranslatedText>)</>) : (vendorName ? (<> (<TranslatedText style={{ fontSize: 13, fontWeight: '800', color: '#92400E' }}>{vendorName}</TranslatedText>)</>) : '')}
                                        </Text>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                            {[1, 2, 3, 4, 5].map((star) => (
                                                <TouchableOpacity
                                                    key={star}
                                                    onPress={() => setVendorRating(star)}
                                                    activeOpacity={0.8}
                                                    style={{ padding: 2 }}
                                                >
                                                    <MaterialCommunityIcons
                                                        name={star <= vendorRating ? 'star' : 'star-outline'}
                                                        size={28}
                                                        color={star <= vendorRating ? '#D97706' : '#CBD5E1'}
                                                    />
                                                </TouchableOpacity>
                                            ))}
                                            <Text style={{ marginLeft: 6, fontSize: 13, fontWeight: '800', color: '#B45309' }}>
                                                {vendorRating}/5
                                            </Text>
                                        </View>
                                        <TextInput
                                            style={[styles.textInput, styles.textArea]}
                                            value={vendorReview}
                                            onChangeText={setVendorReview}
                                            multiline
                                            numberOfLines={2}
                                            placeholder={t('Optional feedback about timeliness, quality, or pricing...')}
                                            placeholderTextColor="#94A3B8"
                                        />
                                        <TouchableOpacity
                                            style={[styles.primaryBtn, { backgroundColor: '#D97706', marginTop: 2 }, submittingRating && styles.btnDisabled]}
                                            activeOpacity={0.85}
                                            onPress={handleSubmitVendorRating}
                                            disabled={submittingRating}
                                        >
                                            {submittingRating ? (
                                                <ActivityIndicator size={16} color="#FFFFFF" />
                                            ) : (
                                                <MaterialCommunityIcons name="star-check-outline" size={18} color="#FFFFFF" />
                                            )}
                                            <Text style={styles.primaryBtnText}>{t('Submit Vendor Rating')}</Text>
                                        </TouchableOpacity>
                                    </View>
                                )
                            ) : (
                                <Text style={{ fontSize: 12, color: '#64748B' }}>
                                    {t('Vendor rating opens once the complaint is marked solved in Step 3.')}
                                </Text>
                            )}

                            {issue.ratings && issue.ratings.length > 0 ? (
                                issue.ratings.map((rt) => (
                                    <View key={rt.id} style={{ backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}>
                                        <Text style={{ fontWeight: '800', color: '#B45309', fontSize: 14 }}>
                                            {'★'.repeat(rt.rating)}{'☆'.repeat(5 - rt.rating)} ({rt.rating}/5)
                                        </Text>
                                        <Text style={{ fontSize: 12, color: '#334155', marginTop: 2 }}>
                                            {t('By')} <TranslatedText>{rt.residentName}</TranslatedText>{issue.assignedProvider ? <> • {t('Provider:')}{' '}<TranslatedText>{issue.assignedProvider.name}</TranslatedText></> : ''}
                                        </Text>
                                        {rt.review ? <Text style={{ fontSize: 12, color: '#475569', fontStyle: 'italic', marginTop: 3 }}>"<TranslatedText>{rt.review}</TranslatedText>"</Text> : null}
                                    </View>
                                ))
                            ) : (
                                <Text style={{ fontSize: 12, color: '#64748B' }}>
                                    {t('No ratings submitted yet.')}
                                </Text>
                            )}
                        </View>

                        <View style={{ marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 6 }}>
                            <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>⏱️ {t('Working & Resolution Time')}</Text>
                            <View style={{ backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, gap: 4, borderWidth: 1, borderColor: '#E2E8F0' }}>
                                <Text style={{ fontSize: 12, color: '#334155' }}>{t('Complaint Created:')} {issue.firstReportedAt ? formatLocaleDateTime(issue.firstReportedAt, undefined, i18n.language) : '-'}</Text>
                                <Text style={{ fontSize: 12, color: '#334155' }}>{t('Worker Accepted:')} {issue.assignedProvider?.acceptedAt ? formatLocaleDateTime(issue.assignedProvider.acceptedAt, undefined, i18n.language) : t('Pending / Manual')}</Text>
                                <Text style={{ fontSize: 12, color: '#334155' }}>{t('Work Started:')} {issue.workStartedAt ? formatLocaleDateTime(issue.workStartedAt, undefined, i18n.language) : t('Not started')}</Text>
                                <Text style={{ fontSize: 12, color: '#334155' }}>{t('Work Completed:')} {issue.workCompletedAt ? formatLocaleDateTime(issue.workCompletedAt, undefined, i18n.language) : (issue.solvedAt ? formatLocaleDateTime(issue.solvedAt, undefined, i18n.language) : t('Pending'))}</Text>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#0369A1', marginTop: 4 }}>
                                    {t('Active Working Time:')} {issue.activeWorkMinutes !== null && issue.activeWorkMinutes !== undefined ? `${(issue.activeWorkMinutes / 60).toFixed(2)} ${t('hrs')} (${issue.activeWorkMinutes} ${t('min')})` : t('Not recorded yet')}
                                </Text>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#15803D' }}>
                                    {t('Total Elapsed Resolution Time:')} {issue.totalResolutionMinutes !== null && issue.totalResolutionMinutes !== undefined ? `${(issue.totalResolutionMinutes / 60).toFixed(2)} ${t('hrs')} (${issue.totalResolutionMinutes} ${t('min')})` : t('Not resolved yet')}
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
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 60 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#B45309',
        borderRadius: 18,
        padding: 20,
        gap: 10,
        shadowColor: '#78350F',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    heroBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    heroEyebrow: { fontSize: 13, fontWeight: '800', color: '#FDE68A' },
    heroPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
    heroPillText: { fontSize: 11, fontWeight: '800' },
    versionPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(255,255,255,0.16)',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 999,
    },
    versionPillText: { fontSize: 11, fontWeight: '700', color: '#FEF3C7' },
    heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF', lineHeight: 26 },
    heroMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 2 },
    heroMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    heroMetaText: { fontSize: 12, fontWeight: '600', color: '#FEF3C7' },

    contextCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    assignedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F0F9FF',
        borderWidth: 1,
        borderColor: '#BAE6FD',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
    },
    assignedBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#0369A1' },
    contextDesc: { fontSize: 13, color: '#334155', lineHeight: 19 },
    contextPhoto: { width: 88, height: 68, borderRadius: 8, backgroundColor: '#E2E8F0' },

    dateLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    quickDateRow: { flexDirection: 'row', gap: 6 },
    quickDatePill: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    quickDateText: { fontSize: 11, fontWeight: '700', color: '#B45309' },

    stepBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 4,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 4,
    },
    stepBtn: {
        flex: 1,
        minWidth: 96,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderRadius: 10,
    },
    stepBtnActive: { backgroundColor: '#D97706' },
    stepLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    stepLabelActive: { color: '#FFFFFF' },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    dangerCard: { borderColor: '#FECACA' },
    cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    cardIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#FEF3C7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardHeaderText: { flex: 1, gap: 2 },
    cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    cardSub: { fontSize: 13, color: '#64748B', lineHeight: 18 },

    fieldLabel: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
    vendorSectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    manageVendorsLink: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    manageVendorsLinkText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
    emptyVendorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
    },
    emptyVendorText: { flex: 1, fontSize: 12, color: '#64748B', lineHeight: 17 },
    vendorScroll: { gap: 10, paddingVertical: 2 },
    vendorCard: {
        width: 205,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
        gap: 5,
    },
    vendorCardSelected: { borderColor: '#D97706', backgroundColor: '#FFFBEB', borderWidth: 1.5 },
    vendorCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
    vendorName: { fontSize: 14, fontWeight: '700', color: '#0F172A', flex: 1 },
    vendorTrade: { fontSize: 12, color: '#475569' },
    vendorBadgesRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
    vendorSourceBadge: { backgroundColor: '#E2E8F0', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    vendorSourceText: { fontSize: 10, fontWeight: '700', color: '#334155' },
    vendorRating: { fontSize: 11, fontWeight: '700', color: '#B45309' },
    vendorPhoneRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
    vendorPhone: { fontSize: 12, fontWeight: '600', color: '#0369A1' },

    divider: { height: 1, backgroundColor: '#F1F5F9' },
    formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    inputHalf: { flex: 1, minWidth: 220, gap: 5 },
    inputThird: { flex: 1, minWidth: 160, gap: 5 },
    inputGroup: { gap: 5 },
    inputLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
    textInput: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: '#0F172A',
    },
    textArea: { minHeight: 68, textAlignVertical: 'top' },
    textAreaLarge: { minHeight: 88, textAlignVertical: 'top' },

    warningBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF3C7',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    warningText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#92400E' },

    switchRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    switchLabel: { fontSize: 13, fontWeight: '600', color: '#334155', flex: 1, marginRight: 8 },

    primaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#D97706',
        borderRadius: 12,
        paddingVertical: 13,
        paddingHorizontal: 16,
    },
    btnDisabled: { opacity: 0.65 },
    primaryBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },

    photoPreviewSection: { gap: 10 },
    photoHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    uploadPhotoBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
    },
    uploadPhotoBtnText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    urlAddRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    urlInput: { flex: 1 },
    urlAddBtn: {
        backgroundColor: '#0F172A',
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderRadius: 10,
    },
    urlAddBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
    emptyPhotoBox: {
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#CBD5E1',
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 18,
        alignItems: 'center',
        gap: 6,
    },
    emptyPhotoText: { fontSize: 12, color: '#64748B', textAlign: 'center' },
    photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    photoThumbWrap: { position: 'relative' },
    photoThumb: { width: 116, height: 88, borderRadius: 10, backgroundColor: '#E2E8F0' },
    removePhotoBtn: {
        position: 'absolute',
        top: 5,
        right: 5,
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: 'rgba(15,23,42,0.78)',
        justifyContent: 'center',
        alignItems: 'center',
    },

    totalBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#ECFDF5',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#A7F3D0',
    },
    totalLabel: { fontSize: 13, fontWeight: '700', color: '#065F46' },
    totalValue: { fontSize: 18, fontWeight: '800', color: '#059669' },

    modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    modePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    modePillActive: { backgroundColor: '#059669', borderColor: '#059669' },
    modePillText: { fontSize: 13, fontWeight: '700', color: '#475569' },
    modePillTextActive: { color: '#FFFFFF' },

    adminStack: { gap: 14 },
    prioRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    prioPill: {
        flex: 1,
        minWidth: 80,
        alignItems: 'center',
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    prioPillText: { fontSize: 12, fontWeight: '800', color: '#475569' },
});
