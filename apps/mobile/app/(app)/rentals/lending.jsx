import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    StyleSheet,
    ScrollView,
    RefreshControl,
    Image,
    Alert,
} from 'react-native';
import {
    Text,
    Card,
    Button,
    Chip,
    TextInput,
    SegmentedButtons,
    ActivityIndicator,
    Portal,
    Dialog,
    Divider,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
import {
    listLendingItems,
    createLendingItem,
    requestToBorrowItem,
    getMyLendingDashboard,
    respondToBorrowRequest,
    confirmBorrowItemReturned,
} from '../../../src/services/lending';
import {
    validateTextField,
    validateDateStringField,
    extractApiError,
} from '../../../src/utils/validation';

const ITEM_CATEGORIES = ['Tools', 'Electronics', 'Kitchen', 'Travel', 'Sports', 'Books', 'Other'];

export default function ItemLendingBoardScreen() {
    const { t } = useTranslation();
    const [tab, setTab] = useState('browse');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [items, setItems] = useState([]);
    const [dashboard, setDashboard] = useState(null);
    const [search, setSearch] = useState('');

    // New Item form
    const [itemName, setItemName] = useState('');
    const [itemCategory, setItemCategory] = useState('Tools');
    const [itemDesc, setItemDesc] = useState('');
    const [itemPhotoUrl, setItemPhotoUrl] = useState('');
    const [availFrom, setAvailFrom] = useState('');
    const [availUntil, setAvailUntil] = useState('');
    const [submittingItem, setSubmittingItem] = useState(false);

    // Borrow Request modal
    const [borrowTarget, setBorrowTarget] = useState(null);
    const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [returnDate, setReturnDate] = useState(() => new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));
    const [purpose, setPurpose] = useState('');
    const [submittingReq, setSubmittingReq] = useState(false);

    const loadAll = useCallback(async () => {
        try {
            const [iRes, dRes] = await Promise.all([
                listLendingItems({ search: search.trim() || undefined }),
                getMyLendingDashboard(),
            ]);
            setItems(iRes.data.items || []);
            setDashboard(dRes.data);
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to load sharing board.'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [search, t]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const handleListItem = async () => {
        const nameErr = validateTextField(itemName, { required: true, label: 'Item name', min: 2, max: 120 });
        if (nameErr) {
            Alert.alert(t('Validation Error'), nameErr);
            return;
        }
        const catErr = validateTextField(itemCategory, { required: true, label: 'Category', min: 2, max: 60 });
        if (catErr) {
            Alert.alert(t('Validation Error'), catErr);
            return;
        }
        const fromErr = validateDateStringField(availFrom, { required: false, label: 'Available from date' });
        if (fromErr) {
            Alert.alert(t('Validation Error'), fromErr);
            return;
        }
        const untilErr = validateDateStringField(availUntil, { required: false, label: 'Available until date' });
        if (untilErr) {
            Alert.alert(t('Validation Error'), untilErr);
            return;
        }
        setSubmittingItem(true);
        try {
            await createLendingItem({
                name: itemName.trim(),
                category: itemCategory,
                description: itemDesc.trim(),
                photoUrl: itemPhotoUrl.trim() || undefined,
                availableFrom: availFrom.trim() || undefined,
                availableUntil: availUntil.trim() || undefined,
                isAvailable: true,
            });
            Alert.alert(t('Item Listed!'), t('Your item is now live on the Item Sharing Board.'));
            setItemName('');
            setItemDesc('');
            setItemPhotoUrl('');
            setAvailFrom('');
            setAvailUntil('');
            setTab('browse');
            loadAll();
        } catch (err) {
            const { message } = extractApiError(err, t('Failed to list item.'));
            Alert.alert(t('Error'), message);
        } finally {
            setSubmittingItem(false);
        }
    };

    const handleRequestBorrow = async () => {
        if (!borrowTarget)
            return;
        const startErr = validateDateStringField(startDate, { required: true, label: 'Start date' });
        if (startErr) {
            Alert.alert(t('Validation Error'), startErr);
            return;
        }
        const retErr = validateDateStringField(returnDate, { required: true, label: 'Expected return date' });
        if (retErr) {
            Alert.alert(t('Validation Error'), retErr);
            return;
        }
        if (returnDate.trim() < startDate.trim()) {
            Alert.alert(t('Validation Error'), t('Expected return date must be on or after the start date.'));
            return;
        }
        setSubmittingReq(true);
        try {
            await requestToBorrowItem(borrowTarget.id, {
                startDate: startDate.trim(),
                expectedReturnDate: returnDate.trim(),
                purpose: purpose.trim(),
            });
            setBorrowTarget(null);
            setPurpose('');
            Alert.alert(t('Request Sent!'), t('Your request to borrow "{{name}}" has been sent to the owner.', { name: borrowTarget.name }));
            setTab('mine');
            loadAll();
        } catch (err) {
            const { message } = extractApiError(err, t('Failed to send request.'));
            Alert.alert(t('Could Not Request'), message);
        } finally {
            setSubmittingReq(false);
        }
    };

    const handleRespond = async (requestId, decision) => {
        try {
            await respondToBorrowRequest(requestId, decision);
            Alert.alert(
                decision === 'APPROVE' ? t('Approved!') : t('Rejected'),
                decision === 'APPROVE' ? t('Borrow request approved.') : t('Borrow request rejected.')
            );
            loadAll();
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Action failed.'));
        }
    };

    const handleConfirmReturn = async (requestId) => {
        try {
            await confirmBorrowItemReturned(requestId, 'Returned in good condition');
            Alert.alert(t('Return Confirmed'), t('Item return recorded successfully.'));
            loadAll();
        } catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Could not confirm return.'));
        }
    };

    const summary = dashboard?.summary || {};

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAll(); }} />}
            >
                <View style={styles.heroCard}>
                    <Text style={styles.heroTitle}>{t('Item Sharing Board')}</Text>
                    <Text style={styles.heroSub}>{t('Borrow & lend household items free within your society • Auto 1-day-before return reminders')}</Text>
                </View>

                <SegmentedButtons
                    value={tab}
                    onValueChange={setTab}
                    buttons={[
                        { value: 'browse', label: `${t('Browse')} (${items.length})` },
                        { value: 'list', label: t('List Item') },
                        { value: 'mine', label: `${t('My Board')} (${(summary.pendingApprovalsCount || 0) + (summary.borrowedCount || 0)})` },
                    ]}
                    style={{ marginVertical: 6 }}
                />

                {loading ? (
                    <ActivityIndicator size="large" color="#16A34A" style={{ marginTop: 32 }} />
                ) : tab === 'browse' ? (
                    <View style={{ gap: 10 }}>
                        <TextInput
                            placeholder={t('Search drill, ladder, projector...')}
                            value={search}
                            onChangeText={setSearch}
                            mode="outlined"
                            dense
                            left={<TextInput.Icon icon="magnify" />}
                            style={{ backgroundColor: '#FFFFFF' }}
                        />
                        {items.length === 0 ? (
                            <Card style={styles.card} mode="contained">
                                <Card.Content style={{ alignItems: 'center', paddingVertical: 24 }}>
                                    <Text style={{ color: '#64748B' }}>{t('No items shared yet. List the first item!')}</Text>
                                </Card.Content>
                            </Card>
                        ) : (
                            items.map((item) => (
                                <Card key={item.id} style={styles.card} mode="elevated">
                                    {item.photoUrl ? (
                                        <Image source={{ uri: item.photoUrl }} style={styles.itemPhoto} resizeMode="cover" />
                                    ) : null}
                                    <Card.Content style={{ gap: 6, paddingTop: 12 }}>
                                        <View style={styles.rowBetween}>
                                            <TranslatedText style={styles.itemTitle}>{item.name}</TranslatedText>
                                            <Chip compact style={{ backgroundColor: item.isAvailable ? '#DCFCE7' : '#FEE2E2' }}>
                                                {item.isAvailable ? t('Available') : t('Unavailable')}
                                            </Chip>
                                        </View>
                                        <Text style={styles.itemMeta}>
                                            {t(item.category)} • {t('Owner')}: <TranslatedText style={styles.itemMeta}>{item.ownerName}</TranslatedText> ({t('Flat')} {item.flatNumber})
                                        </Text>
                                        {item.description ? <TranslatedText style={styles.itemDesc}>{item.description}</TranslatedText> : null}
                                        {(item.availableFrom || item.availableUntil) && (
                                            <Text style={styles.itemDates}>
                                                {t('Window')}: {item.availableFrom || t('Now')} → {item.availableUntil || t('Flexible')}
                                            </Text>
                                        )}
                                        <Button
                                            mode="contained"
                                            buttonColor="#16A34A"
                                            disabled={!item.isAvailable}
                                            onPress={() => setBorrowTarget(item)}
                                            style={{ marginTop: 4 }}
                                        >
                                            {t('Request to Borrow')}
                                        </Button>
                                    </Card.Content>
                                </Card>
                            ))
                        )}
                    </View>
                ) : tab === 'list' ? (
                    <Card style={styles.card} mode="elevated">
                        <Card.Content style={{ gap: 10 }}>
                            <Text style={styles.sectionTitle}>{t('Share a Household Item')}</Text>
                            <TextInput label={t('Item Name *')} value={itemName} onChangeText={setItemName} mode="outlined" placeholder={t('e.g. Bosch Drill, Step Ladder')} />
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>{t('Item Category *')}</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                {ITEM_CATEGORIES.map((cat) => (
                                    <Chip key={cat} selected={itemCategory === cat} onPress={() => setItemCategory(cat)}>
                                        {t(cat)}
                                    </Chip>
                                ))}
                            </View>
                            <TextInput label={t('Description')} value={itemDesc} onChangeText={setItemDesc} mode="outlined" multiline numberOfLines={3} />
                            <TextInput label={t('Item Photograph URL (optional)')} value={itemPhotoUrl} onChangeText={setItemPhotoUrl} mode="outlined" placeholder="https://..." />
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                <TextInput label={t('Available From (YYYY-MM-DD)')} value={availFrom} onChangeText={setAvailFrom} mode="outlined" style={{ flex: 1 }} />
                                <TextInput label={t('Return By (YYYY-MM-DD)')} value={availUntil} onChangeText={setAvailUntil} mode="outlined" style={{ flex: 1 }} />
                            </View>
                            <Button mode="contained" buttonColor="#16A34A" loading={submittingItem} onPress={handleListItem}>
                                {t('Publish to Sharing Board')}
                            </Button>
                        </Card.Content>
                    </Card>
                ) : (
                    <View style={{ gap: 12 }}>
                        <View style={styles.kpiRow}>
                            <View style={[styles.kpiCard, { backgroundColor: '#EEF2FF' }]}>
                                <Text style={styles.kpiVal}>{summary.borrowedCount || 0}</Text>
                                <Text style={styles.kpiLabel}>{t('Borrowed')}</Text>
                            </View>
                            <View style={[styles.kpiCard, { backgroundColor: '#DCFCE7' }]}>
                                <Text style={styles.kpiVal}>{summary.lentCount || 0}</Text>
                                <Text style={styles.kpiLabel}>{t('Lent')}</Text>
                            </View>
                            <View style={[styles.kpiCard, { backgroundColor: '#FEF3C7' }]}>
                                <Text style={styles.kpiVal}>{summary.upcomingReturnsCount || 0}</Text>
                                <Text style={styles.kpiLabel}>{t('Upcoming')}</Text>
                            </View>
                            <View style={[styles.kpiCard, { backgroundColor: '#FEE2E2' }]}>
                                <Text style={styles.kpiVal}>{summary.overdueCount || 0}</Text>
                                <Text style={styles.kpiLabel}>{t('Overdue')}</Text>
                            </View>
                        </View>

                        {(dashboard?.pendingOwnerActions || []).length > 0 && (
                            <Card style={styles.card} mode="elevated">
                                <Card.Content style={{ gap: 8 }}>
                                    <Text style={styles.sectionTitle}>{t('Incoming Requests to Approve')}</Text>
                                    {dashboard.pendingOwnerActions.map((r) => (
                                        <View key={r.id} style={styles.subBox}>
                                            <TranslatedText style={styles.subTitle}>{r.itemName}</TranslatedText>
                                            <Text style={styles.subMeta}>
                                                {t('Borrower')}: <TranslatedText>{r.borrowerName}</TranslatedText> ({r.borrowerFlatNumber})
                                            </Text>
                                            <Text style={styles.subMeta}>{t('Dates')}: {r.startDate} → {r.expectedReturnDate}</Text>
                                            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                                                <Button mode="contained" buttonColor="#16A34A" compact onPress={() => handleRespond(r.id, 'APPROVE')}>{t('Approve')}</Button>
                                                <Button mode="outlined" textColor="#DC2626" compact onPress={() => handleRespond(r.id, 'REJECT')}>{t('Reject')}</Button>
                                            </View>
                                        </View>
                                    ))}
                                </Card.Content>
                            </Card>
                        )}

                        {(dashboard?.overdueItems || []).length > 0 && (
                            <Card style={[styles.card, { borderColor: '#FCA5A5', borderWidth: 1 }]} mode="elevated">
                                <Card.Content style={{ gap: 8 }}>
                                    <Text style={[styles.sectionTitle, { color: '#B91C1C' }]}>⚠️ {t('Overdue Items')}</Text>
                                    {dashboard.overdueItems.map((r) => (
                                        <View key={r.id} style={[styles.subBox, { backgroundColor: '#FEF2F2' }]}>
                                            <TranslatedText style={styles.subTitle}>{r.itemName}</TranslatedText>
                                            <Text style={styles.subMeta}>
                                                {t('Due')}: {r.expectedReturnDate} • <TranslatedText>{r.borrowerName}</TranslatedText> ↔ <TranslatedText>{r.ownerName}</TranslatedText>
                                            </Text>
                                        </View>
                                    ))}
                                </Card.Content>
                            </Card>
                        )}

                        <Card style={styles.card} mode="elevated">
                            <Card.Content style={{ gap: 8 }}>
                                <Text style={styles.sectionTitle}>⏰ {t('Upcoming Returns ({{count}})', { count: dashboard?.upcomingReturns?.length || 0 })}</Text>
                                {(dashboard?.upcomingReturns || []).length === 0 ? (
                                    <Text style={styles.emptyText}>{t('No returns due in the next 48 hours.')}</Text>
                                ) : dashboard.upcomingReturns.map((r) => (
                                    <View key={r.id} style={[styles.subBox, { backgroundColor: '#FFFBEB' }]}>
                                        <Text style={styles.subTitle}>
                                            <TranslatedText>{r.itemName}</TranslatedText> {r.isDueTomorrow ? `(${t('Due Tomorrow!')})` : ''}
                                        </Text>
                                        <Text style={styles.subMeta}>{t('Return by')}: {r.expectedReturnDate}</Text>
                                    </View>
                                ))}
                            </Card.Content>
                        </Card>

                        <Card style={styles.card} mode="elevated">
                            <Card.Content style={{ gap: 8 }}>
                                <Text style={styles.sectionTitle}>📦 {t('Borrowed Items ({{count}})', { count: dashboard?.borrowedItems?.length || 0 })}</Text>
                                {(dashboard?.borrowedItems || []).length === 0 ? (
                                    <Text style={styles.emptyText}>{t('You have not borrowed any items.')}</Text>
                                ) : dashboard.borrowedItems.map((r) => (
                                    <View key={r.id} style={styles.subBox}>
                                        <View style={styles.rowBetween}>
                                            <TranslatedText style={styles.subTitle}>{r.itemName}</TranslatedText>
                                            <Chip compact>{translateIfKnown(r.status, t(r.status))}</Chip>
                                        </View>
                                        <Text style={styles.subMeta}>
                                            {t('Owner')}: <TranslatedText>{r.ownerName}</TranslatedText> ({t('Flat {{flat}}', { flat: r.ownerFlatNumber })})
                                        </Text>
                                        <Text style={styles.subMeta}>{t('Dates')}: {r.startDate} → {t('Due')} {r.expectedReturnDate}</Text>
                                    </View>
                                ))}
                            </Card.Content>
                        </Card>

                        <Card style={styles.card} mode="elevated">
                            <Card.Content style={{ gap: 8 }}>
                                <Text style={styles.sectionTitle}>🤝 {t('Items I Have Lent ({{count}})', { count: dashboard?.lentItems?.length || 0 })}</Text>
                                {(dashboard?.lentItems || []).length === 0 ? (
                                    <Text style={styles.emptyText}>{t('No active or past lending records.')}</Text>
                                ) : dashboard.lentItems.map((r) => (
                                    <View key={r.id} style={styles.subBox}>
                                        <View style={styles.rowBetween}>
                                            <TranslatedText style={styles.subTitle}>{r.itemName}</TranslatedText>
                                            <Chip compact>{translateIfKnown(r.status, t(r.status))}</Chip>
                                        </View>
                                        <Text style={styles.subMeta}>
                                            {t('Borrower')}: <TranslatedText>{r.borrowerName}</TranslatedText> ({r.borrowerFlatNumber})
                                        </Text>
                                        <Text style={styles.subMeta}>{t('Due Date')}: {r.expectedReturnDate}</Text>
                                        {r.status === 'APPROVED' && (
                                            <Button mode="contained" buttonColor="#0284C7" compact style={{ marginTop: 6 }} onPress={() => handleConfirmReturn(r.id)}>
                                                {t('Confirm Item Returned')}
                                            </Button>
                                        )}
                                    </View>
                                ))}
                            </Card.Content>
                        </Card>

                        <Card style={styles.card} mode="elevated">
                            <Card.Content style={{ gap: 8 }}>
                                <Text style={styles.sectionTitle}>✅ {t('Completed Returns ({{count}})', { count: dashboard?.completedReturns?.length || 0 })}</Text>
                                {(dashboard?.completedReturns || []).length === 0 ? (
                                    <Text style={styles.emptyText}>{t('No completed returns yet.')}</Text>
                                ) : dashboard.completedReturns.map((r) => (
                                    <View key={r.id} style={[styles.subBox, { backgroundColor: '#F0FDF4' }]}>
                                        <TranslatedText style={styles.subTitle}>{r.itemName}</TranslatedText>
                                        <Text style={styles.subMeta}>{t('Returned')}: {r.returnedAt ? new Date(r.returnedAt).toLocaleDateString('en-IN') : '-'}</Text>
                                    </View>
                                ))}
                            </Card.Content>
                        </Card>
                    </View>
                )}
            </ScrollView>

            <Portal>
                <Dialog visible={!!borrowTarget} onDismiss={() => setBorrowTarget(null)}>
                    <Dialog.Title>{t('Request to Borrow')}</Dialog.Title>
                    <Dialog.Content style={{ gap: 8 }}>
                        <TranslatedText style={{ fontWeight: '700', color: '#0F172A' }}>{borrowTarget?.name}</TranslatedText>
                        <TextInput label={t('Borrowing Start Date (YYYY-MM-DD) *')} value={startDate} onChangeText={setStartDate} mode="outlined" dense />
                        <TextInput label={t('Expected Return Date (YYYY-MM-DD) *')} value={returnDate} onChangeText={setReturnDate} mode="outlined" dense />
                        <TextInput label={t('Purpose (optional)')} value={purpose} onChangeText={setPurpose} mode="outlined" dense />
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={() => setBorrowTarget(null)}>{t('Cancel')}</Button>
                        <Button mode="contained" buttonColor="#16A34A" loading={submittingReq} onPress={handleRequestBorrow}>
                            {t('Send Request')}
                        </Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 14, paddingBottom: 40, gap: 10 },
    heroCard: { backgroundColor: '#15803D', borderRadius: 16, padding: 16 },
    heroTitle: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
    heroSub: { fontSize: 12, color: '#DCFCE7', marginTop: 2 },
    card: { backgroundColor: '#FFFFFF', borderRadius: 12 },
    itemPhoto: { width: '100%', height: 160, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
    itemTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', flex: 1 },
    itemMeta: { fontSize: 12, color: '#475569', fontWeight: '600' },
    itemDesc: { fontSize: 13, color: '#334155' },
    itemDates: { fontSize: 12, color: '#0369A1', fontWeight: '600' },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    kpiRow: { flexDirection: 'row', gap: 8 },
    kpiCard: { flex: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
    kpiVal: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
    kpiLabel: { fontSize: 11, color: '#475569', fontWeight: '700' },
    subBox: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, gap: 2, borderWidth: 1, borderColor: '#E2E8F0' },
    subTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    subMeta: { fontSize: 12, color: '#475569' },
    emptyText: { fontSize: 12, color: '#94A3B8', fontStyle: 'italic' },
});
