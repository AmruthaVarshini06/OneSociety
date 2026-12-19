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
            Alert.alert('Error', err.response?.data?.error || 'Failed to load sharing board.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [search]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const handleListItem = async () => {
        const nameErr = validateTextField(itemName, { required: true, label: 'Item name', min: 2, max: 120 });
        if (nameErr) {
            Alert.alert('Validation Error', nameErr);
            return;
        }
        const catErr = validateTextField(itemCategory, { required: true, label: 'Category', min: 2, max: 60 });
        if (catErr) {
            Alert.alert('Validation Error', catErr);
            return;
        }
        const fromErr = validateDateStringField(availFrom, { required: false, label: 'Available from date' });
        if (fromErr) {
            Alert.alert('Validation Error', fromErr);
            return;
        }
        const untilErr = validateDateStringField(availUntil, { required: false, label: 'Available until date' });
        if (untilErr) {
            Alert.alert('Validation Error', untilErr);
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
            Alert.alert('Item Listed!', 'Your item is now live on the Item Sharing Board.');
            setItemName('');
            setItemDesc('');
            setItemPhotoUrl('');
            setAvailFrom('');
            setAvailUntil('');
            setTab('browse');
            loadAll();
        } catch (err) {
            const { message } = extractApiError(err, 'Failed to list item.');
            Alert.alert('Error', message);
        } finally {
            setSubmittingItem(false);
        }
    };

    const handleRequestBorrow = async () => {
        if (!borrowTarget)
            return;
        const startErr = validateDateStringField(startDate, { required: true, label: 'Start date' });
        if (startErr) {
            Alert.alert('Validation Error', startErr);
            return;
        }
        const retErr = validateDateStringField(returnDate, { required: true, label: 'Expected return date' });
        if (retErr) {
            Alert.alert('Validation Error', retErr);
            return;
        }
        if (returnDate.trim() < startDate.trim()) {
            Alert.alert('Validation Error', 'Expected return date must be on or after the start date.');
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
            Alert.alert('Request Sent!', `Your request to borrow "${borrowTarget.name}" has been sent to the owner.`);
            setTab('mine');
            loadAll();
        } catch (err) {
            const { message } = extractApiError(err, 'Failed to send request.');
            Alert.alert('Could Not Request', message);
        } finally {
            setSubmittingReq(false);
        }
    };

    const handleRespond = async (requestId, decision) => {
        try {
            await respondToBorrowRequest(requestId, decision);
            Alert.alert(decision === 'APPROVE' ? 'Approved!' : 'Rejected', `Borrow request ${decision.toLowerCase()}d.`);
            loadAll();
        } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'Action failed.');
        }
    };

    const handleConfirmReturn = async (requestId) => {
        try {
            await confirmBorrowItemReturned(requestId, 'Returned in good condition');
            Alert.alert('Return Confirmed', 'Item return recorded successfully.');
            loadAll();
        } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'Could not confirm return.');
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
                    <Text style={styles.heroTitle}>Item Sharing Board</Text>
                    <Text style={styles.heroSub}>Borrow & lend household items free within your society • Auto 1-day-before return reminders</Text>
                </View>

                <SegmentedButtons
                    value={tab}
                    onValueChange={setTab}
                    buttons={[
                        { value: 'browse', label: `Browse (${items.length})` },
                        { value: 'list', label: 'List Item' },
                        { value: 'mine', label: `My Board (${(summary.pendingApprovalsCount || 0) + (summary.borrowedCount || 0)})` },
                    ]}
                    style={{ marginVertical: 6 }}
                />

                {loading ? (
                    <ActivityIndicator size="large" color="#16A34A" style={{ marginTop: 32 }} />
                ) : tab === 'browse' ? (
                    <View style={{ gap: 10 }}>
                        <TextInput
                            placeholder="Search drill, ladder, projector..."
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
                                    <Text style={{ color: '#64748B' }}>No items shared yet. List the first item!</Text>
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
                                            <Text style={styles.itemTitle}>{item.name}</Text>
                                            <Chip compact style={{ backgroundColor: item.isAvailable ? '#DCFCE7' : '#FEE2E2' }}>
                                                {item.isAvailable ? 'Available' : 'Unavailable'}
                                            </Chip>
                                        </View>
                                        <Text style={styles.itemMeta}>
                                            {item.category} • Owner: {item.ownerName} (Flat {item.flatNumber})
                                        </Text>
                                        {item.description ? <Text style={styles.itemDesc}>{item.description}</Text> : null}
                                        {(item.availableFrom || item.availableUntil) && (
                                            <Text style={styles.itemDates}>
                                                Window: {item.availableFrom || 'Now'} → {item.availableUntil || 'Flexible'}
                                            </Text>
                                        )}
                                        <Button
                                            mode="contained"
                                            buttonColor="#16A34A"
                                            disabled={!item.isAvailable}
                                            onPress={() => setBorrowTarget(item)}
                                            style={{ marginTop: 4 }}
                                        >
                                            Request to Borrow
                                        </Button>
                                    </Card.Content>
                                </Card>
                            ))
                        )}
                    </View>
                ) : tab === 'list' ? (
                    <Card style={styles.card} mode="elevated">
                        <Card.Content style={{ gap: 10 }}>
                            <Text style={styles.sectionTitle}>Share a Household Item</Text>
                            <TextInput label="Item Name *" value={itemName} onChangeText={setItemName} mode="outlined" placeholder="e.g. Bosch Drill, Step Ladder" />
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>Item Category *</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                {ITEM_CATEGORIES.map((cat) => (
                                    <Chip key={cat} selected={itemCategory === cat} onPress={() => setItemCategory(cat)}>
                                        {cat}
                                    </Chip>
                                ))}
                            </View>
                            <TextInput label="Description" value={itemDesc} onChangeText={setItemDesc} mode="outlined" multiline numberOfLines={3} />
                            <TextInput label="Item Photograph URL (optional)" value={itemPhotoUrl} onChangeText={setItemPhotoUrl} mode="outlined" placeholder="https://..." />
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                <TextInput label="Available From (YYYY-MM-DD)" value={availFrom} onChangeText={setAvailFrom} mode="outlined" style={{ flex: 1 }} />
                                <TextInput label="Return By (YYYY-MM-DD)" value={availUntil} onChangeText={setAvailUntil} mode="outlined" style={{ flex: 1 }} />
                            </View>
                            <Button mode="contained" buttonColor="#16A34A" loading={submittingItem} onPress={handleListItem}>
                                Publish to Sharing Board
                            </Button>
                        </Card.Content>
                    </Card>
                ) : (
                    <View style={{ gap: 12 }}>
                        <View style={styles.kpiRow}>
                            <View style={[styles.kpiCard, { backgroundColor: '#EEF2FF' }]}>
                                <Text style={styles.kpiVal}>{summary.borrowedCount || 0}</Text>
                                <Text style={styles.kpiLabel}>Borrowed</Text>
                            </View>
                            <View style={[styles.kpiCard, { backgroundColor: '#DCFCE7' }]}>
                                <Text style={styles.kpiVal}>{summary.lentCount || 0}</Text>
                                <Text style={styles.kpiLabel}>Lent</Text>
                            </View>
                            <View style={[styles.kpiCard, { backgroundColor: '#FEF3C7' }]}>
                                <Text style={styles.kpiVal}>{summary.upcomingReturnsCount || 0}</Text>
                                <Text style={styles.kpiLabel}>Upcoming</Text>
                            </View>
                            <View style={[styles.kpiCard, { backgroundColor: '#FEE2E2' }]}>
                                <Text style={styles.kpiVal}>{summary.overdueCount || 0}</Text>
                                <Text style={styles.kpiLabel}>Overdue</Text>
                            </View>
                        </View>

                        {/* Pending Approvals */}
                        {(dashboard?.pendingOwnerActions || []).length > 0 && (
                            <Card style={styles.card} mode="elevated">
                                <Card.Content style={{ gap: 8 }}>
                                    <Text style={styles.sectionTitle}>Incoming Requests to Approve</Text>
                                    {dashboard.pendingOwnerActions.map((r) => (
                                        <View key={r.id} style={styles.subBox}>
                                            <Text style={styles.subTitle}>{r.itemName}</Text>
                                            <Text style={styles.subMeta}>Borrower: {r.borrowerName} ({r.borrowerFlatNumber})</Text>
                                            <Text style={styles.subMeta}>Dates: {r.startDate} → {r.expectedReturnDate}</Text>
                                            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                                                <Button mode="contained" buttonColor="#16A34A" compact onPress={() => handleRespond(r.id, 'APPROVE')}>Approve</Button>
                                                <Button mode="outlined" textColor="#DC2626" compact onPress={() => handleRespond(r.id, 'REJECT')}>Reject</Button>
                                            </View>
                                        </View>
                                    ))}
                                </Card.Content>
                            </Card>
                        )}

                        {/* Overdue Items */}
                        {(dashboard?.overdueItems || []).length > 0 && (
                            <Card style={[styles.card, { borderColor: '#FCA5A5', borderWidth: 1 }]} mode="elevated">
                                <Card.Content style={{ gap: 8 }}>
                                    <Text style={[styles.sectionTitle, { color: '#B91C1C' }]}>⚠️ Overdue Items</Text>
                                    {dashboard.overdueItems.map((r) => (
                                        <View key={r.id} style={[styles.subBox, { backgroundColor: '#FEF2F2' }]}>
                                            <Text style={styles.subTitle}>{r.itemName}</Text>
                                            <Text style={styles.subMeta}>Due: {r.expectedReturnDate} • {r.borrowerName} ↔ {r.ownerName}</Text>
                                        </View>
                                    ))}
                                </Card.Content>
                            </Card>
                        )}

                        {/* Upcoming Returns */}
                        <Card style={styles.card} mode="elevated">
                            <Card.Content style={{ gap: 8 }}>
                                <Text style={styles.sectionTitle}>⏰ Upcoming Returns ({dashboard?.upcomingReturns?.length || 0})</Text>
                                {(dashboard?.upcomingReturns || []).length === 0 ? (
                                    <Text style={styles.emptyText}>No returns due in the next 48 hours.</Text>
                                ) : dashboard.upcomingReturns.map((r) => (
                                    <View key={r.id} style={[styles.subBox, { backgroundColor: '#FFFBEB' }]}>
                                        <Text style={styles.subTitle}>{r.itemName} {r.isDueTomorrow ? '(Due Tomorrow!)' : ''}</Text>
                                        <Text style={styles.subMeta}>Return by: {r.expectedReturnDate}</Text>
                                    </View>
                                ))}
                            </Card.Content>
                        </Card>

                        {/* Borrowed Items */}
                        <Card style={styles.card} mode="elevated">
                            <Card.Content style={{ gap: 8 }}>
                                <Text style={styles.sectionTitle}>📦 Borrowed Items ({dashboard?.borrowedItems?.length || 0})</Text>
                                {(dashboard?.borrowedItems || []).length === 0 ? (
                                    <Text style={styles.emptyText}>You have not borrowed any items.</Text>
                                ) : dashboard.borrowedItems.map((r) => (
                                    <View key={r.id} style={styles.subBox}>
                                        <View style={styles.rowBetween}>
                                            <Text style={styles.subTitle}>{r.itemName}</Text>
                                            <Chip compact>{r.status}</Chip>
                                        </View>
                                        <Text style={styles.subMeta}>Owner: {r.ownerName} (Flat {r.ownerFlatNumber})</Text>
                                        <Text style={styles.subMeta}>Dates: {r.startDate} → Due {r.expectedReturnDate}</Text>
                                    </View>
                                ))}
                            </Card.Content>
                        </Card>

                        {/* Items I Have Lent */}
                        <Card style={styles.card} mode="elevated">
                            <Card.Content style={{ gap: 8 }}>
                                <Text style={styles.sectionTitle}>🤝 Items I Have Lent ({dashboard?.lentItems?.length || 0})</Text>
                                {(dashboard?.lentItems || []).length === 0 ? (
                                    <Text style={styles.emptyText}>No active or past lending records.</Text>
                                ) : dashboard.lentItems.map((r) => (
                                    <View key={r.id} style={styles.subBox}>
                                        <View style={styles.rowBetween}>
                                            <Text style={styles.subTitle}>{r.itemName}</Text>
                                            <Chip compact>{r.status}</Chip>
                                        </View>
                                        <Text style={styles.subMeta}>Borrower: {r.borrowerName} ({r.borrowerFlatNumber})</Text>
                                        <Text style={styles.subMeta}>Due Date: {r.expectedReturnDate}</Text>
                                        {r.status === 'APPROVED' && (
                                            <Button mode="contained" buttonColor="#0284C7" compact style={{ marginTop: 6 }} onPress={() => handleConfirmReturn(r.id)}>
                                                Confirm Item Returned
                                            </Button>
                                        )}
                                    </View>
                                ))}
                            </Card.Content>
                        </Card>

                        {/* Completed Returns */}
                        <Card style={styles.card} mode="elevated">
                            <Card.Content style={{ gap: 8 }}>
                                <Text style={styles.sectionTitle}>✅ Completed Returns ({dashboard?.completedReturns?.length || 0})</Text>
                                {(dashboard?.completedReturns || []).length === 0 ? (
                                    <Text style={styles.emptyText}>No completed returns yet.</Text>
                                ) : dashboard.completedReturns.map((r) => (
                                    <View key={r.id} style={[styles.subBox, { backgroundColor: '#F0FDF4' }]}>
                                        <Text style={styles.subTitle}>{r.itemName}</Text>
                                        <Text style={styles.subMeta}>Returned: {r.returnedAt ? new Date(r.returnedAt).toLocaleDateString('en-IN') : '-'}</Text>
                                    </View>
                                ))}
                            </Card.Content>
                        </Card>
                    </View>
                )}
            </ScrollView>

            <Portal>
                <Dialog visible={!!borrowTarget} onDismiss={() => setBorrowTarget(null)}>
                    <Dialog.Title>Request to Borrow</Dialog.Title>
                    <Dialog.Content style={{ gap: 8 }}>
                        <Text style={{ fontWeight: '700', color: '#0F172A' }}>{borrowTarget?.name}</Text>
                        <TextInput label="Borrowing Start Date (YYYY-MM-DD) *" value={startDate} onChangeText={setStartDate} mode="outlined" dense />
                        <TextInput label="Expected Return Date (YYYY-MM-DD) *" value={returnDate} onChangeText={setReturnDate} mode="outlined" dense />
                        <TextInput label="Purpose (optional)" value={purpose} onChangeText={setPurpose} mode="outlined" dense />
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={() => setBorrowTarget(null)}>Cancel</Button>
                        <Button mode="contained" buttonColor="#16A34A" loading={submittingReq} onPress={handleRequestBorrow}>
                            Send Request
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
