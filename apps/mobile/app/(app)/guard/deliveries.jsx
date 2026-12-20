import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { Text, Button, ActivityIndicator, TextInput, Portal, Modal } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { listGroupOrders } from '../../../src/services/group-orders';
import {
    getDeliveryManifest,
    acceptGateManifest,
    getGatePickups,
    verifyDeliveryQr,
    requestOtpFallback,
    verifyOtpFallback,
} from '../../../src/services/delivery';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '../../../src/i18n/index';

const INITIAL_DEMO_ORDERS = [
    {
        _id: 'demo-order-rice',
        productName: 'Organic Sona Masoori Rice (25kg Bag)',
        status: 'DISPATCHED',
    },
    {
        _id: 'demo-order-oranges',
        productName: 'Nagpur Sweet Oranges (10kg Crate)',
        status: 'DELIVERING',
    },
    {
        _id: 'demo-order-detergent',
        productName: 'Eco Laundry Liquid Detergent (5L Can)',
        status: 'DISPATCHED',
    },
];

const INITIAL_DEMO_MANIFESTS = {
    'demo-order-rice': {
        storageLocation: 'Main Gate Store Room • Bay A-1 (Green Harvest Wholesale)',
        status: 'DISPATCHED',
        totalPackagesDeclared: 7,
        totalPackagesReceived: undefined,
    },
    'demo-order-oranges': {
        storageLocation: 'Gatehouse Cold Rack • Section B (Vidarbha Farms)',
        status: 'ACCEPTED_AT_GATE',
        totalPackagesDeclared: 8,
        totalPackagesReceived: 8,
    },
    'demo-order-detergent': {
        storageLocation: 'Security Desk Parcel Shelf 2 (CleanHome Supply)',
        status: 'DISPATCHED',
        totalPackagesDeclared: 4,
        totalPackagesReceived: undefined,
    },
};

const INITIAL_DEMO_PICKUPS = {
    'demo-order-rice': [
        {
            _id: 'demo-p-1',
            flatId: 'demo-flat-a102',
            flatLabel: 'A-102',
            residentName: 'Suresh Kumar',
            status: 'GENERATED',
            qrToken: 'DEMO-QR-A102-RICE',
            items: [{ productName: 'Organic Sona Masoori Rice', quantity: 3, unit: '25kg Bag' }],
        },
        {
            _id: 'demo-p-2',
            flatId: 'demo-flat-b202',
            flatLabel: 'B-202',
            residentName: 'Priya Sharma',
            status: 'GENERATED',
            qrToken: 'DEMO-QR-B202-RICE',
            items: [{ productName: 'Organic Sona Masoori Rice', quantity: 2, unit: '25kg Bag' }],
        },
        {
            _id: 'demo-p-3',
            flatId: 'demo-flat-c104',
            flatLabel: 'C-104',
            residentName: 'Ramesh Nair',
            status: 'DELIVERED',
            qrToken: 'DEMO-QR-C104-RICE',
            items: [{ productName: 'Organic Sona Masoori Rice', quantity: 2, unit: '25kg Bag' }],
        },
    ],
    'demo-order-oranges': [
        {
            _id: 'demo-p-4',
            flatId: 'demo-flat-a102-o',
            flatLabel: 'A-102',
            residentName: 'Suresh Kumar',
            status: 'GENERATED',
            qrToken: 'DEMO-QR-A102-ORG',
            items: [{ productName: 'Nagpur Sweet Oranges', quantity: 5, unit: '10kg Crate' }],
        },
        {
            _id: 'demo-p-5',
            flatId: 'demo-flat-b101-o',
            flatLabel: 'B-101',
            residentName: 'Ananya Verma',
            status: 'DELIVERED',
            qrToken: 'DEMO-QR-B101-ORG',
            items: [{ productName: 'Nagpur Sweet Oranges', quantity: 3, unit: '10kg Crate' }],
        },
    ],
    'demo-order-detergent': [
        {
            _id: 'demo-p-6',
            flatId: 'demo-flat-a204-d',
            flatLabel: 'A-204',
            residentName: 'Karthik Reddy',
            status: 'GENERATED',
            qrToken: 'DEMO-QR-A204-DET',
            items: [{ productName: 'Eco Laundry Liquid Detergent', quantity: 2, unit: '5L Can' }],
        },
        {
            _id: 'demo-p-7',
            flatId: 'demo-flat-b302-d',
            flatLabel: 'B-302',
            residentName: 'Meera Iyer',
            status: 'GENERATED',
            qrToken: 'DEMO-QR-B302-DET',
            items: [{ productName: 'Eco Laundry Liquid Detergent', quantity: 2, unit: '5L Can' }],
        },
    ],
};

export default function GuardDeliveriesScreen() {
    const { t, i18n } = useTranslation();
    const translateKnown = (val) => (val && i18n.exists(val) ? t(val) : val);
    const queryClient = useQueryClient();

    const [selectedOrderId, setSelectedOrderId] = useState(null);
    const [otpModalVisible, setOtpModalVisible] = useState(false);
    const [otpFlatId, setOtpFlatId] = useState('');
    const [otpFlatLabel, setOtpFlatLabel] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [otpReason, setOtpReason] = useState('');
    const [otpReasonTouched, setOtpReasonTouched] = useState(false);
    const effectiveOtpReason = otpReasonTouched ? otpReason : t('Camera scan failed');
    const [acceptModalVisible, setAcceptModalVisible] = useState(false);
    const [receivedPackages, setReceivedPackages] = useState('10');
    const [feedback, setFeedback] = useState({ type: '', text: '' });
    const [demoOrders, setDemoOrders] = useState(INITIAL_DEMO_ORDERS);
    const [demoManifests, setDemoManifests] = useState(INITIAL_DEMO_MANIFESTS);
    const [demoPickups, setDemoPickups] = useState(INITIAL_DEMO_PICKUPS);

    const { data: ordersData, isLoading: isOrdersLoading, refetch: refetchOrders } = useQuery({
        queryKey: ['group-orders-deliveries'],
        queryFn: () => listGroupOrders({ limit: 50 }),
    });

    const liveOrders = (ordersData?.orders ?? []).filter((o) =>
        ['DISPATCHED', 'DELIVERING', 'DELIVERED', 'COMPLETED'].includes(o.status)
    );
    const isDemoMode = liveOrders.length === 0;
    const activeOrders = isDemoMode ? demoOrders : liveOrders;
    const activeOrderId = (selectedOrderId && activeOrders.some((o) => o._id === selectedOrderId))
        ? selectedOrderId
        : activeOrders[0]?._id;

    const { data: manifestData } = useQuery({
        queryKey: ['delivery-manifest', activeOrderId],
        queryFn: () => getDeliveryManifest(activeOrderId),
        enabled: !!activeOrderId && !isDemoMode,
    });

    const {
        data: pickupsData,
        isLoading: isPickupsLoading,
        refetch: refetchPickups,
    } = useQuery({
        queryKey: ['gate-pickups', activeOrderId],
        queryFn: () => getGatePickups(activeOrderId),
        enabled: !!activeOrderId && !isDemoMode,
    });

    const acceptMutation = useMutation({
        mutationFn: () => {
            if (isDemoMode) {
                return Promise.resolve({ demo: true });
            }
            return acceptGateManifest(activeOrderId, {
                packagesReceived: parseInt(receivedPackages, 10) || 1,
            });
        },
        onSuccess: () => {
            const countNum = parseInt(receivedPackages, 10) || 1;
            setAcceptModalVisible(false);
            if (isDemoMode) {
                setDemoManifests((prev) => ({
                    ...prev,
                    [activeOrderId]: {
                        ...prev[activeOrderId],
                        status: 'ACCEPTED_AT_GATE',
                        totalPackagesReceived: countNum,
                    },
                }));
                setDemoOrders((prev) =>
                    prev.map((o) => (o._id === activeOrderId ? { ...o, status: 'DELIVERING' } : o))
                );
            } else {
                queryClient.invalidateQueries({ queryKey: ['delivery-manifest', activeOrderId] });
                queryClient.invalidateQueries({ queryKey: ['gate-pickups', activeOrderId] });
                queryClient.invalidateQueries({ queryKey: ['group-orders-deliveries'] });
            }
            const msg = t('Packages marked as received at gate.');
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Manifest Accepted'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message ?? err.message ?? t('Failed to accept manifest');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const verifyQrMutation = useMutation({
        mutationFn: (qrToken) => {
            if (isDemoMode) {
                return Promise.resolve({ qrToken });
            }
            return verifyDeliveryQr(activeOrderId, qrToken);
        },
        onSuccess: (_res, qrToken) => {
            if (isDemoMode) {
                setDemoPickups((prev) => ({
                    ...prev,
                    [activeOrderId]: (prev[activeOrderId] || []).map((p) =>
                        p.qrToken === qrToken ? { ...p, status: 'DELIVERED' } : p
                    ),
                }));
            } else {
                queryClient.invalidateQueries({ queryKey: ['gate-pickups', activeOrderId] });
                queryClient.invalidateQueries({ queryKey: ['delivery-manifest', activeOrderId] });
            }
            const msg = t('Resident pickup marked SUCCESSFUL.');
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Delivery Verified'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message ?? err.message ?? t('QR verification failed');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const requestOtpMutation = useMutation({
        mutationFn: (flatId) => {
            if (isDemoMode) {
                return Promise.resolve({ demoOtp: '482910', flatId });
            }
            return requestOtpFallback(activeOrderId, flatId);
        },
        onSuccess: (res) => {
            setOtpCode(res.demoOtp);
            const msg = `${t('Verification OTP for resident:')} ${res.demoOtp}`;
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('OTP Sent'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message ?? err.message ?? t('Failed to request OTP');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const verifyOtpMutation = useMutation({
        mutationFn: () => {
            if (isDemoMode) {
                return Promise.resolve({ demo: true });
            }
            return verifyOtpFallback(activeOrderId, {
                flatId: otpFlatId,
                otp: otpCode,
                overrideReason: effectiveOtpReason,
            });
        },
        onSuccess: () => {
            setOtpModalVisible(false);
            if (isDemoMode) {
                setDemoPickups((prev) => ({
                    ...prev,
                    [activeOrderId]: (prev[activeOrderId] || []).map((p) =>
                        p.flatId === otpFlatId ? { ...p, status: 'DELIVERED' } : p
                    ),
                }));
            } else {
                queryClient.invalidateQueries({ queryKey: ['gate-pickups', activeOrderId] });
                queryClient.invalidateQueries({ queryKey: ['delivery-manifest', activeOrderId] });
            }
            const msg = t('Delivery verified via OTP override.');
            setFeedback({ type: 'success', text: msg });
            Alert.alert(t('Success'), msg);
        },
        onError: (err) => {
            const msg = err.response?.data?.message ?? err.message ?? t('OTP verification failed');
            setFeedback({ type: 'error', text: msg });
            Alert.alert(t('Error'), msg);
        },
    });

    const manifest = isDemoMode ? demoManifests[activeOrderId] : manifestData?.manifest;
    const pickups = isDemoMode ? (demoPickups[activeOrderId] ?? []) : (pickupsData?.pickups ?? []);
    const selectedOrder = activeOrders.find((o) => o._id === activeOrderId);
    const deliveredCount = pickups.filter((p) => p.status === 'DELIVERED').length;

    if (isOrdersLoading) {
        return (
            <SafeAreaView style={styles.center}>
                <ActivityIndicator size="large" color="#2563EB" />
                <Text style={styles.loadingText}>{t('Loading deliveries...')}</Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.innerWrap}>
                    <View style={styles.heroCard}>
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroIconBox}>
                                <MaterialCommunityIcons name="truck-delivery-outline" size={26} color="#FFFFFF" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.heroEyebrow}>
                                    {t('SECURITY DESK • BULK DELIVERIES')}
                                </Text>
                                <Text style={styles.heroTitle}>{t('Gate Deliveries')}</Text>
                                <Text style={styles.heroSub}>
                                    {t('Accept dispatched supplier consignments at the gate and verify resident pickups via QR or OTP.')}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.refreshBtn}
                                activeOpacity={0.85}
                                onPress={() => {
                                    refetchOrders();
                                    if (activeOrderId) refetchPickups();
                                }}
                            >
                                <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.kpiRow}>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{activeOrders.length}</Text>
                                <Text style={styles.kpiLbl}>{t('Active Orders')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{pickups.length}</Text>
                                <Text style={styles.kpiLbl}>{t('Resident Pickups')}</Text>
                            </View>
                            <View style={styles.kpiTile}>
                                <Text style={styles.kpiVal}>{deliveredCount}</Text>
                                <Text style={styles.kpiLbl}>{t('Completed')}</Text>
                            </View>
                        </View>
                    </View>

                    {isDemoMode ? (
                        <View style={styles.demoNoticeBanner}>
                            <MaterialCommunityIcons name="flask-outline" size={18} color="#1E40AF" />
                            <Text style={styles.demoNoticeText}>
                                {t('Prototype Examples Active: Sample bulk deliveries shown for demonstration until a live supplier order is dispatched.')}
                            </Text>
                            <TouchableOpacity
                                style={styles.demoResetBtn}
                                onPress={() => {
                                    setDemoOrders(INITIAL_DEMO_ORDERS);
                                    setDemoManifests(INITIAL_DEMO_MANIFESTS);
                                    setDemoPickups(INITIAL_DEMO_PICKUPS);
                                    setFeedback({ type: '', text: '' });
                                }}
                            >
                                <Text style={styles.demoResetText}>{t('Reset Demo')}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {feedback.text ? (
                        <View
                            style={[
                                styles.feedbackBanner,
                                feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                            ]}
                        >
                            <MaterialCommunityIcons
                                name={feedback.type === 'error' ? 'alert-circle-outline' : 'check-circle-outline'}
                                size={18}
                                color={feedback.type === 'error' ? '#DC2626' : '#16A34A'}
                            />
                            <Text
                                style={[
                                    styles.feedbackText,
                                    { color: feedback.type === 'error' ? '#B91C1C' : '#15803D' },
                                ]}
                            >
                                {feedback.text}
                            </Text>
                        </View>
                    ) : null}

                    {activeOrders.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <View style={styles.emptyIconCircle}>
                                <MaterialCommunityIcons name="package-variant" size={32} color="#2563EB" />
                            </View>
                            <Text style={styles.emptyTitle}>{t('No Active Gate Deliveries')}</Text>
                            <Text style={styles.emptySub}>
                                {t('There are no dispatched group buying deliveries at the society gate right now.')}
                            </Text>
                            <TouchableOpacity
                                style={styles.emptyRefreshBtn}
                                activeOpacity={0.85}
                                onPress={() => refetchOrders()}
                            >
                                <MaterialCommunityIcons name="refresh" size={16} color="#FFFFFF" />
                                <Text style={styles.emptyRefreshText}>{t('Check Again')}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <>
                            <View style={styles.ordersSelectorCard}>
                                <Text style={styles.sectionLabel}>{t('Active Dispatched Orders')}</Text>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.chipsRow}
                                >
                                    {activeOrders.map((o) => {
                                        const active = o._id === activeOrderId;
                                        return (
                                            <TouchableOpacity
                                                key={o._id}
                                                style={[styles.orderPill, active && styles.orderPillActive]}
                                                activeOpacity={0.85}
                                                onPress={() => setSelectedOrderId(o._id)}
                                            >
                                                <Text style={[styles.orderPillText, active && styles.orderPillTextActive]}>
                                                    {`${o.productName} (${translateKnown(o.status)})`}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>

                            {manifest ? (
                                <View style={styles.manifestCard}>
                                    <View style={styles.manifestHeader}>
                                        <View style={[styles.iconCircle, { backgroundColor: '#EFF6FF' }]}>
                                            <MaterialCommunityIcons
                                                name="clipboard-check-outline"
                                                size={21}
                                                color="#2563EB"
                                            />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.manifestTitle}>
                                                {`${t('Gate Manifest:')} ${selectedOrder?.productName || ''}`}
                                            </Text>
                                            <Text style={styles.manifestSub}>{manifest.storageLocation}</Text>
                                        </View>
                                        <View
                                            style={[
                                                styles.statusBadge,
                                                {
                                                    backgroundColor:
                                                        manifest.status === 'ACCEPTED_AT_GATE' ? '#DCFCE7' : '#FEF3C7',
                                                },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.statusBadgeText,
                                                    {
                                                        color:
                                                            manifest.status === 'ACCEPTED_AT_GATE'
                                                                ? '#166534'
                                                                : '#92400E',
                                                    },
                                                ]}
                                            >
                                                {translateKnown(manifest.status)}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.manifestGrid}>
                                        <View style={styles.manifestMetric}>
                                            <Text style={styles.metricLabel}>{t('Packages Declared')}</Text>
                                            <Text style={styles.metricVal}>
                                                {formatLocaleNumber(manifest.totalPackagesDeclared, i18n.language)}
                                            </Text>
                                        </View>
                                        {manifest.totalPackagesReceived !== undefined ? (
                                            <View style={styles.manifestMetric}>
                                                <Text style={styles.metricLabel}>{t('Packages Received')}</Text>
                                                <Text style={[styles.metricVal, { color: '#16A34A' }]}>
                                                    {formatLocaleNumber(manifest.totalPackagesReceived, i18n.language)}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>

                                    {manifest.status === 'DISPATCHED' ? (
                                        <TouchableOpacity
                                            style={styles.acceptBtn}
                                            activeOpacity={0.85}
                                            onPress={() => {
                                                setReceivedPackages(String(manifest.totalPackagesDeclared));
                                                setAcceptModalVisible(true);
                                            }}
                                        >
                                            <MaterialCommunityIcons name="package-check" size={18} color="#FFFFFF" />
                                            <Text style={styles.acceptBtnText}>{t('Accept Manifest at Gate')}</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>
                            ) : null}

                            <Text style={styles.sectionHeader}>
                                {`${t('Resident Pickups')} (${formatLocaleNumber(pickups.length, i18n.language)})`}
                            </Text>

                            {isPickupsLoading ? (
                                <View style={styles.emptyCard}>
                                    <ActivityIndicator size="small" color="#2563EB" />
                                    <Text style={styles.emptySub}>{t('Loading resident pickups...')}</Text>
                                </View>
                            ) : pickups.length === 0 ? (
                                <View style={styles.emptyCard}>
                                    <Text style={styles.emptySub}>{t('No flat delivery passes generated yet.')}</Text>
                                </View>
                            ) : (
                                <View style={styles.cardsGrid}>
                                    {pickups.map((p) => {
                                        const isDelivered = p.status === 'DELIVERED';
                                        return (
                                            <View
                                                key={p._id}
                                                style={[
                                                    styles.pickupCard,
                                                    { borderLeftColor: isDelivered ? '#16A34A' : '#F59E0B' },
                                                ]}
                                            >
                                                <View style={styles.pickupHeader}>
                                                    <View style={styles.flatPill}>
                                                        <MaterialCommunityIcons
                                                            name="home-outline"
                                                            size={14}
                                                            color="#2563EB"
                                                        />
                                                        <Text style={styles.flatText}>
                                                            {`${t('Flat')} ${p.flatLabel}`}
                                                        </Text>
                                                    </View>
                                                    <View
                                                        style={[
                                                            styles.statusBadge,
                                                            {
                                                                backgroundColor: isDelivered ? '#DCFCE7' : '#FEF3C7',
                                                            },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.statusBadgeText,
                                                                { color: isDelivered ? '#166534' : '#92400E' },
                                                            ]}
                                                        >
                                                            {translateKnown(p.status)}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <Text style={styles.residentName}>
                                                    {`${t('Resident:')} ${p.residentName}`}
                                                </Text>

                                                <View style={styles.itemsBox}>
                                                    {p.items?.map((it, idx) => (
                                                        <Text key={idx} style={styles.itemLine}>
                                                            • {it.productName}:{' '}
                                                            {formatLocaleNumber(it.quantity, i18n.language)}{' '}
                                                            {translateKnown(it.unit)}
                                                        </Text>
                                                    ))}
                                                </View>

                                                {!isDelivered ? (
                                                    <View style={styles.actionRow}>
                                                        <TouchableOpacity
                                                            style={styles.verifyBtn}
                                                            activeOpacity={0.85}
                                                            disabled={verifyQrMutation.isPending}
                                                            onPress={() => verifyQrMutation.mutate(p.qrToken)}
                                                        >
                                                            <MaterialCommunityIcons
                                                                name="qrcode-scan"
                                                                size={16}
                                                                color="#FFFFFF"
                                                            />
                                                            <Text style={styles.verifyBtnText}>{t('Verify QR')}</Text>
                                                        </TouchableOpacity>

                                                        <TouchableOpacity
                                                            style={styles.otpBtn}
                                                            activeOpacity={0.85}
                                                            onPress={() => {
                                                                setOtpFlatId(p.flatId);
                                                                setOtpFlatLabel(p.flatLabel);
                                                                setOtpReason('');
                                                                setOtpReasonTouched(false);
                                                                setOtpModalVisible(true);
                                                                requestOtpMutation.mutate(p.flatId);
                                                            }}
                                                        >
                                                            <MaterialCommunityIcons
                                                                name="message-lock-outline"
                                                                size={16}
                                                                color="#2563EB"
                                                            />
                                                            <Text style={styles.otpBtnText}>{t('OTP Fallback')}</Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                ) : null}
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                        </>
                    )}
                </View>
            </ScrollView>

            <Portal>
                <Modal
                    visible={acceptModalVisible}
                    onDismiss={() => setAcceptModalVisible(false)}
                    contentContainerStyle={styles.modalContent}
                >
                    <Text style={styles.modalTitle}>{t('Accept Consignment at Gate')}</Text>
                    <Text style={styles.modalSub}>
                        {t('Verify the package count handed over by the supplier delivery driver:')}
                    </Text>
                    <TextInput
                        label={t('Packages Count Received')}
                        value={receivedPackages}
                        onChangeText={setReceivedPackages}
                        keyboardType="number-pad"
                        mode="outlined"
                        style={{ marginBottom: 16, backgroundColor: '#F8FAFC' }}
                    />
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                        <Button mode="text" onPress={() => setAcceptModalVisible(false)}>
                            {t('Cancel')}
                        </Button>
                        <Button
                            mode="contained"
                            buttonColor="#2563EB"
                            loading={acceptMutation.isPending}
                            onPress={() => acceptMutation.mutate()}
                        >
                            {t('Confirm Received')}
                        </Button>
                    </View>
                </Modal>
            </Portal>

            <Portal>
                <Modal
                    visible={otpModalVisible}
                    onDismiss={() => setOtpModalVisible(false)}
                    contentContainerStyle={styles.modalContent}
                >
                    <Text style={styles.modalTitle}>
                        {`${t('OTP Override for Flat')} ${otpFlatLabel}`}
                    </Text>
                    <TextInput
                        label={t('6-Digit OTP')}
                        value={otpCode}
                        onChangeText={setOtpCode}
                        keyboardType="number-pad"
                        mode="outlined"
                        style={{ marginBottom: 12, backgroundColor: '#F8FAFC' }}
                    />
                    <TextInput
                        label={t('Override Reason')}
                        value={effectiveOtpReason}
                        onChangeText={(val) => {
                            setOtpReasonTouched(true);
                            setOtpReason(val);
                        }}
                        mode="outlined"
                        style={{ marginBottom: 16, backgroundColor: '#F8FAFC' }}
                    />
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                        <Button mode="text" onPress={() => setOtpModalVisible(false)}>
                            {t('Cancel')}
                        </Button>
                        <Button
                            mode="contained"
                            buttonColor="#2563EB"
                            loading={verifyOtpMutation.isPending}
                            onPress={() => verifyOtpMutation.mutate()}
                        >
                            {t('Confirm Pickup')}
                        </Button>
                    </View>
                </Modal>
            </Portal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F8FAFC' },
    loadingText: { marginTop: 10, color: '#64748B', fontSize: 13 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 20,
        padding: 20,
        gap: 16,
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    heroIconBox: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    demoNoticeBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    demoNoticeText: { flex: 1, minWidth: 200, fontSize: 12.5, fontWeight: '700', color: '#1E40AF', lineHeight: 17 },
    demoResetBtn: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#93C5FD',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    demoResetText: { fontSize: 11.5, fontWeight: '800', color: '#1E3A8A' },
    heroEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: '#BFDBFE', marginBottom: 3 },
    heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DBEAFE', marginTop: 3, lineHeight: 19 },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiTile: {
        flex: 1,
        minWidth: 130,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    kpiVal: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    kpiLbl: { fontSize: 11.5, fontWeight: '700', color: '#DBEAFE', marginTop: 2 },
    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
    },
    feedbackSuccess: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    feedbackError: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    feedbackText: { flex: 1, fontSize: 13, fontWeight: '700' },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingVertical: 40,
        paddingHorizontal: 20,
        alignItems: 'center',
        gap: 8,
    },
    emptyIconCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#DBEAFE',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13.5, color: '#64748B', textAlign: 'center', maxWidth: 420, lineHeight: 20 },
    emptyRefreshBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#1E3A8A',
        borderRadius: 999,
        paddingHorizontal: 18,
        paddingVertical: 10,
        marginTop: 8,
    },
    emptyRefreshText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
    ordersSelectorCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 10,
    },
    sectionLabel: { fontSize: 13, fontWeight: '800', color: '#334155' },
    chipsRow: { flexDirection: 'row', gap: 8 },
    orderPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    orderPillActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
    orderPillText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
    orderPillTextActive: { color: '#FFFFFF' },
    manifestCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 14,
    },
    manifestHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconCircle: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    manifestTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    manifestSub: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    manifestGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    manifestMetric: {
        flex: 1,
        minWidth: 160,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    metricLabel: { fontSize: 11.5, color: '#64748B', fontWeight: '700' },
    metricVal: { fontSize: 18, fontWeight: '900', color: '#0F172A', marginTop: 2 },
    acceptBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#2563EB',
        borderRadius: 12,
        paddingVertical: 13,
    },
    acceptBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    sectionHeader: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginTop: 2 },
    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    pickupCard: {
        flex: 1,
        minWidth: 250,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        padding: 16,
        gap: 10,
    },
    pickupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    flatPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    flatText: { fontSize: 12.5, fontWeight: '800', color: '#1D4ED8' },
    residentName: { fontSize: 14.5, fontWeight: '700', color: '#0F172A' },
    itemsBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        gap: 4,
    },
    itemLine: { fontSize: 12.5, color: '#334155', fontWeight: '600' },
    actionRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
    verifyBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#16A34A',
        borderRadius: 12,
        paddingVertical: 11,
    },
    verifyBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    otpBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 12,
        paddingVertical: 11,
    },
    otpBtnText: { color: '#2563EB', fontWeight: '700', fontSize: 13 },
    modalContent: {
        backgroundColor: '#FFFFFF',
        padding: 24,
        margin: 20,
        borderRadius: 18,
        maxWidth: 460,
        width: '100%',
        alignSelf: 'center',
    },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginBottom: 6 },
    modalSub: { fontSize: 13, color: '#64748B', marginBottom: 14, lineHeight: 19 },
});
