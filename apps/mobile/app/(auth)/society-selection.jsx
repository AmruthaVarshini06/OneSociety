import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Dialog, Portal, Surface, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { normalizeLocale, setAppLanguage } from '../../src/i18n';
import { societyService } from '../../src/services/society';
import { useAuthStore } from '../../src/store/auth';

const LANGUAGES = [
    { code: 'en', label: 'English' },
    { code: 'te', label: 'తెలుగు' },
    { code: 'hi', label: 'हिंदी' },
];

export default function SocietySelectionScreen() {
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const setSelectedSociety = useAuthStore((state) => state.setSelectedSociety);
    const [step, setStep] = useState(1);
    const [states, setStates] = useState([]);
    const [cities, setCities] = useState([]);
    const [societies, setSocieties] = useState([]);
    const [selectedState, setSelectedState] = useState('');
    const [selectedCity, setSelectedCity] = useState('');
    const [selectedSocietyId, setSelectedSocietyId] = useState('');
    const [statePickerVisible, setStatePickerVisible] = useState(false);
    const [cityPickerVisible, setCityPickerVisible] = useState(false);
    const [loadingStates, setLoadingStates] = useState(true);
    const [loadingCities, setLoadingCities] = useState(false);
    const [loadingSocieties, setLoadingSocieties] = useState(false);
    const [error, setError] = useState('');
    const cityRequestId = useRef(0);
    const societyRequestId = useRef(0);
    const currentLang = normalizeLocale(i18n.language);

    const loadStates = useCallback(async () => {
        setLoadingStates(true);
        setError('');
        try {
            setStates(await societyService.getStates());
        }
        catch {
            setError(t('societySelection.loadError'));
        }
        finally {
            setLoadingStates(false);
        }
    }, [t]);

    useEffect(() => {
        loadStates();
    }, [loadStates]);

    async function selectState(state) {
        setSelectedState(state);
        setSelectedCity('');
        setSelectedSocietyId('');
        setCities([]);
        setSocieties([]);
        setStep(2);
        setStatePickerVisible(false);
        setError('');
        setLoadingCities(true);
        setLoadingSocieties(false);
        const requestId = ++cityRequestId.current;
        societyRequestId.current += 1;
        try {
            const result = await societyService.getCities(state);
            if (requestId === cityRequestId.current) {
                setCities(result);
            }
        }
        catch {
            if (requestId === cityRequestId.current) {
                setError(t('societySelection.loadError'));
            }
        }
        finally {
            if (requestId === cityRequestId.current) {
                setLoadingCities(false);
            }
        }
    }

    async function selectCity(city) {
        setSelectedCity(city);
        setSelectedSocietyId('');
        setSocieties([]);
        setStep(3);
        setCityPickerVisible(false);
        setError('');
        setLoadingSocieties(true);
        const requestId = ++societyRequestId.current;
        try {
            const result = await societyService.getSocieties(selectedState, city);
            if (requestId === societyRequestId.current) {
                setSocieties(result);
            }
        }
        catch {
            if (requestId === societyRequestId.current) {
                setError(t('societySelection.loadError'));
            }
        }
        finally {
            if (requestId === societyRequestId.current) {
                setLoadingSocieties(false);
            }
        }
    }

    function goBack() {
        setError('');
        if (step === 3) {
            setStep(2);
            setSelectedSocietyId('');
        }
        else if (step === 2) {
            setStep(1);
            setSelectedState('');
            setSelectedCity('');
            setCities([]);
            setSocieties([]);
            setSelectedSocietyId('');
        }
    }

    function continueToLogin() {
        const selectedSociety = societies.find((society) => society.id === selectedSocietyId);
        if (!selectedSociety)
            return;
        setSelectedSociety(selectedSociety);
        router.replace('/(auth)/login');
    }

    const selectedSociety = societies.find((society) => society.id === selectedSocietyId);

    return (
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.innerWrap}>
          <View style={styles.utilityRow}>
            {step > 1 ? (
              <Pressable onPress={goBack} style={styles.backButton} accessibilityRole="button">
                <MaterialCommunityIcons name="arrow-left" size={19} color="#1D4ED8"/>
                <Text style={styles.backText}>{t('societySelection.back')}</Text>
              </Pressable>
            ) : <View/>}
            <View style={styles.languageGroup}>
              {LANGUAGES.map((language) => (
                <Pressable
                  key={language.code}
                  onPress={() => setAppLanguage(language.code)}
                  style={[styles.languageChip, currentLang === language.code && styles.languageChipActive]}
                >
                  <Text style={[styles.languageText, currentLang === language.code && styles.languageTextActive]}>
                    {language.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Surface style={styles.brandCard} elevation={2}>
            <View style={styles.logoBadge}>
              <MaterialCommunityIcons name="shield-lock-outline" size={27} color="#FFFFFF"/>
            </View>
            <View style={styles.brandCopy}>
              <Text variant="headlineSmall" style={styles.brandTitle}>OneSociety</Text>
              <Text style={styles.brandSubtitle}>{t('societySelection.subtitle')}</Text>
            </View>
          </Surface>

          <Surface style={styles.selectionCard} elevation={2}>
            <Text variant="headlineSmall" style={styles.title}>{t('societySelection.title')}</Text>
            <Text style={styles.description}>{t('societySelection.description')}</Text>

            <View style={styles.stepsRow}>
              {[1, 2, 3].map((number) => (
                <View key={number} style={styles.stepItem}>
                  <View style={[styles.stepDot, step >= number && styles.stepDotActive]}>
                    <Text style={[styles.stepNumber, step >= number && styles.stepNumberActive]}>{number}</Text>
                  </View>
                  <Text style={[styles.stepLabel, step === number && styles.stepLabelActive]}>
                    {t(`societySelection.step${number}`)}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('societySelection.state')}</Text>
              <Pressable
                onPress={() => setStatePickerVisible(true)}
                disabled={loadingStates || states.length === 0}
                style={styles.dropdown}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons name="map-marker-outline" size={20} color="#475569"/>
                <Text style={[styles.dropdownText, !selectedState && styles.dropdownPlaceholder]}>
                  {selectedState || (loadingStates ? t('societySelection.loadingStates') : t('societySelection.chooseState'))}
                </Text>
                {loadingStates
                  ? <ActivityIndicator size="small" color="#1D4ED8"/>
                  : <MaterialCommunityIcons name="chevron-down" size={22} color="#475569"/>}
              </Pressable>
              {step > 1 && selectedState ? (
                <>
                  <Text style={styles.fieldLabel}>{t('societySelection.city')}</Text>
                  <Pressable
                    onPress={() => setCityPickerVisible(true)}
                    disabled={loadingCities || cities.length === 0}
                    style={styles.dropdown}
                    accessibilityRole="button"
                  >
                    <MaterialCommunityIcons name="city-variant-outline" size={20} color="#475569"/>
                    <Text style={[styles.dropdownText, !selectedCity && styles.dropdownPlaceholder]}>
                      {selectedCity || (loadingCities ? t('societySelection.loadingCities') : t('societySelection.chooseCity'))}
                    </Text>
                    {loadingCities
                      ? <ActivityIndicator size="small" color="#1D4ED8"/>
                      : <MaterialCommunityIcons name="chevron-down" size={22} color="#475569"/>}
                  </Pressable>
                </>
              ) : null}
            </View>

            {loadingStates || loadingCities || loadingSocieties ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color="#1D4ED8"/>
                <Text style={styles.loadingText}>{t('societySelection.loading')}</Text>
              </View>
            ) : null}

            {error ? (
              <View style={styles.messageBox}>
                <MaterialCommunityIcons name="alert-circle-outline" size={19} color="#B91C1C"/>
                <Text style={styles.errorText}>{error}</Text>
                {step === 1 ? (
                  <Button compact onPress={loadStates} textColor="#1D4ED8">{t('societySelection.retry')}</Button>
                ) : null}
              </View>
            ) : null}

            {step === 1 && !loadingStates && !error && states.length === 0 ? (
              <Text style={styles.emptyText}>{t('societySelection.noStates')}</Text>
            ) : null}
            {step === 2 && !loadingCities && !error && cities.length === 0 ? (
              <Text style={styles.emptyText}>{t('societySelection.noCities')}</Text>
            ) : null}

            {step === 3 ? (
              <View style={styles.societySection}>
                <Text style={styles.fieldLabel}>{t('societySelection.apartment')}</Text>
                {loadingSocieties ? null : societies.length === 0 ? (
                  <Text style={styles.emptyText}>{t('societySelection.noSocieties')}</Text>
                ) : societies.map((society) => {
                    const isSelected = society.id === selectedSocietyId;
                    const cityAndState = [society.city, society.state].filter(Boolean).join(', ');
                    const addressIsLocation = society.address?.trim().toLowerCase() === cityAndState.toLowerCase();
                    const location = (addressIsLocation ? [cityAndState] : [society.address, society.city, society.state])
                        .filter((part) => part)
                        .join(', ');
                    return (
                      <Pressable
                        key={society.id}
                        onPress={() => setSelectedSocietyId(society.id)}
                        style={[styles.societyCard, isSelected && styles.societyCardSelected]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                      >
                        <View style={[styles.societyIcon, isSelected && styles.societyIconSelected]}>
                          <MaterialCommunityIcons
                            name="home-city-outline"
                            size={23}
                            color={isSelected ? '#FFFFFF' : '#1D4ED8'}
                          />
                        </View>
                        <View style={styles.societyCopy}>
                          <Text style={styles.societyName}>{society.name}</Text>
                          <Text style={styles.societyLocation}>{location}</Text>
                        </View>
                        <MaterialCommunityIcons
                          name={isSelected ? 'check-circle' : 'circle-outline'}
                          size={22}
                          color={isSelected ? '#1D4ED8' : '#94A3B8'}
                        />
                      </Pressable>
                    );
                })}
              </View>
            ) : null}

            {step === 3 ? (
              <Button
                mode="contained"
                onPress={continueToLogin}
                disabled={!selectedSociety}
                buttonColor="#1D4ED8"
                style={styles.continueButton}
                contentStyle={styles.continueContent}
                icon="arrow-right"
              >
                {t('societySelection.continue')}
              </Button>
            ) : null}
          </Surface>
        </View>

        <Portal>
          <Dialog visible={statePickerVisible} onDismiss={() => setStatePickerVisible(false)} style={styles.dialog}>
            <Dialog.Title>{t('societySelection.chooseState')}</Dialog.Title>
            <Dialog.ScrollArea style={styles.dialogScroll}>
              <ScrollView>
                {states.map((state) => (
                  <Pressable key={state} onPress={() => selectState(state)} style={styles.optionRow}>
                    <Text style={styles.optionText}>{state}</Text>
                    {selectedState === state ? <MaterialCommunityIcons name="check" size={20} color="#1D4ED8"/> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </Dialog.ScrollArea>
          </Dialog>
          <Dialog visible={cityPickerVisible} onDismiss={() => setCityPickerVisible(false)} style={styles.dialog}>
            <Dialog.Title>{t('societySelection.chooseCity')}</Dialog.Title>
            <Dialog.ScrollArea style={styles.dialogScroll}>
              <ScrollView>
                {cities.map((city) => (
                  <Pressable key={city} onPress={() => selectCity(city)} style={styles.optionRow}>
                    <Text style={styles.optionText}>{city}</Text>
                    {selectedCity === city ? <MaterialCommunityIcons name="check" size={20} color="#1D4ED8"/> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </Dialog.ScrollArea>
          </Dialog>
        </Portal>
      </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flexGrow: 1, justifyContent: 'center', backgroundColor: '#F1F5F9', padding: 18, paddingVertical: 28 },
    innerWrap: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 16 },
    utilityRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 40 },
    backButton: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 8 },
    backText: { fontSize: 14, fontWeight: '700', color: '#1D4ED8' },
    languageGroup: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, backgroundColor: '#E2E8F0' },
    languageChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9 },
    languageChipActive: { backgroundColor: '#0F172A' },
    languageText: { color: '#334155', fontSize: 12, fontWeight: '700' },
    languageTextActive: { color: '#FFFFFF' },
    brandCard: { flexDirection: 'row', alignItems: 'center', gap: 15, padding: 19, backgroundColor: '#0F172A', borderRadius: 18 },
    logoBadge: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1D4ED8' },
    brandCopy: { flex: 1 },
    brandTitle: { color: '#FFFFFF', fontWeight: '900' },
    brandSubtitle: { color: '#CBD5E1', fontSize: 13, marginTop: 3 },
    selectionCard: { padding: 22, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', gap: 15 },
    title: { color: '#0F172A', fontWeight: '900' },
    description: { color: '#475569', fontSize: 14, lineHeight: 20, marginTop: -10 },
    stepsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
    stepItem: { alignItems: 'center', gap: 6, flex: 1 },
    stepDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2E8F0' },
    stepDotActive: { backgroundColor: '#1D4ED8' },
    stepNumber: { color: '#475569', fontSize: 13, fontWeight: '800' },
    stepNumberActive: { color: '#FFFFFF' },
    stepLabel: { color: '#64748B', fontSize: 11, fontWeight: '600', textAlign: 'center' },
    stepLabelActive: { color: '#1D4ED8', fontWeight: '800' },
    fieldGroup: { gap: 8 },
    fieldLabel: { color: '#0F172A', fontSize: 14, fontWeight: '800', marginTop: 3 },
    dropdown: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 14, backgroundColor: '#FFFFFF' },
    dropdownText: { flex: 1, color: '#0F172A', fontSize: 15, fontWeight: '600' },
    dropdownPlaceholder: { color: '#64748B' },
    loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 5 },
    loadingText: { color: '#475569', fontSize: 13 },
    messageBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: '#FEF2F2' },
    errorText: { flex: 1, color: '#991B1B', fontSize: 13 },
    emptyText: { color: '#64748B', fontSize: 14, lineHeight: 20, paddingVertical: 8 },
    societySection: { gap: 10 },
    societyCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 14, borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
    societyCardSelected: { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
    societyIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#EFF6FF' },
    societyIconSelected: { backgroundColor: '#1D4ED8' },
    societyCopy: { flex: 1, gap: 3 },
    societyName: { color: '#0F172A', fontSize: 15, fontWeight: '800' },
    societyLocation: { color: '#64748B', fontSize: 12, lineHeight: 17 },
    continueButton: { marginTop: 2, borderRadius: 12 },
    continueContent: { minHeight: 48, flexDirection: 'row-reverse' },
    dialog: { borderRadius: 16, backgroundColor: '#FFFFFF' },
    dialogScroll: { maxHeight: 390, paddingHorizontal: 0 },
    optionRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22 },
    optionText: { color: '#0F172A', fontSize: 15 },
});
