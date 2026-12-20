import React, { useState } from 'react';
import {
    StyleSheet,
    ScrollView,
    View,
    TouchableOpacity,
    Alert,
    Modal,
    Platform,
    ActivityIndicator,
    TextInput as RNTextInput,
} from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getMyOfferings,
    createOffering,
    updateOffering,
    toggleOfferingActive,
    deleteOffering,
    uploadDocument,
    getDocuments,
} from '../../../../src/services/service-hub-providers';
import { getProviderRequests, respondToRequest } from '../../../../src/services/service-hub-requests';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../../src/components/TranslatedText';
import { translateIfKnown, translateServiceCategory, translateServiceOption } from '../../../../src/i18n';

const RESIDENT_CATEGORIES = [
    'Domestic Help',
    'Education & Tutoring',
    'Music & Dance',
    'Beauty & Personal Care',
    'Fitness & Wellness',
];

const REQUEST_STATUS_STYLES = {
    ACCEPTED: { bg: '#DCFCE7', text: '#15803D', label: 'ACCEPTED' },
    AGREED: { bg: '#DCFCE7', text: '#15803D', label: 'AGREED' },
    ACTIVE: { bg: '#CCFBF1', text: '#0F766E', label: 'ACTIVE' },
    NEGOTIATING: { bg: '#FFEDD5', text: '#C2410C', label: 'NEGOTIATING' },
    UNDER_DISCUSSION: { bg: '#FFEDD5', text: '#C2410C', label: 'UNDER DISCUSSION' },
    PENDING: { bg: '#FEF3C7', text: '#B45309', label: 'PENDING' },
    REQUESTED: { bg: '#DBEAFE', text: '#1D4ED8', label: 'REQUESTED' },
    REJECTED: { bg: '#FEE2E2', text: '#B91C1C', label: 'REJECTED' },
    DECLINED: { bg: '#FEE2E2', text: '#B91C1C', label: 'DECLINED' },
    CANCELLED: { bg: '#F1F5F9', text: '#64748B', label: 'CANCELLED' },
    COMPLETED: { bg: '#F1F5F9', text: '#334155', label: 'COMPLETED' },
};

export default function ProviderProfileEditScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const isExternal = ['provider_external', 'maid_external', 'tutor_external'].includes(user?.role);

    const [editingId, setEditingId] = useState(null);
    const [category, setCategory] = useState('Domestic Help');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [experienceYears, setExperienceYears] = useState('2');
    const [availability, setAvailability] = useState('Weekdays & Weekends');
    const [workingHours, setWorkingHours] = useState('09:00 - 19:00');
    const [contactPreferences, setContactPreferences] = useState('In-App Chat & Call');
    const [priceRs, setPriceRs] = useState('');
    const [statusBanner, setStatusBanner] = useState({ type: '', text: '' });

    const [docType, setDocType] = useState('GOVERNMENT_ID');
    const [docTitle, setDocTitle] = useState('Aadhaar / National ID');
    const [docFileUrl] = useState('https://storage.onesociety.in/docs/sample_gov_id.pdf');
    const [docExpiryDate, setDocExpiryDate] = useState('2028-12-31');
    const [rejectModalId, setRejectModalId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [activeSection, setActiveSection] = useState('REQUESTS');
    const [showCreateForm, setShowCreateForm] = useState(false);

    const { data: incomingRequests = [], refetch: refetchIncoming } = useQuery({
        queryKey: ['provider-inbox-requests'],
        queryFn: async () => {
            try {
                const res = await getProviderRequests();
                return Array.isArray(res.data) ? res.data : [];
            } catch {
                return [];
            }
        },
        enabled: !!user?.userId,
        refetchInterval: 8000,
    });

    const acceptMutation = useMutation({
        mutationFn: async (requestId) => respondToRequest(requestId, { action: 'ACCEPT' }),
        onSuccess: () => {
            refetchIncoming();
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const rejectMutation = useMutation({
        mutationFn: async ({ requestId, reason }) =>
            respondToRequest(requestId, { action: 'REJECT', rejectionReason: reason }),
        onSuccess: () => {
            setRejectModalId(null);
            setRejectReason('');
            refetchIncoming();
            queryClient.invalidateQueries({ queryKey: ['provider-inbox-requests'] });
        },
        onError: (err) => Alert.alert(t('Error'), err.response?.data?.message || err.message),
    });

    const { data: myOfferings = [], refetch: refetchOfferings } = useQuery({
        queryKey: ['my-service-offerings'],
        queryFn: async () => {
            try {
                const res = await getMyOfferings();
                return Array.isArray(res.data) ? res.data : [];
            } catch {
                return [];
            }
        },
        enabled: !!user?.userId,
    });

    const { data: documents = [], refetch: refetchDocs } = useQuery({
        queryKey: ['provider-documents', user?.userId],
        queryFn: async () => {
            if (!user) return [];
            try {
                const res = await getDocuments(user.userId);
                return Array.isArray(res.data) ? res.data : [];
            } catch {
                return [];
            }
        },
        enabled: !!user?.userId && isExternal,
    });

    const resetForm = () => {
        setEditingId(null);
        setCategory('Electrician');
        setTitle('');
        setDescription('');
        setExperienceYears('2');
        setAvailability('Weekdays & Weekends');
        setWorkingHours('09:00 - 19:00');
        setContactPreferences('In-App Chat & Call');
        setPriceRs('');
    };

    const saveOfferingMutation = useMutation({
        mutationFn: async () => {
            setStatusBanner({ type: '', text: '' });
            if (!title.trim()) {
                throw new Error(t('Please enter a service title (e.g. Home Electrical Repair).'));
            }
            const pricePaise = priceRs ? Math.round((parseFloat(priceRs) || 0) * 100) : 0;
            const payload = {
                category,
                title: title.trim(),
                description: description.trim(),
                experienceYears: parseInt(experienceYears, 10) || 0,
                availability: availability.trim() || 'Weekdays & Weekends',
                workingHours: workingHours.trim() || '09:00 - 19:00',
                contactPreferences: contactPreferences.trim() || 'In-App Chat',
                pricePaise,
            };
            if (editingId) {
                return updateOffering(editingId, payload);
            }
            return createOffering(payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-service-offerings'] });
            queryClient.invalidateQueries({ queryKey: ['category-providers'] });
            setStatusBanner({
                type: 'success',
                text: editingId
                    ? t('Service offering updated successfully!')
                    : t('Your service offering is now live in Get a Service!'),
            });
            setShowCreateForm(false);
            resetForm();
        },
        onError: (err) => {
            const raw = err.response?.data?.message || err.message || t('Failed to save offering');
            const friendly =
                String(raw).includes('ENOTFOUND') || String(raw).includes('ECONNREFUSED')
                    ? t('Unable to connect to the server/database. Please check your internet connection and try again.')
                    : raw;
            setStatusBanner({ type: 'error', text: friendly });
        },
    });

    const toggleMutation = useMutation({
        mutationFn: async ({ id, isActive }) => toggleOfferingActive(id, !isActive),
        onSuccess: () => {
            refetchOfferings();
            queryClient.invalidateQueries({ queryKey: ['category-providers'] });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => deleteOffering(id),
        onSuccess: () => {
            refetchOfferings();
            queryClient.invalidateQueries({ queryKey: ['category-providers'] });
            setStatusBanner({ type: 'success', text: t('Service offering removed.') });
        },
    });

    const uploadDocMutation = useMutation({
        mutationFn: async () => {
            if (!user) return;
            setStatusBanner({ type: '', text: '' });
            return uploadDocument(myOfferings[0]?.id || user.userId, {
                docType,
                title: docTitle,
                fileUrl: docFileUrl,
                expiryDate: docExpiryDate ? new Date(docExpiryDate) : undefined,
            });
        },
        onSuccess: () => {
            refetchDocs();
            setStatusBanner({ type: 'success', text: t('Document submitted for President verification.') });
        },
        onError: (err) => {
            setStatusBanner({ type: 'error', text: err.response?.data?.message || err.message });
        },
    });

    const startEdit = (off) => {
        setEditingId(off.id || off._id);
        setCategory(off.category || 'Domestic Help');
        setTitle(off.title || '');
        setDescription(off.description || '');
        setExperienceYears(String(off.experienceYears ?? 0));
        setAvailability(off.availability || 'Weekdays & Weekends');
        setWorkingHours(off.workingHours || '09:00 - 19:00');
        setContactPreferences(off.contactPreferences || 'In-App Chat');
        setPriceRs(off.hourlyRatePaise ? String(Math.round(off.hourlyRatePaise / 100)) : '');
        setShowCreateForm(true);
    };

    const hasOfferings = myOfferings.length > 0;
    const isFormVisible = !isExternal && (!hasOfferings || showCreateForm || !!editingId);
    const pendingCount = incomingRequests.filter((r) =>
        ['PENDING', 'NEGOTIATING', 'REQUESTED'].includes(String(r.status || '').toUpperCase())
    ).length;
    const activeOfferingsCount = myOfferings.filter((o) => o.isActive !== false).length;

    return (
        <>
            <ScrollView style={styles.container} contentContainerStyle={styles.content}>
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroIconWrap}>
                                <MaterialCommunityIcons name="briefcase-check-outline" size={24} color="#FFFFFF" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.heroEyebrow}>{t('SERVICEHUB • PROVIDER WORKSPACE')}</Text>
                                <Text style={styles.heroTitle}>
                                    {hasOfferings ? t('My Service') : t('Offer a Service')}
                                </Text>
                                <Text style={styles.heroSub}>
                                    {t('Manage your offered services and resident booking requests.')}
                                </Text>
                            </View>
                        </View>

                        {!isExternal && hasOfferings ? (
                            <View style={styles.statsRow}>
                                <View style={styles.statBox}>
                                    <Text style={styles.statValue}>{incomingRequests.length}</Text>
                                    <Text style={styles.statLabel}>{t('Total Requests')}</Text>
                                </View>
                                <View style={styles.statBox}>
                                    <Text style={styles.statValue}>{pendingCount}</Text>
                                    <Text style={styles.statLabel}>{t('Needs Action')}</Text>
                                </View>
                                <View style={styles.statBox}>
                                    <Text style={styles.statValue}>{activeOfferingsCount}</Text>
                                    <Text style={styles.statLabel}>{t('Active Offerings')}</Text>
                                </View>
                            </View>
                        ) : null}
                    </View>

                    {!isExternal && hasOfferings ? (
                        <View style={styles.tabBar}>
                            <TouchableOpacity
                                style={[styles.tabItem, activeSection === 'REQUESTS' && styles.tabItemActive]}
                                activeOpacity={0.85}
                                onPress={() => {
                                    setActiveSection('REQUESTS');
                                    setShowCreateForm(false);
                                }}
                            >
                                <MaterialCommunityIcons
                                    name="inbox-arrow-down-outline"
                                    size={17}
                                    color={activeSection === 'REQUESTS' ? '#FFFFFF' : '#475569'}
                                />
                                <Text
                                    style={[
                                        styles.tabItemText,
                                        activeSection === 'REQUESTS' && styles.tabItemTextActive,
                                    ]}
                                >
                                    {t('Incoming Requests ({{count}})', { count: incomingRequests.length })}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.tabItem, activeSection === 'OFFERINGS' && styles.tabItemActive]}
                                activeOpacity={0.85}
                                onPress={() => setActiveSection('OFFERINGS')}
                            >
                                <MaterialCommunityIcons
                                    name="format-list-bulleted-square"
                                    size={17}
                                    color={activeSection === 'OFFERINGS' ? '#FFFFFF' : '#475569'}
                                />
                                <Text
                                    style={[
                                        styles.tabItemText,
                                        activeSection === 'OFFERINGS' && styles.tabItemTextActive,
                                    ]}
                                >
                                    {t('My Offerings ({{count}})', { count: myOfferings.length })}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {statusBanner.text ? (
                        <View
                            style={[
                                styles.banner,
                                statusBanner.type === 'success' ? styles.bannerSuccess : styles.bannerError,
                            ]}
                        >
                            <MaterialCommunityIcons
                                name={statusBanner.type === 'success' ? 'check-circle-outline' : 'alert-circle-outline'}
                                size={18}
                                color={statusBanner.type === 'success' ? '#15803D' : '#DC2626'}
                            />
                            <Text
                                style={[
                                    styles.bannerText,
                                    { color: statusBanner.type === 'success' ? '#15803D' : '#991B1B' },
                                ]}
                            >
                                {statusBanner.text}
                            </Text>
                        </View>
                    ) : null}

                    {!isExternal && hasOfferings && activeSection === 'REQUESTS' ? (
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View>
                                    <Text style={styles.sectionTitle}>{t('Incoming Booking Requests')}</Text>
                                    <Text style={styles.sectionSub}>{t('Residents who booked your service')}</Text>
                                </View>
                            </View>

                            {incomingRequests.length === 0 ? (
                                <View style={styles.emptyBox}>
                                    <MaterialCommunityIcons name="inbox-outline" size={38} color="#94A3B8" />
                                    <Text style={styles.emptyTitle}>{t('No one has requested your service yet.')}</Text>
                                </View>
                            ) : (
                                <View style={{ gap: 12 }}>
                                    {incomingRequests.map((r) => {
                                        const reqId = r._id || r.id;
                                        const status = String(r.status || 'PENDING').toUpperCase();
                                        const st = REQUEST_STATUS_STYLES[status] || {
                                            bg: '#F1F5F9',
                                            text: '#334155',
                                            label: status,
                                        };
                                        const canDecide = ['PENDING', 'NEGOTIATING', 'REQUESTED'].includes(status);
                                        const canChat = !['REJECTED', 'DECLINED', 'CANCELLED'].includes(status);
                                        const seekerName = r.seekerName || 'Resident';
                                        const seekerInitial = seekerName.charAt(0).toUpperCase() || 'R';

                                        return (
                                            <View key={reqId} style={styles.requestCard}>
                                                <View style={styles.requestTopRow}>
                                                    <View style={styles.avatarCircle}>
                                                        <Text style={styles.avatarText}>{seekerInitial}</Text>
                                                    </View>
                                                    <View style={{ flex: 1 }}>
                                                        <View style={styles.nameRow}>
                                                            <TranslatedText style={styles.seekerName}>{seekerName}</TranslatedText>
                                                            <View style={styles.flatPill}>
                                                                <MaterialCommunityIcons
                                                                    name="home-outline"
                                                                    size={12}
                                                                    color="#475569"
                                                                />
                                                                <Text style={styles.flatPillText}>
                                                                    {t('Flat {{flat}}', { flat: r.flatNumber || '-' })}
                                                                </Text>
                                                            </View>
                                                        </View>
                                                        <TranslatedText style={styles.serviceTag}>
                                                            {r.optionSlug ? translateServiceOption(r.optionSlug) : translateServiceCategory(r.category)}
                                                        </TranslatedText>
                                                    </View>
                                                    <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                                                        <Text style={[styles.statusPillText, { color: st.text }]}>
                                                            {t(st.label)}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View style={styles.metaStrip}>
                                                    <View style={styles.metaItem}>
                                                        <MaterialCommunityIcons
                                                            name="calendar-outline"
                                                            size={14}
                                                            color="#64748B"
                                                        />
                                                        <Text style={styles.metaText}>{r.preferredDate || '-'}</Text>
                                                    </View>
                                                    <View style={styles.metaItem}>
                                                        <MaterialCommunityIcons
                                                            name="clock-outline"
                                                            size={14}
                                                            color="#64748B"
                                                        />
                                                        <Text style={styles.metaText}>{r.preferredTime || '-'}</Text>
                                                    </View>
                                                </View>

                                                {r.description || r.requirementsText ? (
                                                    <View style={styles.descBox}>
                                                        <TranslatedText style={styles.descText}>
                                                            {r.description || r.requirementsText}
                                                        </TranslatedText>
                                                    </View>
                                                ) : null}

                                                <View style={styles.actionsRow}>
                                                    {canChat ? (
                                                        <TouchableOpacity
                                                            style={styles.chatBtn}
                                                            activeOpacity={0.85}
                                                            onPress={() => router.push(`/(app)/services/chat/${reqId}`)}
                                                        >
                                                            <MaterialCommunityIcons
                                                                name="chat-outline"
                                                                size={16}
                                                                color="#1D4ED8"
                                                            />
                                                            <Text style={styles.chatBtnText}>
                                                                {r.unreadChatCount > 0
                                                                    ? t('Chat ({{count}})', { count: r.unreadChatCount })
                                                                    : t('Chat')}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    ) : null}

                                                    {canDecide ? (
                                                        <>
                                                            <TouchableOpacity
                                                                style={[
                                                                    styles.acceptBtn,
                                                                    acceptMutation.isPending && { opacity: 0.7 },
                                                                ]}
                                                                activeOpacity={0.85}
                                                                disabled={acceptMutation.isPending}
                                                                onPress={() => acceptMutation.mutate(reqId)}
                                                            >
                                                                {acceptMutation.isPending ? (
                                                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                                                ) : (
                                                                    <MaterialCommunityIcons
                                                                        name="check"
                                                                        size={16}
                                                                        color="#FFFFFF"
                                                                    />
                                                                )}
                                                                <Text style={styles.acceptBtnText}>{t('Accept')}</Text>
                                                            </TouchableOpacity>

                                                            <TouchableOpacity
                                                                style={styles.rejectBtn}
                                                                activeOpacity={0.85}
                                                                onPress={() => {
                                                                    setRejectModalId(reqId);
                                                                    setRejectReason('');
                                                                }}
                                                            >
                                                                <MaterialCommunityIcons
                                                                    name="close"
                                                                    size={16}
                                                                    color="#DC2626"
                                                                />
                                                                <Text style={styles.rejectBtnText}>{t('Reject')}</Text>
                                                            </TouchableOpacity>
                                                        </>
                                                    ) : null}
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                        </View>
                    ) : null}

                    {isFormVisible ? (
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.sectionTitle}>
                                        {editingId ? t('Edit Service Offering') : t('Create a Service Offering')}
                                    </Text>
                                    <Text style={styles.sectionSub}>
                                        {t('Visible to other residents in Get a Service')}
                                    </Text>
                                </View>
                                {hasOfferings ? (
                                    <TouchableOpacity
                                        style={styles.closeFormBtn}
                                        onPress={() => {
                                            setShowCreateForm(false);
                                            resetForm();
                                        }}
                                    >
                                        <Text style={styles.closeFormText}>{t('Close')}</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={styles.fieldLabel}>{t('Service Category')}</Text>
                                <View style={styles.pillRow}>
                                    {RESIDENT_CATEGORIES.map((cat) => (
                                        <TouchableOpacity
                                            key={cat}
                                            style={[styles.catPill, category === cat && styles.catPillActive]}
                                            onPress={() => setCategory(cat)}
                                        >
                                            <Text
                                                style={[
                                                    styles.catPillText,
                                                    category === cat && styles.catPillTextActive,
                                                ]}
                                            >
                                                {translateServiceCategory(cat)}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={styles.fieldLabel}>{t('Service Title')}</Text>
                                <View style={styles.inputBox}>
                                    <MaterialCommunityIcons name="tag-outline" size={18} color="#64748B" />
                                    <RNTextInput
                                        value={title}
                                        onChangeText={setTitle}
                                        placeholder={t('e.g. Home Electrical & Switchboard Repair')}
                                        placeholderTextColor="#94A3B8"
                                        style={styles.textField}
                                    />
                                </View>
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={styles.fieldLabel}>{t('Description of the Service')}</Text>
                                <View style={[styles.inputBox, styles.inputBoxMultiline]}>
                                    <RNTextInput
                                        value={description}
                                        onChangeText={setDescription}
                                        multiline
                                        numberOfLines={3}
                                        placeholder={t('Describe what you offer, tools/skills, and specialties...')}
                                        placeholderTextColor="#94A3B8"
                                        style={[styles.textField, styles.textArea]}
                                    />
                                </View>
                            </View>

                            <View style={styles.twoColRow}>
                                <View style={[styles.formGroup, { flex: 1, minWidth: 160 }]}>
                                    <Text style={styles.fieldLabel}>{t('Experience (Years)')}</Text>
                                    <View style={styles.inputBox}>
                                        <MaterialCommunityIcons name="medal-outline" size={18} color="#64748B" />
                                        <RNTextInput
                                            value={experienceYears}
                                            onChangeText={setExperienceYears}
                                            keyboardType="numeric"
                                            placeholder="2"
                                            placeholderTextColor="#94A3B8"
                                            style={styles.textField}
                                        />
                                    </View>
                                </View>

                                <View style={[styles.formGroup, { flex: 1, minWidth: 160 }]}>
                                    <Text style={styles.fieldLabel}>{t('Optional Charges (₹)')}</Text>
                                    <View style={styles.inputBox}>
                                        <Text style={styles.currencyPrefix}>₹</Text>
                                        <RNTextInput
                                            value={priceRs}
                                            onChangeText={setPriceRs}
                                            keyboardType="numeric"
                                            placeholder={t('e.g. 300')}
                                            placeholderTextColor="#94A3B8"
                                            style={styles.textField}
                                        />
                                    </View>
                                </View>
                            </View>

                            <View style={styles.twoColRow}>
                                <View style={[styles.formGroup, { flex: 1, minWidth: 200 }]}>
                                    <Text style={styles.fieldLabel}>{t('Availability')}</Text>
                                    <View style={styles.inputBox}>
                                        <MaterialCommunityIcons name="calendar-range" size={18} color="#64748B" />
                                        <RNTextInput
                                            value={availability}
                                            onChangeText={setAvailability}
                                            placeholder={t('e.g. Weekdays & Weekends')}
                                            placeholderTextColor="#94A3B8"
                                            style={styles.textField}
                                        />
                                    </View>
                                </View>

                                <View style={[styles.formGroup, { flex: 1, minWidth: 200 }]}>
                                    <Text style={styles.fieldLabel}>{t('Working Hours')}</Text>
                                    <View style={styles.inputBox}>
                                        <MaterialCommunityIcons name="clock-outline" size={18} color="#64748B" />
                                        <RNTextInput
                                            value={workingHours}
                                            onChangeText={setWorkingHours}
                                            placeholder={t('e.g. 09:00 - 19:00')}
                                            placeholderTextColor="#94A3B8"
                                            style={styles.textField}
                                        />
                                    </View>
                                </View>
                            </View>

                            <View style={styles.formGroup}>
                                <Text style={styles.fieldLabel}>{t('Contact Preferences')}</Text>
                                <View style={styles.inputBox}>
                                    <MaterialCommunityIcons name="message-text-outline" size={18} color="#64748B" />
                                    <RNTextInput
                                        value={contactPreferences}
                                        onChangeText={setContactPreferences}
                                        placeholder={t('e.g. In-App Chat / WhatsApp / Phone')}
                                        placeholderTextColor="#94A3B8"
                                        style={styles.textField}
                                    />
                                </View>
                            </View>

                            <View style={styles.actionsRow}>
                                <TouchableOpacity
                                    style={[styles.saveBtn, saveOfferingMutation.isPending && { opacity: 0.7 }]}
                                    activeOpacity={0.85}
                                    disabled={saveOfferingMutation.isPending}
                                    onPress={() => saveOfferingMutation.mutate()}
                                >
                                    {saveOfferingMutation.isPending ? (
                                        <ActivityIndicator size="small" color="#FFFFFF" />
                                    ) : null}
                                    <Text style={styles.saveBtnText}>
                                        {editingId ? t('Update Offering') : t('Publish Service Offering')}
                                    </Text>
                                </TouchableOpacity>

                                {editingId ? (
                                    <TouchableOpacity style={styles.cancelEditBtn} onPress={resetForm}>
                                        <Text style={styles.cancelEditText}>{t('Cancel')}</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </View>
                    ) : null}

                    {isExternal || (hasOfferings && activeSection === 'OFFERINGS') ? (
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.sectionTitle}>{t('My Offered Services')}</Text>
                                    <Text style={styles.sectionSub}>
                                        {t('Manage, deactivate, or remove your offerings')}
                                    </Text>
                                </View>
                                {!isExternal && !showCreateForm ? (
                                    <TouchableOpacity
                                        style={styles.addNewBtn}
                                        activeOpacity={0.85}
                                        onPress={() => {
                                            resetForm();
                                            setShowCreateForm(true);
                                        }}
                                    >
                                        <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
                                        <Text style={styles.addNewText}>{t('Add New')}</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>

                            {myOfferings.length === 0 ? (
                                <View style={styles.emptyBox}>
                                    <MaterialCommunityIcons name="briefcase-outline" size={34} color="#94A3B8" />
                                    <Text style={styles.emptyTitle}>
                                        {t('You have not published any service offerings yet.')}
                                    </Text>
                                </View>
                            ) : (
                                <View style={{ gap: 12 }}>
                                    {myOfferings.map((off) => {
                                        const id = off.id || off._id;
                                        const active = off.isActive !== false;
                                        return (
                                            <View key={id} style={styles.requestCard}>
                                                <View style={styles.requestTopRow}>
                                                    <View style={{ flex: 1 }}>
                                                        <TranslatedText style={styles.seekerName}>
                                                            {off.title || translateServiceCategory(off.category)}
                                                        </TranslatedText>
                                                        <Text style={styles.serviceTag}>
                                                            {translateServiceCategory(off.category)} • {t('{{years}} yrs exp', { years: off.experienceYears || 0 })}
                                                        </Text>
                                                    </View>
                                                    <View
                                                        style={[
                                                            styles.statusPill,
                                                            { backgroundColor: active ? '#DCFCE7' : '#F1F5F9' },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.statusPillText,
                                                                { color: active ? '#15803D' : '#64748B' },
                                                            ]}
                                                        >
                                                            {active ? t('ACTIVE') : t('INACTIVE')}
                                                        </Text>
                                                    </View>
                                                </View>

                                                {off.description ? (
                                                    <TranslatedText style={styles.descText}>{off.description}</TranslatedText>
                                                ) : null}

                                                <View style={styles.metaStrip}>
                                                    <View style={styles.metaItem}>
                                                        <MaterialCommunityIcons
                                                            name="calendar-check-outline"
                                                            size={14}
                                                            color="#64748B"
                                                        />
                                                        <TranslatedText style={styles.metaText}>{translateIfKnown(off.availability, off.availability)}</TranslatedText>
                                                    </View>
                                                    <View style={styles.metaItem}>
                                                        <MaterialCommunityIcons
                                                            name="clock-outline"
                                                            size={14}
                                                            color="#64748B"
                                                        />
                                                        <Text style={styles.metaText}>{off.workingHours}</Text>
                                                    </View>
                                                    {off.hourlyRatePaise > 0 ? (
                                                        <View style={styles.metaItem}>
                                                            <MaterialCommunityIcons
                                                                name="currency-inr"
                                                                size={14}
                                                                color="#15803D"
                                                            />
                                                            <Text style={[styles.metaText, { color: '#15803D', fontWeight: '800' }]}>
                                                                ₹{Math.round(off.hourlyRatePaise / 100)}
                                                            </Text>
                                                        </View>
                                                    ) : null}
                                                </View>

                                                {!isExternal ? (
                                                    <View style={styles.actionsRow}>
                                                        <TouchableOpacity
                                                            style={styles.secondaryBtn}
                                                            onPress={() => startEdit(off)}
                                                        >
                                                            <MaterialCommunityIcons
                                                                name="pencil-outline"
                                                                size={15}
                                                                color="#1E3A8A"
                                                            />
                                                            <Text style={styles.secondaryBtnText}>{t('Edit')}</Text>
                                                        </TouchableOpacity>

                                                        <TouchableOpacity
                                                            style={styles.secondaryBtn}
                                                            onPress={() =>
                                                                toggleMutation.mutate({ id, isActive: active })
                                                            }
                                                        >
                                                            <MaterialCommunityIcons
                                                                name={active ? 'pause-circle-outline' : 'play-circle-outline'}
                                                                size={15}
                                                                color="#1E3A8A"
                                                            />
                                                            <Text style={styles.secondaryBtnText}>
                                                                {active ? t('Deactivate') : t('Activate')}
                                                            </Text>
                                                        </TouchableOpacity>

                                                        <TouchableOpacity
                                                            style={styles.rejectBtn}
                                                            onPress={() => {
                                                                if (Platform.OS === 'web') {
                                                                    deleteMutation.mutate(id);
                                                                } else {
                                                                    Alert.alert(
                                                                        t('Remove Offering'),
                                                                        t('Are you sure you want to remove this service offering?'),
                                                                        [
                                                                            { text: t('Cancel') },
                                                                            {
                                                                                text: t('Remove'),
                                                                                style: 'destructive',
                                                                                onPress: () => deleteMutation.mutate(id),
                                                                            },
                                                                        ]
                                                                    );
                                                                }
                                                            }}
                                                        >
                                                            <MaterialCommunityIcons
                                                                name="delete-outline"
                                                                size={15}
                                                                color="#DC2626"
                                                            />
                                                            <Text style={styles.rejectBtnText}>{t('Remove')}</Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                ) : null}
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                        </View>
                    ) : null}

                    {isExternal ? (
                        <View style={styles.sectionCard}>
                            <View style={styles.sectionHeader}>
                                <View>
                                    <Text style={styles.sectionTitle}>{t('Verification Documents')}</Text>
                                    <Text style={styles.sectionSub}>
                                        {t('Visible ONLY to you and the Society President')}
                                    </Text>
                                </View>
                            </View>

                            {documents.map((d, idx) => (
                                <View key={d.id || d._id || idx} style={styles.docItem}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.docTitle}>{d.title}</Text>
                                        <Text style={styles.docSub}>{d.docType}</Text>
                                    </View>
                                    <View
                                        style={[
                                            styles.statusPill,
                                            { backgroundColor: d.status === 'APPROVED' ? '#DCFCE7' : '#FEF3C7' },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.statusPillText,
                                                { color: d.status === 'APPROVED' ? '#15803D' : '#B45309' },
                                            ]}
                                        >
                                            {t(d.status)}
                                        </Text>
                                    </View>
                                </View>
                            ))}

                            <View style={styles.formGroup}>
                                <Text style={styles.fieldLabel}>{t('Document Title')}</Text>
                                <View style={styles.inputBox}>
                                    <RNTextInput
                                        value={docTitle}
                                        onChangeText={setDocTitle}
                                        style={styles.textField}
                                    />
                                </View>
                            </View>
                            <View style={styles.formGroup}>
                                <Text style={styles.fieldLabel}>{t('Document Type')}</Text>
                                <View style={styles.inputBox}>
                                    <RNTextInput
                                        value={docType}
                                        onChangeText={setDocType}
                                        style={styles.textField}
                                    />
                                </View>
                            </View>
                            <View style={styles.formGroup}>
                                <Text style={styles.fieldLabel}>{t('Document Expiry Date (YYYY-MM-DD)')}</Text>
                                <View style={styles.inputBox}>
                                    <RNTextInput
                                        value={docExpiryDate}
                                        onChangeText={setDocExpiryDate}
                                        style={styles.textField}
                                    />
                                </View>
                            </View>
                            <TouchableOpacity
                                style={[styles.acceptBtn, { paddingVertical: 12, justifyContent: 'center' }]}
                                disabled={uploadDocMutation.isPending}
                                onPress={() => uploadDocMutation.mutate()}
                            >
                                <MaterialCommunityIcons name="file-upload-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.acceptBtnText}>{t('Submit Document for Verification')}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}
                </View>
            </ScrollView>

            <Modal
                visible={!!rejectModalId}
                transparent
                animationType="fade"
                onRequestClose={() => setRejectModalId(null)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{t('Reject Booking Request')}</Text>
                            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setRejectModalId(null)}>
                                <MaterialCommunityIcons name="close" size={18} color="#475569" />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.formGroup}>
                            <Text style={styles.fieldLabel}>{t('Reason (Optional)')}</Text>
                            <View style={[styles.inputBox, styles.inputBoxMultiline]}>
                                <RNTextInput
                                    value={rejectReason}
                                    onChangeText={setRejectReason}
                                    multiline
                                    numberOfLines={3}
                                    placeholder={t('e.g. Unavailable for this time slot')}
                                    placeholderTextColor="#94A3B8"
                                    style={[styles.textField, styles.textArea]}
                                />
                            </View>
                        </View>
                        <View style={styles.modalActions}>
                            <TouchableOpacity style={styles.cancelEditBtn} onPress={() => setRejectModalId(null)}>
                                <Text style={styles.cancelEditText}>{t('Cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.confirmRejectBtn, rejectMutation.isPending && { opacity: 0.7 }]}
                                disabled={rejectMutation.isPending}
                                onPress={() =>
                                    rejectMutation.mutate({
                                        requestId: rejectModalId,
                                        reason: rejectReason.trim() || 'Unavailable',
                                    })
                                }
                            >
                                <Text style={styles.confirmRejectText}>{t('Confirm Reject')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },

    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 20,
        gap: 14,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 4,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    heroIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 1 },
    heroTitle: { fontSize: 23, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 2 },
    statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statBox: {
        flex: 1,
        minWidth: 110,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    statValue: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    statLabel: { fontSize: 12, fontWeight: '600', color: '#DBEAFE', marginTop: 2 },

    tabBar: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 5,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    tabItem: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingVertical: 10,
        borderRadius: 10,
    },
    tabItemActive: { backgroundColor: '#1E3A8A' },
    tabItemText: { fontSize: 13, fontWeight: '800', color: '#475569' },
    tabItemTextActive: { color: '#FFFFFF' },

    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    bannerSuccess: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
    bannerError: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
    bannerText: { fontSize: 13, fontWeight: '700', flex: 1 },

    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    sectionTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    sectionSub: { fontSize: 13, color: '#64748B', marginTop: 2 },

    emptyBox: { alignItems: 'center', paddingVertical: 28, gap: 8 },
    emptyTitle: { fontSize: 14, fontWeight: '600', color: '#64748B', textAlign: 'center' },

    requestCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        padding: 15,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    requestTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatarCircle: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#1E3A8A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
    nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    seekerName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    flatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#E2E8F0',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
    },
    flatPillText: { fontSize: 11, fontWeight: '700', color: '#334155' },
    serviceTag: { fontSize: 12, fontWeight: '700', color: '#1D4ED8', marginTop: 2 },
    statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusPillText: { fontSize: 11, fontWeight: '800' },

    metaStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    metaText: { fontSize: 12, fontWeight: '600', color: '#475569' },

    descBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    descText: { fontSize: 13, color: '#334155', lineHeight: 18 },

    actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
    chatBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
    },
    chatBtnText: { fontSize: 13, fontWeight: '700', color: '#1D4ED8' },
    acceptBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#15803D',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
    },
    acceptBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
    rejectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#FCA5A5',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
    },
    rejectBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },

    secondaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    secondaryBtnText: { fontSize: 12, fontWeight: '700', color: '#1E3A8A' },

    addNewBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#1E3A8A',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    addNewText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
    closeFormBtn: {
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 9,
    },
    closeFormText: { fontSize: 12, fontWeight: '700', color: '#475569' },

    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
    formGroup: { gap: 6 },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 12,
        minHeight: 44,
    },
    inputBoxMultiline: { alignItems: 'flex-start', paddingVertical: 10 },
    textField: { flex: 1, fontSize: 14, color: '#0F172A', paddingVertical: 8 },
    textArea: { minHeight: 72, textAlignVertical: 'top' },
    currencyPrefix: { fontSize: 15, fontWeight: '800', color: '#15803D' },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catPill: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    catPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    catPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    catPillTextActive: { color: '#FFFFFF' },
    input: { backgroundColor: '#FFFFFF' },
    twoColRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    saveBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1E3A8A',
        paddingVertical: 13,
        borderRadius: 12,
    },
    saveBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
    cancelEditBtn: {
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelEditText: { fontSize: 13, fontWeight: '700', color: '#475569' },

    docItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    docTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    docSub: { fontSize: 12, color: '#64748B' },

    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        padding: 20,
    },
    modalCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 20,
        maxWidth: 460,
        width: '100%',
        alignSelf: 'center',
        gap: 12,
    },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    modalCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
    confirmRejectBtn: {
        backgroundColor: '#DC2626',
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
    },
    confirmRejectText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
