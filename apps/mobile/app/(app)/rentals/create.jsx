import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert, } from 'react-native';
import { Text, TextInput, Button, Card, HelperText, SegmentedButtons, Divider, Banner, Chip, } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { verifyPrice, createRentalItem, } from '../../../src/services/rentals';
const CONDITIONS = [
    { value: 'LIKE_NEW', label: 'Like New' },
    { value: 'GOOD', label: 'Good' },
    { value: 'FAIR', label: 'Fair' },
    { value: 'HEAVILY_USED', label: 'Heavily Used' },
];
export default function CreateRentalItemScreen() {
    const { t } = useTranslation();
    const [name, setName] = useState('');
    const [category, setCategory] = useState('');
    const [description, setDescription] = useState('');
    const [photosText, setPhotosText] = useState('https://images.unsplash.com/photo-1504148455328-c376907d081c');
    const [ageYears, setAgeYears] = useState('1');
    const [condition, setCondition] = useState('GOOD');
    const [purchasePrice, setPurchasePrice] = useState('');
    const [pickupLocation, setPickupLocation] = useState('Flat 302, Tower B');
    const [chargeHourly, setChargeHourly] = useState('');
    const [chargeDaily, setChargeDaily] = useState('');
    const [safeDeposit, setSafeDeposit] = useState('');
    const [usageRules, setUsageRules] = useState('Return clean; Indoor use only');
    const [isVerifying, setIsVerifying] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [verification, setVerification] = useState(null);
    const [prohibitedError, setProhibitedError] = useState(null);
    const handleVerify = async () => {
        setProhibitedError(null);
        if (!name.trim() || !category.trim()) {
            Alert.alert(t('Required Fields'), t('Please enter at least the item name and category.'));
            return;
        }
        const hourly = chargeHourly ? Math.round(parseFloat(chargeHourly) * 100) : undefined;
        const daily = chargeDaily ? Math.round(parseFloat(chargeDaily) * 100) : undefined;
        const deposit = safeDeposit ? Math.round(parseFloat(safeDeposit) * 100) : 0;
        const purchase = purchasePrice ? Math.round(parseFloat(purchasePrice) * 100) : undefined;
        if (!hourly && !daily) {
            Alert.alert(t('Pricing Needed'), t('Please provide at least an hourly rate or a daily rate.'));
            return;
        }
        try {
            setIsVerifying(true);
            const res = await verifyPrice({
                name: name.trim(),
                category: category.trim(),
                ageYears: parseFloat(ageYears) || 0,
                condition,
                estimatedPurchasePricePaise: purchase,
                chargeHourlyPaise: hourly,
                chargeDailyPaise: daily,
                safeDepositPaise: deposit,
            });
            setVerification(res);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : t('Price verification failed');
            if (msg.toLowerCase().includes('prohibited')) {
                setProhibitedError(msg);
            }
            else {
                Alert.alert(t('Verification Notice'), msg);
            }
        }
        finally {
            setIsVerifying(false);
        }
    };
    const handlePublish = async () => {
        if (!name.trim() || !category.trim() || !description.trim() || !pickupLocation.trim()) {
            Alert.alert(t('Missing Details'), t('Please fill in all mandatory fields.'));
            return;
        }
        const hourly = chargeHourly ? Math.round(parseFloat(chargeHourly) * 100) : undefined;
        const daily = chargeDaily ? Math.round(parseFloat(chargeDaily) * 100) : undefined;
        const deposit = safeDeposit ? Math.round(parseFloat(safeDeposit) * 100) : 0;
        const purchase = purchasePrice ? Math.round(parseFloat(purchasePrice) * 100) : undefined;
        if (!hourly && !daily) {
            Alert.alert(t('Pricing Needed'), t('Please provide at least an hourly rate or a daily rate.'));
            return;
        }
        const photos = photosText
            .split('\n')
            .map((p) => p.trim())
            .filter(Boolean);
        if (photos.length === 0) {
            Alert.alert(t('Baseline Photos'), t('Please provide at least 1 photo URL showing the item condition.'));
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
                category: category.trim(),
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
            if (created.status === 'PUBLISHED') {
                Alert.alert(t('Listing Published!'), t('Your item has been price-verified by AI and is now live for society neighbours to rent.'), [{ text: t('View Item'), onPress: () => router.replace(`/(app)/rentals/${created._id}`) }]);
            }
            else {
                Alert.alert(t('Saved as Draft'), t('AI pricing check flagged this listing ({{verdict}}). You can adjust the rates or submit it to the President for review from My Items.', { verdict: created.aiPriceVerification.verdict }), [{ text: t('Go to My Items'), onPress: () => router.replace('/(app)/rentals/my-items') }]);
            }
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : t('Failed to publish listing');
            Alert.alert(t('Error'), msg);
        }
        finally {
            setIsSubmitting(false);
        }
    };
    return (<SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text variant="headlineSmall" style={styles.heading}>
          {t('List an Item for Rent')}
        </Text>
        <Text variant="bodySmall" style={styles.subheading}>
          {t('Lend tools, appliances or gear to neighbours with photo proof and deposit escrow.')}
        </Text>

        {prohibitedError && (<Banner visible icon="alert-octagon" actions={[{ label: t('Understand'), onPress: () => setProhibitedError(null) }]} style={styles.prohibitedBanner}>
            {prohibitedError}
          </Banner>)}

        
        <Card style={styles.card} mode="outlined">
          <Card.Content style={styles.cardContent}>
            <Text variant="titleMedium" style={styles.sectionHeader}>
              {t('1. Item Information')}
            </Text>

            <TextInput label={t('Item Name *')} value={name} onChangeText={setName} placeholder={t('e.g. Bosch Hammer Drill 650W')} mode="outlined" style={styles.input}/>

            <TextInput label={t('Category *')} value={category} onChangeText={setCategory} placeholder={t('e.g. drill, ladder, suitcase, party vessels')} mode="outlined" style={styles.input}/>
            <HelperText type="info">
              {t('Matches catalog or creates a custom society category.')}
            </HelperText>

            <TextInput label={t('Description *')} value={description} onChangeText={setDescription} placeholder={t('Describe condition, specifications, and what comes with it...')} multiline numberOfLines={3} mode="outlined" style={styles.input}/>

            <TextInput label={t('Baseline Condition Photo URLs (one per line) *')} value={photosText} onChangeText={setPhotosText} multiline numberOfLines={2} mode="outlined" style={styles.input}/>
            <HelperText type="info">
              {t('Serves as baseline condition photo for dispute protection.')}
            </HelperText>
          </Card.Content>
        </Card>

        
        <Card style={styles.card} mode="outlined">
          <Card.Content style={styles.cardContent}>
            <Text variant="titleMedium" style={styles.sectionHeader}>
              {t('2. Condition & Pickup')}
            </Text>

            <Text variant="bodyMedium" style={{ marginBottom: 6 }}>
              {t('Item Condition:')}
            </Text>
            <SegmentedButtons value={condition} onValueChange={(val) => setCondition(val)} buttons={CONDITIONS.map((c) => ({ ...c, label: t(c.label) }))} style={{ marginBottom: 12 }}/>

            <View style={styles.row}>
              <TextInput label={t('Approx Age (Years)')} value={ageYears} onChangeText={setAgeYears} keyboardType="numeric" mode="outlined" style={[styles.input, styles.half]}/>

              <TextInput label={t('Approx Purchase Price (₹)')} value={purchasePrice} onChangeText={setPurchasePrice} placeholder={t('e.g. 4000')} keyboardType="numeric" mode="outlined" style={[styles.input, styles.half]}/>
            </View>

            <TextInput label={t('Pickup Location (Flat / Tower) *')} value={pickupLocation} onChangeText={setPickupLocation} mode="outlined" style={styles.input}/>

            <TextInput label={t('Usage Rules (separate with semicolon ;)')} value={usageRules} onChangeText={setUsageRules} placeholder={t('e.g. Return clean; Indoor use only; Do not force drill bits')} mode="outlined" style={styles.input}/>
          </Card.Content>
        </Card>

        
        <Card style={styles.card} mode="outlined">
          <Card.Content style={styles.cardContent}>
            <Text variant="titleMedium" style={styles.sectionHeader}>
              {t('3. Rental Pricing & Deposit')}
            </Text>

            <View style={styles.row}>
              <TextInput label={t('Charge / Hour (₹)')} value={chargeHourly} onChangeText={setChargeHourly} placeholder={t('e.g. 40')} keyboardType="numeric" mode="outlined" style={[styles.input, styles.half]}/>

              <TextInput label={t('Charge / Day (₹)')} value={chargeDaily} onChangeText={setChargeDaily} placeholder={t('e.g. 200')} keyboardType="numeric" mode="outlined" style={[styles.input, styles.half]}/>
            </View>
            <HelperText type="info">{t('Specify at least hourly or daily rate.')}</HelperText>

            <TextInput label={t('Refundable Safe Deposit (₹) *')} value={safeDeposit} onChangeText={setSafeDeposit} placeholder={t('e.g. 500')} keyboardType="numeric" mode="outlined" style={styles.input}/>
            <HelperText type="info">
              {t('Held safely in escrow during rental. Returned after handover check.')}
            </HelperText>

            <Button mode="outlined" icon="robot-outline" loading={isVerifying} disabled={isVerifying} onPress={handleVerify} style={{ marginVertical: 10 }}>
              {t('Verify Price with AI')}
            </Button>

            
            {verification && (<View style={[
                styles.verdictBox,
                verification.verdict === 'FAIR' ? styles.verdictFair : styles.verdictWarning,
            ]}>
                <View style={styles.verdictHeader}>
                  <Chip icon={verification.verdict === 'FAIR' ? 'check-decagram' : 'alert-circle'} style={[
                styles.verdictChip,
                verification.verdict === 'FAIR'
                    ? styles.verdictChipFair
                    : styles.verdictChipWarning,
            ]}>
                    {t('AI Verdict:')} {verification.verdict}
                  </Chip>
                </View>

                <Text variant="bodySmall" style={styles.verdictReason}>
                  {verification.reason}
                </Text>

                <Divider style={{ marginVertical: 8 }}/>

                <Text variant="labelSmall" style={styles.suggestedTitle}>
                  {t('Suggested Fair Market Ranges:')}
                </Text>
                {verification.suggestedHourlyRangePaise && (<Text variant="bodySmall">
                    • {t('Hourly:')}{' '}
                    ₹{(verification.suggestedHourlyRangePaise.min / 100).toFixed(0)} - ₹
                    {(verification.suggestedHourlyRangePaise.max / 100).toFixed(0)} {t('/ hr')}
                  </Text>)}
                {verification.suggestedDailyRangePaise && (<Text variant="bodySmall">
                    • {t('Daily:')} ₹{(verification.suggestedDailyRangePaise.min / 100).toFixed(0)}{' '}
                    - ₹{(verification.suggestedDailyRangePaise.max / 100).toFixed(0)} {t('/ day')}
                  </Text>)}
                {verification.suggestedDepositRangePaise && (<Text variant="bodySmall">
                    • {t('Safe Deposit:')}{' '}
                    ₹{(verification.suggestedDepositRangePaise.min / 100).toFixed(0)} - ₹
                    {(verification.suggestedDepositRangePaise.max / 100).toFixed(0)}
                  </Text>)}
              </View>)}
          </Card.Content>
        </Card>

        
        <Button mode="contained" icon="upload" loading={isSubmitting} disabled={isSubmitting} onPress={handlePublish} style={styles.submitBtn} contentStyle={{ height: 48 }}>
          {verification?.verdict === 'FAIR' ? t('Publish Listing') : t('Submit Listing (AI Verified)')}
        </Button>
      </ScrollView>
    </SafeAreaView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8F9FA' },
    scroll: { padding: 16, gap: 14, paddingBottom: 40 },
    heading: { fontWeight: '700', color: '#1565C0' },
    subheading: { color: '#757575', marginBottom: 4 },
    card: { borderRadius: 12, backgroundColor: '#FFFFFF' },
    cardContent: { gap: 8 },
    sectionHeader: { fontWeight: '600', color: '#212121', marginBottom: 6 },
    input: { backgroundColor: '#FFFFFF' },
    row: { flexDirection: 'row', gap: 10 },
    half: { flex: 1 },
    prohibitedBanner: { backgroundColor: '#FFEBEE', borderRadius: 8 },
    verdictBox: {
        padding: 12,
        borderRadius: 8,
        marginTop: 8,
    },
    verdictFair: {
        backgroundColor: '#E8F5E9',
        borderColor: '#4CAF50',
        borderWidth: 1,
    },
    verdictWarning: {
        backgroundColor: '#FFF8E1',
        borderColor: '#FFA000',
        borderWidth: 1,
    },
    verdictHeader: {
        flexDirection: 'row',
        marginBottom: 6,
    },
    verdictChip: { alignSelf: 'flex-start' },
    verdictChipFair: { backgroundColor: '#C8E6C9' },
    verdictChipWarning: { backgroundColor: '#FFE082' },
    verdictReason: { color: '#424242', fontWeight: '500' },
    suggestedTitle: { fontWeight: '700', color: '#616161', marginBottom: 4 },
    submitBtn: { borderRadius: 8, marginTop: 8 },
});
