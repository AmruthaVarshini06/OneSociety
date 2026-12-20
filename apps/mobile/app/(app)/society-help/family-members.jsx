import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    RefreshControl,
    ActivityIndicator,
    Alert,
    Modal,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import { useAuthStore } from '../../../src/store/auth';
import { authService } from '../../../src/services/auth';
import { formatLocaleDate } from '../../../src/i18n';

export default function FamilyMembersScreen() {
    const { t, i18n } = useTranslation();
    const user = useAuthStore((s) => s.user);
    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [addModalOpen, setAddModalOpen] = useState(false);

    const [fullName, setFullName] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [phone, setPhone] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [busyId, setBusyId] = useState(null);

    const loadMembers = useCallback(async () => {
        try {
            const res = await authService.getSecondaryMembers();
            setMembers(res.members || []);
        }
        catch {
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadMembers();
        }, [loadMembers])
    );

    const resetForm = () => {
        setFullName('');
        setUsername('');
        setPassword('');
        setConfirmPassword('');
        setPhone('');
    };

    const handleCreateMember = async () => {
        if (fullName.trim().length < 2) {
            Alert.alert(t('Required'), t('Please enter the family member full name.'));
            return;
        }
        if (!/^[A-Za-z0-9._-]{3,50}$/.test(username.trim())) {
            Alert.alert(t('Invalid Username'), t('Username must be 3-50 characters (letters, numbers, ., _, -).'));
            return;
        }
        if (
            password.length < 8
            || !/[A-Z]/.test(password)
            || !/[a-z]/.test(password)
            || !/[0-9]/.test(password)
            || !/[^A-Za-z0-9]/.test(password)
        ) {
            Alert.alert(t('Weak Password'), t('Password must be 8+ characters with uppercase, lowercase, number, and special character.'));
            return;
        }
        if (password !== confirmPassword) {
            Alert.alert(t('Mismatch'), t('Password and Confirm Password do not match.'));
            return;
        }
        const cleanPhone = phone.trim().replace(/[\s()-]/g, '');
        if (cleanPhone && !/^\+?[0-9]{10,15}$/.test(cleanPhone)) {
            Alert.alert(t('Invalid Phone'), t('Enter a valid 10-15 digit mobile number or leave it blank.'));
            return;
        }

        try {
            setSubmitting(true);
            const res = await authService.createSecondaryMember({
                fullName: fullName.trim(),
                username: username.trim().toLowerCase(),
                password,
                confirmPassword,
                phone: cleanPhone || undefined,
            });
            setAddModalOpen(false);
            resetForm();
            const addedName = res.member?.fullName || fullName.trim();
            const addedUsername = res.member?.username || username.trim().toLowerCase();
            const addedFlat = res.member?.flatCode || user?.flatCode || '';
            Alert.alert(
                t('Family Member Added'),
                `${addedName} ${t('can now sign in under "Family / Staff" using username')} "${addedUsername}" ${t('to receive visitor approvals for Flat')} ${addedFlat}.`
            );
            loadMembers();
        }
        catch (err) {
            const msg = err.response?.data?.message || err.response?.data?.error || err.message;
            Alert.alert(t('Failed'), msg || t('Could not create family member account.'));
        }
        finally {
            setSubmitting(false);
        }
    };

    const handleToggleStatus = async (member) => {
        try {
            setBusyId(member.id);
            await authService.updateSecondaryMemberStatus(member.id, !member.isActive);
            loadMembers();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.message || t('Failed to update status.'));
        }
        finally {
            setBusyId(null);
        }
    };

    const handleRemoveMember = async (member) => {
        try {
            setBusyId(member.id);
            await authService.deleteSecondaryMember(member.id);
            loadMembers();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.message || t('Failed to remove family member.'));
        }
        finally {
            setBusyId(null);
        }
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                        setRefreshing(true);
                        loadMembers();
                    }}
                />
            }
        >
            <View style={styles.innerWrap}>
                <View style={styles.heroCard}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroEyebrow}>
                            {t('FLAT')} {user?.flatCode || user?.flatNumber || '-'} • {t('BACKUP APPROVERS')}
                        </Text>
                        <Text style={styles.heroTitle}>{t('Family Members & Secondary Accounts')}</Text>
                        <Text style={styles.heroSub}>
                            {t('Create independent logins for family members. If you do not respond within 2 minutes, visitor approvals automatically escalate to them.')}
                        </Text>
                    </View>

                    <TouchableOpacity style={styles.addBtn} onPress={() => setAddModalOpen(true)}>
                        <MaterialCommunityIcons name="account-plus" size={18} color="#1E3A8A" />
                        <Text style={styles.addBtnText}>{t('Add Family Member')}</Text>
                    </TouchableOpacity>
                </View>

                {loading ? (
                    <ActivityIndicator size="large" color="#1E3A8A" style={{ marginTop: 30 }} />
                ) : members.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <MaterialCommunityIcons name="account-group-outline" size={40} color="#94A3B8" />
                        <Text style={styles.emptyTitle}>{t('No secondary family members yet')}</Text>
                        <Text style={styles.emptySub}>
                            {t('Tap "Add Family Member" above to register a spouse, parent, or trusted family member for your flat.')}
                        </Text>
                    </View>
                ) : (
                    members.map((m) => (
                        <View key={m.id} style={styles.memberCard}>
                            <View style={styles.memberTop}>
                                <View style={styles.avatar}>
                                    <Text style={styles.avatarText}>
                                        {(m.fullName || m.username || 'F').charAt(0).toUpperCase()}
                                    </Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <TranslatedText style={styles.memberName}>{m.fullName}</TranslatedText>
                                    <Text style={styles.memberMeta}>
                                        @{m.username} • {t('Flat')} {m.flatCode || user?.flatCode}
                                    </Text>
                                    {m.phone ? <Text style={styles.memberPhone}>{m.phone}</Text> : null}
                                    <Text style={styles.memberDate}>
                                        {t('Added')}: {formatLocaleDate(m.createdAt, undefined, i18n.language)}
                                    </Text>
                                </View>
                                <View style={[styles.statusBadge, m.isActive ? styles.badgeActive : styles.badgeInactive]}>
                                    <Text style={[styles.statusText, { color: m.isActive ? '#15803D' : '#B91C1C' }]}>
                                        {m.isActive ? t('ACTIVE') : t('INACTIVE')}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.actionsRow}>
                                <TouchableOpacity
                                    style={styles.toggleStatusBtn}
                                    disabled={busyId === m.id}
                                    onPress={() => handleToggleStatus(m)}
                                >
                                    <MaterialCommunityIcons
                                        name={m.isActive ? 'account-off-outline' : 'account-check-outline'}
                                        size={16}
                                        color="#1E3A8A"
                                    />
                                    <Text style={styles.toggleStatusText}>
                                        {m.isActive ? t('Deactivate') : t('Activate')}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.deleteBtn}
                                    disabled={busyId === m.id}
                                    onPress={() => handleRemoveMember(m)}
                                >
                                    <MaterialCommunityIcons name="trash-can-outline" size={16} color="#DC2626" />
                                    <Text style={styles.deleteBtnText}>{t('Remove')}</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ))
                )}
            </View>

            <Modal visible={addModalOpen} transparent animationType="slide" onRequestClose={() => setAddModalOpen(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{t('Add Secondary Family Member')}</Text>
                            <TouchableOpacity onPress={() => setAddModalOpen(false)}>
                                <MaterialCommunityIcons name="close" size={24} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView contentContainerStyle={{ gap: 10 }}>
                            <View>
                                <Text style={styles.label}>{t('Family Member Full Name *')}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder={t('e.g. Kavya Kumar')}
                                    value={fullName}
                                    onChangeText={setFullName}
                                />
                            </View>

                            <View>
                                <Text style={styles.label}>{t('Username *')}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder={t('e.g. kavya.a102')}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    autoComplete="off"
                                    textContentType="none"
                                    value={username}
                                    onChangeText={setUsername}
                                />
                            </View>

                            <View>
                                <Text style={styles.label}>{t('Mobile Number (Optional)')}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder={t('10-digit mobile number')}
                                    keyboardType="phone-pad"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    value={phone}
                                    onChangeText={setPhone}
                                />
                            </View>

                            <View>
                                <Text style={styles.label}>{t('Password *')}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder={t('8+ chars, upper, lower, digit, symbol')}
                                    secureTextEntry
                                    autoComplete="new-password"
                                    textContentType="newPassword"
                                    value={password}
                                    onChangeText={setPassword}
                                />
                            </View>

                            <View>
                                <Text style={styles.label}>{t('Confirm Password *')}</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder={t('Re-enter password')}
                                    secureTextEntry
                                    autoComplete="new-password"
                                    textContentType="newPassword"
                                    value={confirmPassword}
                                    onChangeText={setConfirmPassword}
                                />
                            </View>

                            <TouchableOpacity
                                style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
                                onPress={handleCreateMember}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.submitBtnText}>{t('Create Secondary Member Account')}</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 12 },
    heroCard: {
        backgroundColor: '#1E3A8A',
        borderRadius: 18,
        padding: 18,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 12,
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#93C5FD', letterSpacing: 0.8 },
    heroTitle: { fontSize: 21, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
    heroSub: { fontSize: 12.5, color: '#DBEAFE', marginTop: 2, lineHeight: 18 },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 11,
    },
    addBtnText: { color: '#1E3A8A', fontWeight: '800', fontSize: 13 },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', maxWidth: 420 },
    memberCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    memberTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatar: {
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: '#1E3A8A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
    memberName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    memberMeta: { fontSize: 12.5, color: '#1E40AF', fontWeight: '600', marginTop: 2 },
    memberPhone: { fontSize: 12, color: '#475569', marginTop: 1 },
    memberDate: { fontSize: 11, color: '#64748B', marginTop: 2 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeActive: { backgroundColor: '#DCFCE7' },
    badgeInactive: { backgroundColor: '#FEE2E2' },
    statusText: { fontSize: 11, fontWeight: '800' },
    actionsRow: { flexDirection: 'row', gap: 10 },
    toggleStatusBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingVertical: 9,
        borderRadius: 10,
    },
    toggleStatusText: { fontSize: 13, fontWeight: '700', color: '#1E3A8A' },
    deleteBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
    },
    deleteBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 16 },
    modalCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18, maxWidth: 480, width: '100%', alignSelf: 'center', maxHeight: '90%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    label: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 4 },
    input: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: '#0F172A',
    },
    submitBtn: {
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        marginTop: 8,
    },
    submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
