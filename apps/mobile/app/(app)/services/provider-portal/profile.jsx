import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity, Image, Platform, Alert } from 'react-native';
import { Card, Text, Button, TextInput, Chip, Divider, HelperText } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getProvider, registerInternal, uploadDocument, getDocuments } from '../../../../src/services/service-hub-providers';
import { useAuthStore } from '../../../../src/store/auth';
import { useTranslation } from 'react-i18next';
const SKILL_CATEGORIES = [
    'Education & Tutoring',
    'Music & Dance',
    'Home Repair & Electrician',
    'Fitness & Wellness',
    'Beauty & Personal Care',
];
export default function ProviderProfileEditScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const [name, setName] = useState(user?.fullName || user?.username || '');
    const [phone, setPhone] = useState(user?.phone || '');
    const [category, setCategory] = useState('Education & Tutoring');
    const [monthlyRateRs, setMonthlyRateRs] = useState('3000');
    const [bio, setBio] = useState('');
    const [newUsername, setNewUsername] = useState('');
    const [experienceYears, setExperienceYears] = useState('2');
    const [docType, setDocType] = useState('GOVERNMENT_ID');
    const [docTitle, setDocTitle] = useState('Aadhaar / National ID');
    const [docFileUrl, setDocFileUrl] = useState('');
    const [docFileName, setDocFileName] = useState('');
    const [docExpiryDate, setDocExpiryDate] = useState('2028-12-31');
    const [statusBanner, setStatusBanner] = useState({ type: '', text: '' });
    const { data: existingProfile } = useQuery({
        queryKey: ['my-provider-profile', user?.userId],
        queryFn: async () => {
            if (!user?.userId)
                return null;
            try {
                const res = await getProvider(user.userId);
                return res.data;
            }
            catch {
                return null;
            }
        },
        enabled: !!user?.userId,
    });
    useEffect(() => {
        if (existingProfile) {
            if (existingProfile.name)
                setName(existingProfile.name);
            if (existingProfile.phone)
                setPhone(existingProfile.phone);
            if (existingProfile.category)
                setCategory(existingProfile.category);
            if (existingProfile.experienceYears)
                setExperienceYears(String(existingProfile.experienceYears));
            if (existingProfile.monthlyRatePaise)
                setMonthlyRateRs(String(Math.round(existingProfile.monthlyRatePaise / 100)));
        }
    }, [existingProfile]);
    const { data: documents = [], refetch: refetchDocs } = useQuery({
        queryKey: ['provider-documents', user?.userId],
        queryFn: async () => {
            if (!user)
                return [];
            try {
                const res = await getDocuments(user.userId);
                return Array.isArray(res.data) ? res.data : [];
            }
            catch {
                return [];
            }
        },
        enabled: !!user?.userId,
    });
    const saveProfileMutation = useMutation({
        mutationFn: async () => {
            if (!user)
                return;
            setStatusBanner({ type: '', text: '' });
            if (!name.trim()) {
                throw new Error(t('Please enter your display name.'));
            }
            const monthlyPaise = Math.round((parseFloat(monthlyRateRs) || 3000) * 100);
            return registerInternal({
                name: name.trim(),
                phone: phone.trim(),
                category,
                bio,
                experienceYears: parseInt(experienceYears, 10) || 2,
                monthlyRatePaise: monthlyPaise,
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['category-providers'] });
            queryClient.invalidateQueries({ queryKey: ['my-provider-profile'] });
            setStatusBanner({
                type: 'success',
                text: t('Your skill profile is saved and live in ServiceHub!'),
            });
        },
        onError: (err) => {
            setStatusBanner({
                type: 'error',
                text: err.response?.data?.message || err.response?.data?.error || err.message,
            });
        },
    });
    const pickProofFile = async () => {
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/*,application/pdf';
            input.onchange = (e) => {
                const file = e.target?.files?.[0];
                if (!file)
                    return;
                const reader = new FileReader();
                reader.onload = () => {
                    setDocFileUrl(String(reader.result || ''));
                    setDocFileName(file.name);
                };
                reader.readAsDataURL(file);
            };
            input.click();
            return;
        }
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
            Alert.alert(t('Permission Needed'), t('Please allow photo library access to upload ID proof.'));
            return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.7,
            base64: true,
        });
        if (!res.canceled && res.assets?.[0]) {
            const a = res.assets[0];
            setDocFileUrl(a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri);
            setDocFileName(a.fileName || 'proof.jpg');
        }
    };

    const uploadDocMutation = useMutation({
        mutationFn: async () => {
            if (!user)
                return;
            setStatusBanner({ type: '', text: '' });
            if (!docTitle.trim()) {
                throw new Error(t('Please enter a document title.'));
            }
            if (!docFileUrl) {
                throw new Error(t('Please choose an ID/certificate image or PDF first.'));
            }
            return uploadDocument(existingProfile?.id || user.userId, {
                docType,
                title: docTitle.trim(),
                fileUrl: docFileUrl,
                expiryDate: docExpiryDate ? new Date(docExpiryDate) : undefined,
            });
        },
        onSuccess: () => {
            setDocFileUrl('');
            setDocFileName('');
            refetchDocs();
            setStatusBanner({
                type: 'success',
                text: t('Document submitted for President verification.'),
            });
        },
        onError: (err) => {
            setStatusBanner({
                type: 'error',
                text: err.response?.data?.message || err.response?.data?.error || err.message,
            });
        },
    });
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.innerWrap}>
        {statusBanner.text ? (<View style={[styles.banner, statusBanner.type === 'success' ? styles.bannerSuccess : styles.bannerError]}>
            <MaterialCommunityIcons name={statusBanner.type === 'success' ? 'check-circle' : 'alert-circle'} size={18} color={statusBanner.type === 'success' ? '#15803D' : '#DC2626'}/>
            <Text style={[styles.bannerText, { color: statusBanner.type === 'success' ? '#15803D' : '#991B1B' }]}>
              {statusBanner.text}
            </Text>
          </View>) : null}

        <Card style={styles.card} mode="elevated">
          <Card.Title title={t('Edit Provider Profile')} subtitle={t('Public info visible to apartment seekers')}/>
          <Card.Content style={{ gap: 12 }}>
            <TextInput label={t('Full Name / Display Name')} value={name} onChangeText={setName} mode="outlined" style={{ backgroundColor: '#FFFFFF' }}/>

            <Text style={styles.fieldLabel}>{t('Skill Category')}</Text>
            <View style={styles.pillRow}>
              {SKILL_CATEGORIES.map((cat) => (<TouchableOpacity key={cat} style={[styles.catPill, category === cat && styles.catPillActive]} onPress={() => setCategory(cat)}>
                  <Text style={[styles.catPillText, category === cat && styles.catPillTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>))}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              <TextInput label={t('Phone Number')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" mode="outlined" style={{ flex: 1, minWidth: 180, backgroundColor: '#FFFFFF' }}/>
              <TextInput label={t('Years of Experience')} value={experienceYears} onChangeText={setExperienceYears} keyboardType="numeric" mode="outlined" style={{ flex: 1, minWidth: 140, backgroundColor: '#FFFFFF' }}/>
            </View>

            <TextInput label={t('Indicative Monthly Rate (₹)')} value={monthlyRateRs} onChangeText={setMonthlyRateRs} keyboardType="numeric" mode="outlined" left={<TextInput.Affix text="₹ "/>} style={{ backgroundColor: '#FFFFFF' }}/>

            <TextInput label={t('Short Bio / Highlights')} value={bio} onChangeText={setBio} mode="outlined" multiline numberOfLines={3} placeholder={t('Describe your skills, punctuality, and specialties...')} style={{ backgroundColor: '#FFFFFF' }}/>

            <Divider style={{ marginVertical: 4 }}/>
            <Text variant="labelMedium" style={{ color: '#1565C0', fontWeight: '700' }}>
              {t('Permanent Account Settings')}
            </Text>
            <TextInput label={t('Custom Username (Permanent accounts only)')} value={newUsername} onChangeText={setNewUsername} mode="outlined" placeholder={t('e.g. ramya_cook_b102')} style={{ backgroundColor: '#FFFFFF' }}/>
            <HelperText type="info">
              {t('Permanent providers can customize their login username after president verification.')}
            </HelperText>

            <Button mode="contained" buttonColor="#1E3A8A" loading={saveProfileMutation.isPending} onPress={() => saveProfileMutation.mutate()}>
              {t('Save Profile')}
            </Button>
          </Card.Content>
        </Card>

        <Card style={styles.card} mode="elevated">
          <Card.Title title={t('Verification Documents')} subtitle={t('Visible ONLY to you and the Society President')}/>
          <Card.Content style={{ gap: 12 }}>
            <View style={styles.privacyBanner}>
              <Text variant="labelSmall" style={{ color: '#004D40' }}>
                {t('🔒 Documents are strictly confidential and never visible to residents or neighbours.')}
              </Text>
            </View>

            {documents.map((d, idx) => (<View key={d.id || d._id || idx} style={styles.docItem}>
                <View style={{ flex: 1 }}>
                  <Text variant="titleSmall" style={{ fontWeight: '600' }}>{d.title}</Text>
                  <Text variant="bodySmall" style={{ color: '#757575' }}>
                    {d.docType} {d.expiryDate ? `• ${t('Exp: {{date}}', { date: new Date(d.expiryDate).toLocaleDateString() })}` : ''}
                  </Text>
                  {d.reviewerNote && (<Text variant="labelSmall" style={{ color: '#D32F2F', marginTop: 2 }}>
                      {t('President Note: {{note}}', { note: d.reviewerNote })}
                    </Text>)}
                </View>
                <Chip compact style={{
                backgroundColor: d.status === 'APPROVED' ? '#C8E6C9' : d.status === 'REJECTED' ? '#FFCDD2' : '#FFF9C4',
            }}>
                  {t(d.status)}
                </Chip>
              </View>))}

            <Divider style={{ marginVertical: 4 }}/>
            <Text variant="labelMedium" style={{ fontWeight: '700' }}>{t('Upload New Proof / Certificate')}</Text>

            <TextInput label={t('Document Title')} value={docTitle} onChangeText={setDocTitle} mode="outlined" style={{ backgroundColor: '#FFFFFF' }}/>
            <TextInput label={t('Document Type')} value={docType} onChangeText={setDocType} mode="outlined" placeholder="GOVERNMENT_ID, CERTIFICATE, POLICE_VERIFICATION" style={{ backgroundColor: '#FFFFFF' }}/>
            <TextInput label={t('Document Expiry Date (YYYY-MM-DD)')} value={docExpiryDate} onChangeText={setDocExpiryDate} mode="outlined" style={{ backgroundColor: '#FFFFFF' }}/>

            <TouchableOpacity activeOpacity={0.8} style={styles.filePickerBtn} onPress={pickProofFile}>
              <MaterialCommunityIcons name="paperclip" size={18} color="#1E3A8A"/>
              <Text style={styles.filePickerText}>
                {docFileName ? `${t('Attached')}: ${docFileName}` : t('Choose Proof Image / PDF *')}
              </Text>
            </TouchableOpacity>

            {docFileUrl && docFileUrl.startsWith('data:image') ? (
              <Image source={{ uri: docFileUrl }} style={styles.proofPreview}/>
            ) : null}

            <Button mode="contained" buttonColor="#15803D" icon="file-upload" loading={uploadDocMutation.isPending} onPress={() => uploadDocMutation.mutate()}>
              {t('Submit Document for Verification')}
            </Button>
          </Card.Content>
        </Card>
      </View>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F1F5F9' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 780, alignSelf: 'center', gap: 14 },
    banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
    bannerSuccess: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
    bannerError: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
    bannerText: { fontSize: 13, fontWeight: '700', flex: 1 },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' },
    catPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    catPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    catPillTextActive: { color: '#FFFFFF' },
    privacyBanner: { backgroundColor: '#E0F2F1', padding: 10, borderRadius: 8 },
    docItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#EEEEEE' },
    filePickerBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 10,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: '#93C5FD',
        backgroundColor: '#EFF6FF',
    },
    filePickerText: { fontSize: 13, fontWeight: '700', color: '#1E3A8A' },
    proofPreview: { width: '100%', height: 140, borderRadius: 10, resizeMode: 'cover', backgroundColor: '#F1F5F9' },
});
