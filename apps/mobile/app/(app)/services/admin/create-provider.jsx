import React, { useState, useRef } from 'react';
import { StyleSheet, ScrollView, View, Alert, Image, Platform, Modal } from 'react-native';
import { Card, Text, Button, TextInput, SegmentedButtons, Dialog, Portal, Divider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createExternalAccount } from '../../../../src/services/service-hub-admin';
import { useTranslation } from 'react-i18next';

export default function CreateExternalProviderScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const queryClient = useQueryClient();

    // Personal Details
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
    const [gender, setGender] = useState('');
    const [address, setAddress] = useState('');
    const [emergencyContact, setEmergencyContact] = useState('');

    // Service Details
    const [serviceCategory, setServiceCategory] = useState('MAID');
    const [experienceYears, setExperienceYears] = useState('2');
    const [availableDays, setAvailableDays] = useState('Mon - Sat');
    const [workingHours, setWorkingHours] = useState('08:00 - 18:00');
    const [description, setDescription] = useState('');
    // Maid specific
    const [householdServices, setHouseholdServices] = useState('Cleaning, Utensils Washing, Cooking');
    // Tutor specific
    const [subjectsTaught, setSubjectsTaught] = useState('Mathematics, Science');
    const [classesHandled, setClassesHandled] = useState('Classes 1 - 10');
    const [qualifications, setQualifications] = useState('B.Sc / B.Ed');
    const [sessionDuration, setSessionDuration] = useState('60 mins');

    // Aadhaar Camera Photo
    const [aadhaarPhotoUri, setAadhaarPhotoUri] = useState(null);
    const [aadhaarBase64, setAadhaarBase64] = useState(null);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const cameraRef = useRef(null);
    const [cameraPermission, requestCameraPermission] = useCameraPermissions();

    // Login Credentials (unlocked)
    const [username, setUsername] = useState('');
    const [oneTimePass, setOneTimePass] = useState(() => 'OnePass#' + Math.floor(1000 + Math.random() * 9000));
    const [errorMsg, setErrorMsg] = useState('');
    const [credentialsDialog, setCredentialsDialog] = useState(false);
    const [issuedCreds, setIssuedCreds] = useState(null);

    const handleOpenCamera = async () => {
        try {
            if (!cameraPermission?.granted) {
                const perm = await requestCameraPermission();
                if (!perm.granted) {
                    Alert.alert(t('Permission Needed'), t('Camera permission is required to capture Aadhaar card.'));
                    return;
                }
            }
            setCameraOpen(true);
        }
        catch (err) {
            Alert.alert(t('Camera Error'), err.message || t('Could not open camera'));
        }
    };

    const handleSnapPhoto = async () => {
        if (!cameraRef.current || capturing)
            return;
        try {
            setCapturing(true);
            const photo = await cameraRef.current.takePictureAsync({
                base64: true,
                quality: 0.75,
            });
            if (photo?.uri) {
                setAadhaarPhotoUri(photo.uri);
                setAadhaarBase64(photo.base64 ? `data:image/jpeg;base64,${photo.base64}` : photo.uri);
                setCameraOpen(false);
            }
        }
        catch (err) {
            Alert.alert(t('Capture Failed'), err.message || t('Could not take photo'));
        }
        finally {
            setCapturing(false);
        }
    };

    const handlePickFromGallery = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                quality: 0.75,
                base64: true,
            });
            if (result.canceled || !result.assets?.[0])
                return;
            const asset = result.assets[0];
            setAadhaarPhotoUri(asset.uri);
            setAadhaarBase64(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri);
        }
        catch (err) {
            Alert.alert(t('Upload Error'), err.message || t('Could not select photo'));
        }
    };

    const createMutation = useMutation({
        mutationFn: async () => {
            setErrorMsg('');
            if (!name.trim() || !phone.trim() || !username.trim() || !oneTimePass.trim()) {
                throw new Error(t('Full name, phone number, username, and password are required.'));
            }
            if (username.trim().length < 3) {
                throw new Error(t('Username must be at least 3 characters.'));
            }
            if (oneTimePass.trim().length < 6) {
                throw new Error(t('Password must be at least 6 characters.'));
            }
            const serviceDetails = serviceCategory === 'MAID'
                ? { householdServices, availableDays, workingHours, description }
                : { subjectsTaught, classesHandled, qualifications, sessionDuration, availableDays, workingHours };

            const documents = aadhaarPhotoUri
                ? [{ docType: 'AADHAAR_PHOTO', title: 'Aadhaar Card Photo', fileUrl: aadhaarBase64 || aadhaarPhotoUri }]
                : [];

            const res = await createExternalAccount({
                name: name.trim(),
                phone: phone.trim(),
                email: email.trim() || undefined,
                profilePhotoUrl: profilePhotoUrl.trim() || undefined,
                gender: gender.trim() || undefined,
                address: address.trim() || undefined,
                emergencyContact: emergencyContact.trim() || undefined,
                serviceCategory,
                experienceYears: parseInt(experienceYears, 10) || 0,
                availability: availableDays.trim(),
                workingHours: workingHours.trim(),
                description: description.trim(),
                serviceDetails,
                verificationStatus: 'VERIFIED',
                documents,
                username: username.toLowerCase().trim(),
                oneTimePassword: oneTimePass.trim(),
            });
            return res.data;
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['admin-all-providers'] });
            setIssuedCreds({
                username: data?.user?.username || username.toLowerCase().trim(),
                oneTimePass: data?.initialPassword || oneTimePass,
                category: serviceCategory,
            });
            setCredentialsDialog(true);
        },
        onError: (err) => {
            const msg = err.response?.data?.message || err.response?.data?.error || err.message || t('Failed to create provider account');
            setErrorMsg(msg);
            Alert.alert(t('Creation Failed'), msg);
        },
    });

    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.innerWrap}>
          <Card style={styles.card} mode="elevated">
            <Card.Title
              title={t('Add External Service Provider')}
              subtitle={t('Register a Maid or Tutor with separate provider login')}
            />
            <Card.Content style={{ gap: 14 }}>
              <Text variant="titleSmall" style={styles.sectionHeader}>{t('1. Personal Details')}</Text>
              <TextInput label={t('Full Name *')} value={name} onChangeText={setName} mode="outlined" placeholder={t('e.g. Lakshmi Devi')}/>
              <View style={styles.row}>
                <TextInput label={t('Phone Number *')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" mode="outlined" style={{ flex: 1, minWidth: 160 }}/>
                <TextInput label={t('Email (Optional)')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" mode="outlined" style={{ flex: 1, minWidth: 160 }}/>
              </View>
              <View style={styles.row}>
                <TextInput label={t('Gender (Optional)')} value={gender} onChangeText={setGender} mode="outlined" placeholder={t('Female / Male / Other')} style={{ flex: 1, minWidth: 140 }}/>
                <TextInput label={t('Emergency Contact')} value={emergencyContact} onChangeText={setEmergencyContact} keyboardType="phone-pad" mode="outlined" style={{ flex: 1, minWidth: 160 }}/>
              </View>
              <TextInput label={t('Address')} value={address} onChangeText={setAddress} mode="outlined" multiline numberOfLines={2}/>
              <TextInput label={t('Profile Photo URL (Optional)')} value={profilePhotoUrl} onChangeText={setProfilePhotoUrl} mode="outlined" autoCapitalize="none"/>

              <Divider />
              <Text variant="titleSmall" style={styles.sectionHeader}>{t('2. Service Details')}</Text>
              <SegmentedButtons
                value={serviceCategory}
                onValueChange={(v) => setServiceCategory(v)}
                buttons={[
                  { value: 'MAID', label: t('Maid'), icon: 'broom' },
                  { value: 'TUTOR', label: t('Tutor'), icon: 'school' },
                ]}
              />

              {serviceCategory === 'MAID' ? (
                <>
                  <TextInput label={t('Household Services Offered')} value={householdServices} onChangeText={setHouseholdServices} mode="outlined"/>
                  <TextInput label={t('Service Description')} value={description} onChangeText={setDescription} mode="outlined" multiline numberOfLines={2}/>
                </>
              ) : (
                <>
                  <TextInput label={t('Subjects Taught')} value={subjectsTaught} onChangeText={setSubjectsTaught} mode="outlined"/>
                  <TextInput label={t('Classes / Grades Handled')} value={classesHandled} onChangeText={setClassesHandled} mode="outlined"/>
                  <View style={styles.row}>
                    <TextInput label={t('Qualifications')} value={qualifications} onChangeText={setQualifications} mode="outlined" style={{ flex: 1, minWidth: 150 }}/>
                    <TextInput label={t('Session Duration')} value={sessionDuration} onChangeText={setSessionDuration} mode="outlined" style={{ flex: 1, minWidth: 140 }}/>
                  </View>
                </>
              )}

              <View style={styles.row}>
                <TextInput label={t('Experience (Years)')} value={experienceYears} onChangeText={setExperienceYears} keyboardType="numeric" mode="outlined" style={{ flex: 1, minWidth: 130 }}/>
                <TextInput label={t('Available Days')} value={availableDays} onChangeText={setAvailableDays} mode="outlined" style={{ flex: 1, minWidth: 160 }}/>
              </View>
              <TextInput label={t('Available Working Hours')} value={workingHours} onChangeText={setWorkingHours} mode="outlined"/>

              <Divider />
              <Text variant="titleSmall" style={styles.sectionHeader}>{t('3. Aadhaar Card Photo (Camera)')}</Text>
              <View style={styles.row}>
                <Button mode="contained" buttonColor="#0369A1" icon="camera" style={{ flex: 1 }} onPress={handleOpenCamera}>
                  {t('Take Aadhaar Photo')}
                </Button>
                <Button mode="outlined" icon="image" style={{ flex: 1 }} onPress={handlePickFromGallery}>
                  {t('Upload Photo')}
                </Button>
              </View>

              {aadhaarPhotoUri && (
                <View style={styles.previewWrap}>
                  <Image source={{ uri: aadhaarPhotoUri }} style={styles.previewImg} resizeMode="contain"/>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialCommunityIcons name="check-circle" size={18} color="#15803D"/>
                    <Text style={{ fontWeight: '700', color: '#15803D', fontSize: 13 }}>
                      {t('Aadhaar photo attached')}
                    </Text>
                  </View>
                </View>
              )}

              <Divider />
              <Text variant="titleSmall" style={styles.sectionHeader}>{t('4. Login Credentials (External Provider Login)')}</Text>
              <TextInput label={t('Username *')} value={username} onChangeText={setUsername} mode="outlined" autoCapitalize="none" placeholder={t('e.g. lakshmi_maid')}/>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput label={t('Password *')} value={oneTimePass} onChangeText={setOneTimePass} mode="outlined" style={{ flex: 1 }}/>
                <Button mode="outlined" onPress={() => setOneTimePass('OnePass#' + Math.floor(1000 + Math.random() * 9000))}>
                  {t('Generate')}
                </Button>
              </View>
              <Text variant="bodySmall" style={{ color: '#64748B' }}>
                {t('The Maid or Tutor can log in immediately using this username and password on the external provider login.')}
              </Text>

              {!!errorMsg && (
                <View style={styles.errorBanner}>
                  <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              )}

              <Button
                mode="contained"
                buttonColor="#1E3A8A"
                loading={createMutation.isPending}
                disabled={createMutation.isPending}
                onPress={() => createMutation.mutate()}
                style={{ marginTop: 8 }}
              >
                {t('Create External Provider Account')}
              </Button>
            </Card.Content>
          </Card>
        </View>

        <Modal visible={cameraOpen} animationType="slide" onRequestClose={() => setCameraOpen(false)}>
          <View style={{ flex: 1, backgroundColor: '#000000' }}>
            <CameraView ref={cameraRef} style={{ flex: 1 }} facing="back"/>
            <View style={{ padding: 20, backgroundColor: 'rgba(15,23,42,0.85)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <Button mode="outlined" textColor="#FFFFFF" style={{ borderColor: '#FFFFFF' }} onPress={() => setCameraOpen(false)}>
                {t('Cancel')}
              </Button>
              <Button mode="contained" buttonColor="#0369A1" icon="camera" loading={capturing} disabled={capturing} onPress={handleSnapPhoto}>
                {t('Capture')}
              </Button>
            </View>
          </View>
        </Modal>

        <Portal>
          <Dialog visible={credentialsDialog} onDismiss={() => setCredentialsDialog(false)}>
            <Dialog.Title>{t('Provider Account Created')}</Dialog.Title>
            <Dialog.Content style={{ gap: 8 }}>
              <Text variant="bodyMedium">
                {t('Share these credentials securely with the {{cat}}:', { cat: issuedCreds?.category })}
              </Text>
              <View style={{ backgroundColor: '#F1F5F9', padding: 12, borderRadius: 10, gap: 4 }}>
                <Text variant="labelMedium">{t('Username')}: <Text style={{ fontWeight: '800' }}>{issuedCreds?.username}</Text></Text>
                <Text variant="labelMedium">{t('Password')}: <Text style={{ fontWeight: '800' }}>{issuedCreds?.oneTimePass}</Text></Text>
              </View>
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => { setCredentialsDialog(false); router.replace('/(app)/services/admin/providers'); }}>
                {t('Done')}
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 760, alignSelf: 'center' },
    card: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    sectionHeader: { fontWeight: '800', color: '#1E3A8A', marginTop: 4 },
    row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    previewWrap: { gap: 8, backgroundColor: '#F8FAFC', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
    previewImg: { width: '100%', height: 180, borderRadius: 8, backgroundColor: '#E2E8F0' },
    errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 10, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5' },
    errorText: { flex: 1, color: '#B91C1C', fontSize: 13, fontWeight: '700' },
});
