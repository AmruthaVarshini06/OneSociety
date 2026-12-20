import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity, Image, Platform } from 'react-native';
import { Text, TextInput, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import { useAuthStore } from '../../../src/store/auth';
import { verifyPrice, createRentalItem } from '../../../src/services/rentals';

const CATEGORIES = [
    { value: 'TOOLS', label: 'Tools', icon: 'tools' },
    { value: 'ELECTRONICS', label: 'Electronics', icon: 'projector' },
    { value: 'HOME', label: 'Home & Travel', icon: 'home-variant-outline' },
    { value: 'SPORTS', label: 'Sports', icon: 'badminton' },
    { value: 'OTHER', label: 'Other', icon: 'dots-horizontal' },
];

const CONDITIONS = [
    { value: 'LIKE_NEW', label: 'Like New' },
    { value: 'GOOD', label: 'Good' },
    { value: 'FAIR', label: 'Fair' },
    { value: 'HEAVILY_USED', label: 'Used' },
];

const QUICK_RULES = [
    'Return clean',
    'Indoor use only',
    'Handle with care',
    'Charge before return',
    'Keep original box',
];

const readCompressedDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
        const result = reader.result;
        if (typeof window === 'undefined' || !window.Image || !document?.createElement) {
            resolve(result);
            return;
        }
        const img = new window.Image();
        img.onload = () => {
            const maxDim = 960;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                resolve(result);
                return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = () => resolve(result);
        img.src = result;
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
});

export default function CreateRentalItemScreen() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const user = useAuthStore((s) => s.user);
    const defaultPickup = user?.flatCode ? t('Flat {{flat}}', { flat: user.flatCode }) : '';
    const [name, setName] = useState('');
    const [category, setCategory] = useState('TOOLS');
    const [description, setDescription] = useState('');
    const [photos, setPhotos] = useState([]);
    const [ageYears, setAgeYears] = useState('1');
    const [condition, setCondition] = useState('GOOD');
    const [purchasePrice, setPurchasePrice] = useState('');
    const [pickupLocation, setPickupLocation] = useState(defaultPickup);
    const [chargeHourly, setChargeHourly] = useState('');
    const [chargeDaily, setChargeDaily] = useState('');
    const [safeDeposit, setSafeDeposit] = useState('');
    const [usageRules, setUsageRules] = useState('Return clean; Indoor use only');
    const [isVerifying, setIsVerifying] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [verification, setVerification] = useState(null);
    const [prohibitedError, setProhibitedError] = useState(null);
    const [formError, setFormError] = useState('');

    const pickFromNativeGallery = async () => {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
            Alert.alert(t('Permission Needed'), t('Please allow photo library access.'));
            return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsMultipleSelection: true,
            selectionLimit: 5 - photos.length,
            quality: 0.7,
            base64: true,
        });
        if (!res.canceled && res.assets?.length) {
            const uris = res.assets.map((a) => (a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri));
            setPhotos((prev) => [...prev, ...uris].slice(0, 5));
            setFormError('');
        }
    };

    const takeNativePhoto = async () => {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
            Alert.alert(t('Permission Needed'), t('Please allow camera access.'));
            return;
        }
        const res = await ImagePicker.launchCameraAsync({
            quality: 0.7,
            base64: true,
        });
        if (!res.canceled && res.assets?.length) {
            const a = res.assets[0];
            const uri = a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri;
            setPhotos((prev) => [...prev, uri].slice(0, 5));
            setFormError('');
        }
    };

    const pickPhotos = () => {
        if (photos.length >= 5) {
            Alert.alert(t('Photo Limit'), t('Maximum 5 photos allowed.'));
            return;
        }
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/*';
            input.multiple = true;
            input.onchange = async (e) => {
                const files = Array.from(e.target?.files || []);
                if (files.length === 0)
                    return;
                const remaining = 5 - photos.length;
                try {
                    const dataUrls = await Promise.all(files.slice(0, remaining).map(readCompressedDataUrl));
                    setPhotos((prev) => [...prev, ...dataUrls].slice(0, 5));
                    setFormError('');
                }
                catch {
                    setFormError(t('Could not read the selected photo.'));
                }
            };
            input.click();
            return;
        }
        Alert.alert(t('Add Photo'), t('Choose image source'), [
            { text: t('Take Photo'), onPress: takeNativePhoto },
            { text: t('Choose from Gallery'), onPress: pickFromNativeGallery },
            { text: t('Cancel'), style: 'cancel' },
        ]);
    };

    const handleVerify = async (suggestOnly = false) => {
        setProhibitedError(null);
        setFormError('');
        if (!name.trim()) {
            setFormError(t('Please enter the item name before verifying price.'));
            return;
        }
        const hourly = chargeHourly ? Math.round(parseFloat(chargeHourly) * 100) : (suggestOnly ? 4000 : undefined);
        const daily = chargeDaily ? Math.round(parseFloat(chargeDaily) * 100) : (suggestOnly ? 15000 : undefined);
        const deposit = safeDeposit ? Math.round(parseFloat(safeDeposit) * 100) : 0;
        const purchase = purchasePrice ? Math.round(parseFloat(purchasePrice) * 100) : undefined;
        if (!hourly && !daily) {
            setFormError(t('Please provide at least an hourly rate or a daily rate.'));
            return;
        }
        try {
            setIsVerifying(true);
            const res = await verifyPrice({
                name: name.trim(),
                category,
                ageYears: parseFloat(ageYears) || 0,
                condition,
                estimatedPurchasePricePaise: purchase,
                chargeHourlyPaise: hourly,
                chargeDailyPaise: daily,
                safeDepositPaise: deposit,
            });
            setVerification(res);
            if (suggestOnly) {
                if (res.suggestedHourlyRangePaise && !chargeHourly) {
                    const midH = Math.round(((res.suggestedHourlyRangePaise.min + res.suggestedHourlyRangePaise.max) / 2) / 100);
                    setChargeHourly(String(midH));
                }
                if (res.suggestedDailyRangePaise && !chargeDaily) {
                    const midD = Math.round(((res.suggestedDailyRangePaise.min + res.suggestedDailyRangePaise.max) / 2) / 100);
                    setChargeDaily(String(midD));
                }
                if (res.suggestedDepositRangePaise && !safeDeposit) {
                    const midDep = Math.round(((res.suggestedDepositRangePaise.min + res.suggestedDepositRangePaise.max) / 2) / 100);
                    setSafeDeposit(String(midDep));
                }
            }
        }
        catch (err) {
            const msg = err?.response?.data?.message || (err instanceof Error ? err.message : t('Price verification failed'));
            if (msg.toLowerCase().includes('prohibited')) {
                setProhibitedError(msg);
            }
            else {
                setFormError(msg);
            }
        }
        finally {
            setIsVerifying(false);
        }
    };

    const toggleQuickRule = (rule) => {
        const list = usageRules
            .split(';')
            .map((r) => r.trim())
            .filter(Boolean);
        const exists = list.some((r) => r.toLowerCase() === rule.toLowerCase());
        const next = exists
            ? list.filter((r) => r.toLowerCase() !== rule.toLowerCase())
            : [...list, rule];
        setUsageRules(next.join('; '));
    };

    const applySuggestedRates = () => {
        if (!verification)
            return;
        if (verification.suggestedHourlyRangePaise) {
            const midH = Math.round(((verification.suggestedHourlyRangePaise.min + verification.suggestedHourlyRangePaise.max) / 2) / 100);
            setChargeHourly(String(midH));
        }
        if (verification.suggestedDailyRangePaise) {
            const midD = Math.round(((verification.suggestedDailyRangePaise.min + verification.suggestedDailyRangePaise.max) / 2) / 100);
            setChargeDaily(String(midD));
        }
        if (verification.suggestedDepositRangePaise) {
            const midDep = Math.round(((verification.suggestedDepositRangePaise.min + verification.suggestedDepositRangePaise.max) / 2) / 100);
            setSafeDeposit(String(midDep));
        }
    };

    const handlePublish = async () => {
        setFormError('');
        if (!name.trim() || !description.trim() || !pickupLocation.trim()) {
            setFormError(t('Please fill in Item Name, Description, and Pickup Location.'));
            return;
        }
        const hourly = chargeHourly ? Math.round(parseFloat(chargeHourly) * 100) : undefined;
        const daily = chargeDaily ? Math.round(parseFloat(chargeDaily) * 100) : undefined;
        const deposit = safeDeposit ? Math.round(parseFloat(safeDeposit) * 100) : 0;
        const purchase = purchasePrice ? Math.round(parseFloat(purchasePrice) * 100) : undefined;
        if (!hourly && !daily) {
            setFormError(t('Please provide at least an hourly rate or a daily rate.'));
            return;
        }
        if (photos.length === 0) {
            setFormError(t('Please attach at least 1 photo showing the item condition.'));
            return;
        }
        const rules = usageRules
            .split(';')
            .map((r) => r.trim())
            .filter(Boolean);
        try {
            setIsSubmitting(true);
            const created = await createRentalItem({
                name: name.trim(),
                category,
                description: description.trim(),
                photos,
                ageYears: parseFloat(ageYears) || 0,
                condition,
                estimatedPurchasePricePaise: purchase,
                pickupLocation: pickupLocation.trim(),
                chargeHourlyPaise: hourly,
                chargeDailyPaise: daily,
                safeDepositPaise: deposit,
                usageRules: rules,
            });
            queryClient.invalidateQueries({ queryKey: ['rentals-items'] });
            queryClient.invalidateQueries({ queryKey: ['my-rentals'] });
            if (created.status === 'PUBLISHED') {
                Alert.alert(t('Listing Published!'), t('Your item is now live for society neighbours to rent.'));
                router.replace(`/(app)/rentals/${created._id}`);
            }
            else {
                Alert.alert(t('Saved as Draft'), t('You can adjust the rates or submit it for review from My Items.'));
                router.replace('/(app)/rentals/my-items');
            }
        }
        catch (err) {
            const data = err?.response?.data;
            const firstDetail = Array.isArray(data?.errors)
                ? (data.errors[0]?.message || data.errors[0])
                : Array.isArray(data?.details)
                  ? (data.details[0]?.message || data.details[0])
                  : '';
            const msg = firstDetail || data?.message || data?.error || (err instanceof Error ? err.message : t('Failed to publish listing'));
            setFormError(String(msg));
        }
        finally {
            setIsSubmitting(false);
        }
    };

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <View style={styles.heroIconBox}>
                <MaterialCommunityIcons name="store-plus-outline" size={26} color="#FFFFFF"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="titleLarge" style={styles.heroTitle}>{t('List an Item for Rent')}</Text>
                <Text style={styles.heroSub}>
                  {t('Lend tools, electronics, or home gear to neighbours with photo proof & deposit safety.')}
                </Text>
              </View>
            </View>

            {prohibitedError && (
              <View style={styles.errorBanner}>
                <MaterialCommunityIcons name="alert-octagon" size={18} color="#DC2626"/>
                <Text style={styles.errorText}>{prohibitedError}</Text>
              </View>
            )}

            <View style={styles.card}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>1</Text></View>
                <Text style={styles.stepTitle}>{t('Item Information')}</Text>
              </View>

              <TextInput
                label={t('Item Name *')}
                value={name}
                onChangeText={setName}
                placeholder={t('e.g. Bosch Hammer Drill 650W')}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>{t('Category *')}</Text>
              <View style={styles.pillRow}>
                {CATEGORIES.map((c) => {
                    const active = category === c.value;
                    return (
                      <TouchableOpacity
                        key={c.value}
                        activeOpacity={0.8}
                        style={[styles.pill, active && styles.pillActive]}
                        onPress={() => setCategory(c.value)}
                      >
                        <MaterialCommunityIcons name={c.icon} size={15} color={active ? '#FFFFFF' : '#475569'}/>
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{t(c.label)}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <TextInput
                label={t('Description *')}
                value={description}
                onChangeText={setDescription}
                placeholder={t('Describe condition, specifications, and what comes with it...')}
                multiline
                numberOfLines={3}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />

              <View style={styles.photoHeaderRow}>
                <Text style={styles.fieldLabel}>{t('Baseline Condition Photos')} ({photos.length}/5) *</Text>
                {photos.length > 0 && (
                  <TouchableOpacity onPress={() => setPhotos([])}>
                    <Text style={styles.clearText}>{t('Clear All')}</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.photosContainer}>
                {photos.map((uri, idx) => (
                  <View key={idx} style={styles.photoWrap}>
                    <Image source={{ uri }} style={styles.photoThumb}/>
                    <TouchableOpacity style={styles.removeBadge} onPress={() => setPhotos(photos.filter((_, i) => i !== idx))}>
                      <MaterialCommunityIcons name="close" size={13} color="#FFFFFF"/>
                    </TouchableOpacity>
                  </View>
                ))}
                {photos.length < 5 && (
                  <TouchableOpacity style={styles.addPhotoBtn} activeOpacity={0.8} onPress={pickPhotos}>
                    <MaterialCommunityIcons name="camera-plus-outline" size={24} color="#15803D"/>
                    <Text style={styles.addPhotoText}>{t('Add Photo')}</Text>
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.helperNote}>{t('Shows current item condition before handover.')}</Text>
            </View>

            <View style={styles.card}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>2</Text></View>
                <Text style={styles.stepTitle}>{t('Condition & Pickup')}</Text>
              </View>

              <Text style={styles.fieldLabel}>{t('Item Condition')}</Text>
              <View style={styles.pillRow}>
                {CONDITIONS.map((c) => {
                    const active = condition === c.value;
                    return (
                      <TouchableOpacity
                        key={c.value}
                        activeOpacity={0.8}
                        style={[styles.pill, active && styles.pillActive]}
                        onPress={() => setCondition(c.value)}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{t(c.label)}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <View style={styles.row}>
                <TextInput
                  label={t('Approx Age (Years)')}
                  value={ageYears}
                  onChangeText={setAgeYears}
                  keyboardType="numeric"
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={[styles.input, styles.half]}
                />
                <TextInput
                  label={t('Purchase Price (₹)')}
                  value={purchasePrice}
                  onChangeText={setPurchasePrice}
                  placeholder={t('e.g. 4000')}
                  keyboardType="numeric"
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={[styles.input, styles.half]}
                />
              </View>

              <TextInput
                label={t('Pickup Location (Flat / Tower) *')}
                value={pickupLocation}
                onChangeText={setPickupLocation}
                placeholder={t('e.g. Flat A-102')}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>{t('Quick Usage Rules')}</Text>
              <View style={styles.pillRow}>
                {QUICK_RULES.map((rule) => {
                    const active = usageRules
                        .split(';')
                        .map((r) => r.trim().toLowerCase())
                        .includes(rule.toLowerCase());
                    return (
                      <TouchableOpacity
                        key={rule}
                        activeOpacity={0.8}
                        style={[styles.pill, active && styles.pillActive]}
                        onPress={() => toggleQuickRule(rule)}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{t(rule)}</Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <TextInput
                label={t('Usage Rules (separate with semicolon ;)')}
                value={usageRules}
                onChangeText={setUsageRules}
                placeholder={t('e.g. Return clean; Indoor use only')}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />
            </View>

            <View style={styles.card}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>3</Text></View>
                <Text style={styles.stepTitle}>{t('Rental Pricing & Deposit')}</Text>
              </View>

              <View style={styles.row}>
                <TextInput
                  label={t('Charge / Hour (₹)')}
                  value={chargeHourly}
                  onChangeText={setChargeHourly}
                  placeholder={t('e.g. 40')}
                  keyboardType="numeric"
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={[styles.input, styles.half]}
                />
                <TextInput
                  label={t('Charge / Day (₹)')}
                  value={chargeDaily}
                  onChangeText={setChargeDaily}
                  placeholder={t('e.g. 200')}
                  keyboardType="numeric"
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#16A34A"
                  style={[styles.input, styles.half]}
                />
              </View>

              <TextInput
                label={t('Refundable Safe Deposit (₹) *')}
                value={safeDeposit}
                onChangeText={setSafeDeposit}
                placeholder={t('e.g. 500')}
                keyboardType="numeric"
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#16A34A"
                style={styles.input}
              />
              <Text style={styles.helperNote}>
                {t('Held safely in escrow during rental and returned after handover check.')}
              </Text>

              <View style={styles.aiBtnRow}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={isVerifying}
                  style={[styles.verifyBtn, { flex: 1 }]}
                  onPress={() => handleVerify(true)}
                >
                  {isVerifying ? (
                    <ActivityIndicator size="small" color="#15803D"/>
                  ) : (
                    <>
                      <MaterialCommunityIcons name="sparkles" size={17} color="#15803D"/>
                      <Text style={styles.verifyBtnText}>{t('Suggest Fair Rates')}</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={isVerifying}
                  style={[styles.verifyBtn, { flex: 1 }]}
                  onPress={() => handleVerify(false)}
                >
                  {isVerifying ? (
                    <ActivityIndicator size="small" color="#15803D"/>
                  ) : (
                    <>
                      <MaterialCommunityIcons name="robot-outline" size={17} color="#15803D"/>
                      <Text style={styles.verifyBtnText}>{t('Verify My Price')}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {verification && (
                <View style={[styles.verdictBox, verification.verdict === 'FAIR' ? styles.verdictFair : styles.verdictWarning]}>
                  <View style={styles.verdictBadge}>
                    <MaterialCommunityIcons
                      name={verification.verdict === 'FAIR' ? 'check-decagram' : 'alert-circle'}
                      size={16}
                      color={verification.verdict === 'FAIR' ? '#15803D' : '#B45309'}
                    />
                    <Text style={[styles.verdictTitle, { color: verification.verdict === 'FAIR' ? '#15803D' : '#B45309' }]}>
                      {t('AI Verdict')}: <TranslatedText style={[styles.verdictTitle, { color: verification.verdict === 'FAIR' ? '#15803D' : '#B45309' }]}>{verification.verdict}</TranslatedText>
                    </Text>
                  </View>
                  <TranslatedText style={styles.verdictReason}>{verification.reason}</TranslatedText>
                  {verification.suggestedHourlyRangePaise && (
                    <Text style={styles.suggestedLine}>
                      • {t('Hourly')}: ₹{(verification.suggestedHourlyRangePaise.min / 100).toFixed(0)} – ₹{(verification.suggestedHourlyRangePaise.max / 100).toFixed(0)} {t('/hr')}
                    </Text>
                  )}
                  {verification.suggestedDailyRangePaise && (
                    <Text style={styles.suggestedLine}>
                      • {t('Daily')}: ₹{(verification.suggestedDailyRangePaise.min / 100).toFixed(0)} – ₹{(verification.suggestedDailyRangePaise.max / 100).toFixed(0)} {t('/day')}
                    </Text>
                  )}
                  {verification.suggestedDepositRangePaise && (
                    <Text style={styles.suggestedLine}>
                      • {t('Safe Deposit')}: ₹{(verification.suggestedDepositRangePaise.min / 100).toFixed(0)} – ₹{(verification.suggestedDepositRangePaise.max / 100).toFixed(0)}
                    </Text>
                  )}
                  {verification.verdict !== 'FAIR' && (
                    <TouchableOpacity style={styles.applySuggestedBtn} onPress={applySuggestedRates}>
                      <MaterialCommunityIcons name="check" size={15} color="#15803D"/>
                      <Text style={styles.applySuggestedText}>{t('Apply Suggested Midpoint Rates')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {formError ? (
              <View style={styles.errorBanner}>
                <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={isSubmitting}
              style={[styles.submitBtn, isSubmitting && { opacity: 0.7 }]}
              onPress={handlePublish}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" size="small"/>
              ) : (
                <>
                  <MaterialCommunityIcons name="check-circle-outline" size={18} color="#FFFFFF"/>
                  <Text style={styles.submitBtnText}>
                    {verification?.verdict === 'FAIR' ? t('Publish Listing') : t('Submit Listing')}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#15803D',
        borderRadius: 18,
        padding: 18,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    heroIconBox: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.18)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroTitle: { fontWeight: '900', color: '#FFFFFF' },
    heroSub: { fontSize: 13, color: '#DCFCE7', marginTop: 2 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 16,
        gap: 10,
    },
    stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
    stepBadge: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#15803D',
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    stepTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    input: { backgroundColor: '#FFFFFF' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    half: { flex: 1, minWidth: 200 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    pillActive: { backgroundColor: '#15803D', borderColor: '#15803D' },
    pillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    pillTextActive: { color: '#FFFFFF' },
    photoHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    clearText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
    photosContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    photoWrap: { position: 'relative' },
    photoThumb: { width: 82, height: 82, borderRadius: 12 },
    removeBadge: {
        position: 'absolute',
        top: -6,
        right: -6,
        backgroundColor: '#EF4444',
        width: 22,
        height: 22,
        borderRadius: 11,
        justifyContent: 'center',
        alignItems: 'center',
    },
    addPhotoBtn: {
        width: 82,
        height: 82,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#86EFAC',
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F0FDF4',
        gap: 4,
    },
    addPhotoText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
    helperNote: { fontSize: 12, color: '#64748B' },
    aiBtnRow: { flexDirection: 'row', gap: 10 },
    verifyBtn: {
        height: 42,
        borderRadius: 10,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#86EFAC',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    verifyBtnText: { fontSize: 13, fontWeight: '800', color: '#15803D' },
    verdictBox: { padding: 12, borderRadius: 12, gap: 4 },
    verdictFair: { backgroundColor: '#F0FDF4', borderColor: '#86EFAC', borderWidth: 1 },
    verdictWarning: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A', borderWidth: 1 },
    verdictBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    verdictTitle: { fontSize: 13, fontWeight: '800' },
    verdictReason: { fontSize: 12, color: '#334155' },
    suggestedLine: { fontSize: 12, color: '#475569' },
    applySuggestedBtn: {
        marginTop: 6,
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#DCFCE7',
        borderWidth: 1,
        borderColor: '#86EFAC',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    applySuggestedText: { fontSize: 12, fontWeight: '700', color: '#15803D' },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FCA5A5',
        borderRadius: 12,
        padding: 12,
    },
    errorText: { flex: 1, color: '#B91C1C', fontWeight: '700', fontSize: 13 },
    submitBtn: {
        height: 48,
        borderRadius: 12,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    submitBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
});
