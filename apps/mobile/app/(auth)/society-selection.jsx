import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    Animated,
    Easing,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput,
    View,
    useWindowDimensions,
} from 'react-native';
import { ActivityIndicator, Button, Dialog, Portal, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { normalizeLocale, setAppLanguage, translateIfKnown } from '../../src/i18n';
import { societyService } from '../../src/services/society';
import { useAuthStore } from '../../src/store/auth';
import { Apartment3DScene } from '../../src/components/Apartment3DScene';
import TranslatedText from '../../src/components/TranslatedText';

const LANGUAGES = [
    { code: 'en', label: 'English', short: 'EN' },
    { code: 'te', label: 'తెలుగు', short: 'తె' },
    { code: 'hi', label: 'हिंदी', short: 'हिं' },
];

const FEATURE_CALLOUTS = [
    { icon: 'account-group-outline', label: 'Visitor Management', side: 'leftUpper' },
    { icon: 'receipt-text-outline', label: 'Society Billing', side: 'leftLower' },
    { icon: 'wrench-outline', label: 'Service Requests', side: 'rightUpper' },
    { icon: 'calendar-star-outline', label: 'Community Events', side: 'rightLower' },
];

function webBlur(px) {
    if (Platform.OS !== 'web')
        return null;
    return { backdropFilter: `blur(${px}px)` };
}

export default function SocietySelectionScreen() {
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { width, height } = useWindowDimensions();
    const isExtraCompact = width < 380;
    const isCompact = width < 768;
    const isWide = width >= 900;
    const isShortPhone = !isWide && height < 720;
    const calloutFloat = useRef(new Animated.Value(0)).current;
    const [reducedMotion, setReducedMotion] = useState(false);

    const setSelectedSociety = useAuthStore((state) => state.setSelectedSociety);
    const [isSceneActive, setIsSceneActive] = useState(true);
    const [step, setStep] = useState(1);
    const [states, setStates] = useState([]);
    const [cities, setCities] = useState([]);
    const [societies, setSocieties] = useState([]);
    const [societyQuery, setSocietyQuery] = useState('');
    const [selectedState, setSelectedState] = useState('');
    const [selectedCity, setSelectedCity] = useState('');
    const [selectedSocietyId, setSelectedSocietyId] = useState('');
    const [statePickerVisible, setStatePickerVisible] = useState(false);
    const [cityPickerVisible, setCityPickerVisible] = useState(false);
    const [loadingStates, setLoadingStates] = useState(true);
    const [loadingCities, setLoadingCities] = useState(false);
    const [loadingSocieties, setLoadingSocieties] = useState(false);
    const [error, setError] = useState('');
    const [helperBanner, setHelperBanner] = useState('');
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

    useFocusEffect(useCallback(() => {
        setIsSceneActive(true);
        return () => {
            setIsSceneActive(false);
        };
    }, []));

    useEffect(() => {
        let mounted = true;
        if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
            if (mounted)
                setReducedMotion(Boolean(mq.matches));
        }
        else if (AccessibilityInfo?.isReduceMotionEnabled) {
            AccessibilityInfo.isReduceMotionEnabled()
                .then((enabled) => {
                    if (mounted)
                        setReducedMotion(Boolean(enabled));
                })
                .catch(() => {});
        }
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        if (!isWide || !isSceneActive || reducedMotion)
            return undefined;
        calloutFloat.setValue(0);
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(calloutFloat, {
                    toValue: 1,
                    duration: 3200,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
                Animated.timing(calloutFloat, {
                    toValue: 0,
                    duration: 3200,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
            ])
        );
        loop.start();
        return () => {
            loop.stop();
        };
    }, [calloutFloat, isSceneActive, isWide, reducedMotion]);

    async function selectState(state) {
        setSelectedState(state);
        setSelectedCity('');
        setSelectedSocietyId('');
        setSocietyQuery('');
        setCities([]);
        setSocieties([]);
        setStep(2);
        setStatePickerVisible(false);
        setError('');
        setHelperBanner('');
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
        setSocietyQuery('');
        setSocieties([]);
        setStep(3);
        setCityPickerVisible(false);
        setError('');
        setHelperBanner('');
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
        setHelperBanner('');
        if (step === 3) {
            setStep(2);
            setSelectedSocietyId('');
            setSocietyQuery('');
        }
        else if (step === 2) {
            setStep(1);
            setSelectedState('');
            setSelectedCity('');
            setCities([]);
            setSocieties([]);
            setSelectedSocietyId('');
            setSocietyQuery('');
        }
    }

    function continueToLogin() {
        const selectedSociety = societies.find((society) => society.id === selectedSocietyId);
        if (!selectedSociety) {
            setHelperBanner(t('Select your State, City, and Apartment to continue.'));
            return;
        }
        setIsSceneActive(false);
        setSelectedSociety(selectedSociety);
        router.replace('/(auth)/login');
    }

    function handleQuickHint(text) {
        setHelperBanner((prev) => (prev === text ? '' : text));
    }

    const selectedSociety = societies.find((society) => society.id === selectedSocietyId);
    const sceneLabel = (selectedSociety?.name ? translateIfKnown(selectedSociety.name, selectedSociety.name) : '')
        || [selectedCity, selectedState].filter(Boolean).map((p) => translateIfKnown(p, p)).join(', ')
        || t('societySelection.subtitle');

    const filteredSocieties = useMemo(() => {
        const query = societyQuery.trim().toLowerCase();
        if (!query)
            return societies;
        return societies.filter((society) => (
            society.name?.toLowerCase().includes(query)
            || translateIfKnown(society.name, society.name).toLowerCase().includes(query)
            || society.address?.toLowerCase().includes(query)
            || translateIfKnown(society.address, society.address).toLowerCase().includes(query)
        ));
    }, [societies, societyQuery, currentLang]);

    // Fits header + visible tower window + frosted card + bottom dock inside one phone screen without scrolling
    const mobileTowerWindow = isShortPhone
        ? (step === 3 ? 36 : 82)
        : isExtraCompact
            ? (step === 3 ? 46 : 98)
            : (step === 3 ? 58 : Math.round(Math.min(156, Math.max(92, height * 0.17))));

    const renderStepHeader = () => (
      <View style={styles.stepsRow}>
        {[1, 2, 3].map((number, index) => {
            const active = step >= number;
            const current = step === number;
            return (
              <React.Fragment key={number}>
                {index > 0 ? (
                  <View style={[styles.stepConnector, step >= number && styles.stepConnectorActive]}/>
                ) : null}
                <View style={styles.stepItem}>
                  <View style={[styles.stepDot, styles.stepDotDark, active && styles.stepDotActive]}>
                    <Text style={[styles.stepNumber, styles.stepNumberDark, active && styles.stepNumberActive]}>
                      {number}
                    </Text>
                  </View>
                  <Text
                    style={[styles.stepLabel, styles.stepLabelDark, current && styles.stepLabelCurrentDark]}
                    numberOfLines={1}
                  >
                    {t(`societySelection.step${number}`)}
                  </Text>
                </View>
              </React.Fragment>
            );
        })}
      </View>
    );

    const renderSelectionBody = () => (
      <>
        {isWide ? (
          <>
            <Text variant="titleLarge" style={styles.cardTitleDark}>
              {t('societySelection.title')}
            </Text>
            {renderStepHeader()}
          </>
        ) : (
          <View style={styles.mobileCardHeader}>
            <Text variant={isExtraCompact ? 'titleLarge' : 'headlineSmall'} style={styles.cardTitleLight}>
              {t('societySelection.title')}
            </Text>
            <View style={styles.mobileStepPills}>
              {[1, 2, 3].map((num, idx) => (
                <React.Fragment key={num}>
                  {idx > 0 ? <Text style={styles.mobileStepDotSep}>•</Text> : null}
                  <Text style={[styles.mobileStepLabel, step === num && styles.mobileStepLabelActive]}>
                    {t(`societySelection.step${num}`)}
                  </Text>
                </React.Fragment>
              ))}
            </View>
          </View>
        )}

        <View style={styles.fieldGroup}>
          <Pressable
            onPress={() => setStatePickerVisible(true)}
            disabled={loadingStates || states.length === 0}
            style={[
                isWide ? styles.dropdownDark : styles.dropdownLight,
                isExtraCompact && styles.dropdownCompact,
            ]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons
              name="map-marker-outline"
              size={19}
              color={isWide ? '#93C5FD' : '#475569'}
            />
            <TranslatedText
              style={[
                  isWide ? styles.dropdownTextDark : styles.dropdownTextLight,
                  !selectedState && (isWide ? styles.dropdownPlaceholderDark : styles.dropdownPlaceholderLight),
              ]}
              numberOfLines={1}
            >
              {selectedState || (loadingStates ? t('societySelection.loadingStates') : t('societySelection.chooseState'))}
            </TranslatedText>
            {loadingStates
              ? <ActivityIndicator size="small" color={isWide ? '#93C5FD' : '#2563EB'}/>
              : <MaterialCommunityIcons name="chevron-down" size={20} color={isWide ? '#94A3B8' : '#64748B'}/>}
          </Pressable>

          <Pressable
            onPress={() => {
                if (step > 1 && selectedState) {
                    setCityPickerVisible(true);
                }
                else {
                    setStatePickerVisible(true);
                }
            }}
            disabled={loadingStates || (step > 1 && (loadingCities || cities.length === 0))}
            style={[
                isWide ? styles.dropdownDark : styles.dropdownLight,
                isExtraCompact && styles.dropdownCompact,
                step === 1 && styles.dropdownMuted,
            ]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons
              name="map-marker-radius-outline"
              size={19}
              color={isWide ? '#93C5FD' : '#475569'}
            />
            <TranslatedText
              style={[
                  isWide ? styles.dropdownTextDark : styles.dropdownTextLight,
                  !selectedCity && (isWide ? styles.dropdownPlaceholderDark : styles.dropdownPlaceholderLight),
              ]}
              numberOfLines={1}
            >
              {selectedCity || (loadingCities ? t('societySelection.loadingCities') : t('societySelection.chooseCity'))}
            </TranslatedText>
            {loadingCities
              ? <ActivityIndicator size="small" color={isWide ? '#93C5FD' : '#2563EB'}/>
              : <MaterialCommunityIcons name="chevron-down" size={20} color={isWide ? '#94A3B8' : '#64748B'}/>}
          </Pressable>

          {step < 3 ? (
            <Pressable
              onPress={() => {
                  if (!selectedState) {
                      setStatePickerVisible(true);
                  }
                  else if (!selectedCity) {
                      setCityPickerVisible(true);
                  }
              }}
              style={[
                  isWide ? styles.dropdownDark : styles.dropdownLight,
                  isExtraCompact && styles.dropdownCompact,
                  styles.dropdownMuted,
              ]}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons
                name="office-building-outline"
                size={19}
                color={isWide ? '#94A3B8' : '#64748B'}
              />
              <Text
                style={isWide ? styles.dropdownPlaceholderDark : styles.dropdownPlaceholderLight}
                numberOfLines={1}
              >
                {t('societySelection.apartment')}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {loadingStates || loadingCities || loadingSocieties ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={isWide ? '#93C5FD' : '#2563EB'}/>
            <Text style={isWide ? styles.loadingTextDark : styles.loadingTextLight}>
              {t('societySelection.loading')}
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.messageBox}>
            <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#DC2626"/>
            <Text style={styles.errorText}>{error}</Text>
            {step === 1 ? (
              <Button compact onPress={loadStates} textColor="#2563EB">
                {t('societySelection.retry')}
              </Button>
            ) : null}
          </View>
        ) : null}

        {step === 1 && !loadingStates && !error && states.length === 0 ? (
          <Text style={isWide ? styles.emptyTextDark : styles.emptyTextLight}>
            {t('societySelection.noStates')}
          </Text>
        ) : null}
        {step === 2 && !loadingCities && !error && cities.length === 0 ? (
          <Text style={isWide ? styles.emptyTextDark : styles.emptyTextLight}>
            {t('societySelection.noCities')}
          </Text>
        ) : null}

        {step === 3 ? (
          <View style={styles.societySection}>
            {societies.length > 2 ? (
              <View style={isWide ? styles.searchBoxDark : styles.searchBoxLight}>
                <MaterialCommunityIcons name="magnify" size={18} color={isWide ? '#94A3B8' : '#64748B'}/>
                <TextInput
                  value={societyQuery}
                  onChangeText={setSocietyQuery}
                  placeholder={t('societySelection.apartment')}
                  placeholderTextColor={isWide ? '#94A3B8' : '#64748B'}
                  style={isWide ? styles.searchInputDark : styles.searchInputLight}
                />
              </View>
            ) : null}
            {loadingSocieties ? null : filteredSocieties.length === 0 ? (
              <Text style={isWide ? styles.emptyTextDark : styles.emptyTextLight}>
                {t('societySelection.noSocieties')}
              </Text>
            ) : (
              <ScrollView nestedScrollEnabled style={styles.societyList} contentContainerStyle={styles.societyListContent}>
                {filteredSocieties.map((society) => {
                    const isSelected = society.id === selectedSocietyId;
                    const cityAndState = [society.city, society.state].filter(Boolean).join(', ');
                    const addressIsLocation = society.address?.trim().toLowerCase() === cityAndState.toLowerCase();
                    const locationParts = addressIsLocation ? [society.city, society.state] : [society.address, society.city, society.state];
                    const location = locationParts
                        .filter((part) => part)
                        .map((part) => translateIfKnown(part, part))
                        .join(', ');
                    return (
                      <Pressable
                        key={society.id}
                        onPress={() => {
                            setSelectedSocietyId(society.id);
                            setHelperBanner('');
                        }}
                        style={[
                            isWide ? styles.societyCardDark : styles.societyCardLight,
                            isSelected && (isWide ? styles.societyCardDarkSelected : styles.societyCardLightSelected),
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                      >
                        <View
                          style={[
                              styles.societyIcon,
                              isWide && styles.societyIconDark,
                              isSelected && styles.societyIconSelected,
                          ]}
                        >
                          <MaterialCommunityIcons
                            name="home-city-outline"
                            size={20}
                            color={isSelected ? '#FFFFFF' : isWide ? '#93C5FD' : '#2563EB'}
                          />
                        </View>
                        <View style={styles.societyCopy}>
                          <TranslatedText style={isWide ? styles.societyNameDark : styles.societyNameLight} numberOfLines={1}>
                            {society.name}
                          </TranslatedText>
                          <TranslatedText style={isWide ? styles.societyLocDark : styles.societyLocLight} numberOfLines={1}>
                            {location}
                          </TranslatedText>
                        </View>
                        <MaterialCommunityIcons
                          name={isSelected ? 'check-circle' : 'circle-outline'}
                          size={20}
                          color={isSelected ? '#3B82F6' : isWide ? '#64748B' : '#94A3B8'}
                        />
                      </Pressable>
                    );
                })}
              </ScrollView>
            )}
          </View>
        ) : null}

        {helperBanner ? (
          <View style={styles.helperBanner}>
            <MaterialCommunityIcons name="information-outline" size={16} color={isWide ? '#93C5FD' : '#1D4ED8'}/>
            <Text style={isWide ? styles.helperTextDark : styles.helperTextLight}>{helperBanner}</Text>
          </View>
        ) : null}

        <Button
          mode="contained"
          onPress={continueToLogin}
          disabled={step === 3 && !selectedSociety}
          buttonColor="#2563EB"
          textColor="#FFFFFF"
          style={styles.continueButton}
          contentStyle={styles.continueContent}
          labelStyle={styles.continueLabel}
        >
          {t('societySelection.continue')}
        </Button>
      </>
    );

    return (
      <ScrollView
        style={styles.scrollRoot}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.heroStage, { minHeight: height }]}>
          <View style={styles.heroBackdrop} pointerEvents="none">
            {isSceneActive ? (
              <Apartment3DScene
                selectedLabel={sceneLabel}
                isActive={isSceneActive}
                compact={isCompact}
                stageWidth={width}
                stageHeight={height}
                asBackground
              />
            ) : null}
            <View style={isWide ? styles.desktopLeftVeil : styles.mobileSkyVeil}/>
          </View>

          {isWide ? (
            <View style={styles.desktopWrap}>
              <View style={styles.desktopHeaderRow}>
                <View style={styles.navLeft}>
                  <View style={styles.logoBadge}>
                    <MaterialCommunityIcons name="shield-lock-outline" size={22} color="#FFFFFF"/>
                  </View>
                  <View>
                    <Text style={styles.navBrandTitle}>OneSociety</Text>
                    <Text style={styles.navBrandSubtitle}>{t('societySelection.subtitle')}</Text>
                  </View>
                </View>

                <View style={styles.navRight}>
                  {step > 1 ? (
                    <Pressable onPress={goBack} style={[styles.backPillDark, webBlur(12)]} accessibilityRole="button">
                      <MaterialCommunityIcons name="arrow-left" size={16} color="#93C5FD"/>
                      <Text style={styles.backTextDark}>{t('societySelection.back')}</Text>
                    </Pressable>
                  ) : null}
                  <View style={[styles.languageGroupDark, webBlur(12)]}>
                    {LANGUAGES.map((language) => (
                      <Pressable
                        key={language.code}
                        onPress={() => setAppLanguage(language.code)}
                        style={[styles.languageChip, currentLang === language.code && styles.languageChipActiveDark]}
                      >
                        <Text
                          style={[
                              styles.languageTextDark,
                              currentLang === language.code && styles.languageTextActiveDark,
                          ]}
                        >
                          {language.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              <View style={styles.desktopHeroContent}>
                <View style={styles.desktopLeftCol}>
                  <Text style={styles.heroHeadline}>{t('Your Community,\nAll in One Place.')}</Text>
                  <Text style={styles.heroSubheadline}>{t('societySelection.description')}</Text>

                  <View style={[styles.desktopGlassCard, webBlur(18)]}>
                    {renderSelectionBody()}
                  </View>
                </View>

                <View style={styles.desktopRightCol} pointerEvents="box-none">
                  <View style={styles.calloutGrid}>
                    <View style={styles.calloutColumnLeft}>
                      {FEATURE_CALLOUTS.filter((item) => item.side.startsWith('left')).map((item, idx) => {
                          const floatY = calloutFloat.interpolate({
                              inputRange: [0, 1],
                              outputRange: idx === 0 ? [0, -6] : [0, 5],
                          });
                          return (
                            <Animated.View
                              key={item.label}
                              style={[
                                  styles.calloutPill,
                                  idx === 0 ? styles.calloutOffsetUpperLeft : styles.calloutOffsetLowerLeft,
                                  !reducedMotion && { transform: [{ translateY: floatY }] },
                                  webBlur(12),
                              ]}
                            >
                              <MaterialCommunityIcons name={item.icon} size={17} color="#E2E8F0"/>
                              <Text style={styles.calloutText}>{t(item.label)}</Text>
                            </Animated.View>
                          );
                      })}
                    </View>
                    <View style={styles.calloutColumnRight}>
                      {FEATURE_CALLOUTS.filter((item) => item.side.startsWith('right')).map((item, idx) => {
                          const floatY = calloutFloat.interpolate({
                              inputRange: [0, 1],
                              outputRange: idx === 0 ? [0, 6] : [0, -5],
                          });
                          return (
                            <Animated.View
                              key={item.label}
                              style={[
                                  styles.calloutPill,
                                  idx === 0 ? styles.calloutOffsetUpperRight : styles.calloutOffsetLowerRight,
                                  !reducedMotion && { transform: [{ translateY: floatY }] },
                                  webBlur(12),
                              ]}
                            >
                              <MaterialCommunityIcons name={item.icon} size={17} color="#E2E8F0"/>
                              <Text style={styles.calloutText}>{t(item.label)}</Text>
                            </Animated.View>
                          );
                      })}
                    </View>
                  </View>
                </View>
              </View>
            </View>
          ) : (
            <View
              style={[
                  styles.mobileWrap,
                  isExtraCompact && styles.mobileWrapCompact,
                  {
                      paddingTop: Math.max(insets.top + 8, isExtraCompact ? 12 : 16),
                      paddingBottom: Math.max(insets.bottom + 10, 16),
                  },
              ]}
            >
              <View style={styles.mobileHeaderRow}>
                <View style={styles.mobileBrandGroup}>
                  <View style={[styles.logoBadge, isExtraCompact && styles.logoBadgeCompact]}>
                    <MaterialCommunityIcons name="shield-lock-outline" size={isExtraCompact ? 19 : 22} color="#FFFFFF"/>
                  </View>
                  <View style={styles.brandCopy}>
                    <Text variant={isExtraCompact ? 'titleMedium' : 'titleLarge'} style={styles.mobileBrandTitle}>
                      OneSociety
                    </Text>
                    <Text style={styles.mobileBrandSubtitle} numberOfLines={1}>
                      {t('societySelection.subtitle')}
                    </Text>
                  </View>
                </View>

                <View style={styles.mobileUtilityRight}>
                  {step > 1 ? (
                    <Pressable onPress={goBack} style={styles.backIconPill} accessibilityRole="button">
                      <MaterialCommunityIcons name="arrow-left" size={18} color="#F8FAFC"/>
                    </Pressable>
                  ) : null}
                  <View style={styles.languageGroupCompact}>
                    {LANGUAGES.map((language) => (
                      <Pressable
                        key={language.code}
                        onPress={() => setAppLanguage(language.code)}
                        style={[styles.langChipMini, currentLang === language.code && styles.langChipMiniActive]}
                      >
                        <Text
                          style={[
                              styles.langMiniText,
                              currentLang === language.code && styles.langMiniTextActive,
                          ]}
                        >
                          {language.short}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              <View style={{ height: mobileTowerWindow }}/>

              <View
                style={[
                    styles.mobileWhiteCard,
                    isExtraCompact && styles.mobileGlassCardCompact,
                    webBlur(16),
                ]}
              >
                {renderSelectionBody()}
              </View>

              <View style={styles.mobileDockSpacer}/>

              <View style={[styles.mobileBottomDock, webBlur(14)]}>
                <Pressable
                  onPress={() => setStatePickerVisible(true)}
                  style={styles.dockTile}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons name="office-building-outline" size={18} color="#E2E8F0"/>
                  <Text style={styles.dockTileLabel} numberOfLines={1}>
                    {t('societySelection.step3')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                      if (selectedSociety) {
                          continueToLogin();
                      }
                      else {
                          handleQuickHint(t('Choose your State, City & Apartment above to open Login.'));
                      }
                  }}
                  style={styles.dockTile}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons name="lock-outline" size={18} color="#E2E8F0"/>
                  <Text style={styles.dockTileLabel} numberOfLines={1}>{t('Login')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleQuickHint(t('Tap Choose State, pick City, then select your Apartment to get started.'))}
                  style={styles.dockTile}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons name="headset" size={18} color="#E2E8F0"/>
                  <Text style={styles.dockTileLabel} numberOfLines={1}>{t('Support')}</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <Portal>
          <Dialog visible={statePickerVisible} onDismiss={() => setStatePickerVisible(false)} style={styles.dialog}>
            <Dialog.Title>{t('societySelection.chooseState')}</Dialog.Title>
            <Dialog.ScrollArea style={styles.dialogScroll}>
              <ScrollView>
                {states.map((state) => (
                  <Pressable key={state} onPress={() => selectState(state)} style={styles.optionRow}>
                    <TranslatedText style={styles.optionText}>{state}</TranslatedText>
                    {selectedState === state ? <MaterialCommunityIcons name="check" size={20} color="#2563EB"/> : null}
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
                    <TranslatedText style={styles.optionText}>{city}</TranslatedText>
                    {selectedCity === city ? <MaterialCommunityIcons name="check" size={20} color="#2563EB"/> : null}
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
    scrollRoot: { flex: 1, backgroundColor: '#070E1A' },
    container: { flexGrow: 1, backgroundColor: '#070E1A' },
    heroStage: {
        position: 'relative',
        flexGrow: 1,
        width: '100%',
        overflow: 'hidden',
        backgroundColor: '#091428',
    },
    heroBackdrop: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 0,
    },
    desktopLeftVeil: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        width: '48%',
        backgroundColor: 'rgba(7, 14, 28, 0.34)',
    },
    mobileSkyVeil: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(8, 16, 32, 0.14)',
    },

    // Desktop Layout
    desktopWrap: {
        flex: 1,
        width: '100%',
        maxWidth: 1240,
        alignSelf: 'center',
        paddingHorizontal: 32,
        paddingTop: 22,
        paddingBottom: 28,
        zIndex: 2,
        justifyContent: 'space-between',
    },
    desktopHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        paddingVertical: 4,
    },
    navLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    navBrandTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', letterSpacing: -0.2 },
    navBrandSubtitle: { color: '#CBD5E1', fontSize: 12, fontWeight: '500', marginTop: 1 },
    navRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    backPillDark: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 12,
        backgroundColor: 'rgba(15, 28, 52, 0.62)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.28)',
    },
    backTextDark: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
    languageGroupDark: {
        flexDirection: 'row',
        padding: 4,
        borderRadius: 12,
        backgroundColor: 'rgba(15, 28, 52, 0.60)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.26)',
        gap: 4,
    },
    languageChip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8 },
    languageChipActiveDark: { backgroundColor: '#2563EB' },
    languageTextDark: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '700' },
    languageTextActiveDark: { color: '#FFFFFF' },

    desktopHeroContent: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 18,
        gap: 28,
    },
    desktopLeftCol: { width: '46%', maxWidth: 510, gap: 14 },
    heroHeadline: {
        color: '#FFFFFF',
        fontSize: 42,
        lineHeight: 48,
        fontWeight: '900',
        letterSpacing: -0.7,
    },
    heroSubheadline: { color: '#E2E8F0', fontSize: 15, lineHeight: 22, marginBottom: 6 },
    desktopGlassCard: {
        padding: 24,
        borderRadius: 22,
        backgroundColor: 'rgba(15, 28, 52, 0.64)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.28)',
        gap: 16,
    },
    desktopRightCol: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' },
    calloutGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingLeft: 4,
        paddingRight: 8,
        minHeight: 380,
    },
    calloutColumnLeft: { gap: 92, alignItems: 'flex-start' },
    calloutColumnRight: { gap: 104, alignItems: 'flex-end' },
    calloutPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 12,
        backgroundColor: 'rgba(15, 28, 52, 0.62)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.22)',
    },
    calloutOffsetUpperLeft: { marginLeft: 0 },
    calloutOffsetLowerLeft: { marginLeft: 12 },
    calloutOffsetUpperRight: { marginRight: 16, marginTop: 24 },
    calloutOffsetLowerRight: { marginRight: 0 },
    calloutText: { color: '#F1F5F9', fontSize: 12.5, fontWeight: '700' },

    // Shared Card Internals (Translucent Dark Frosted Theme across Desktop & Mobile)
    logoBadge: {
        width: 40,
        height: 40,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#2563EB',
    },
    logoBadgeCompact: { width: 36, height: 36, borderRadius: 10 },
    brandCopy: { flex: 1 },
    cardTitleDark: { color: '#FFFFFF', fontWeight: '800' },
    cardTitleLight: { color: '#0F172A', fontWeight: '900', textAlign: 'center' },

    stepsRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
    stepItem: { alignItems: 'center', gap: 5 },
    stepConnector: { flex: 1, height: 2, backgroundColor: 'rgba(148, 163, 184, 0.32)', marginHorizontal: 6, marginBottom: 16 },
    stepConnectorActive: { backgroundColor: '#2563EB' },
    stepDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
    stepDotDark: { backgroundColor: 'rgba(51, 65, 85, 0.85)', borderWidth: 1, borderColor: 'rgba(148, 163, 184, 0.35)' },
    stepDotActive: { backgroundColor: '#2563EB', borderColor: '#60A5FA' },
    stepNumber: { fontSize: 12, fontWeight: '800' },
    stepNumberDark: { color: '#CBD5E1' },
    stepNumberActive: { color: '#FFFFFF' },
    stepLabel: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
    stepLabelDark: { color: '#94A3B8' },
    stepLabelCurrentDark: { color: '#FFFFFF', fontWeight: '800' },

    fieldGroup: { gap: 8 },
    dropdownDark: {
        minHeight: 46,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.30)',
        borderRadius: 11,
        paddingHorizontal: 13,
        backgroundColor: 'rgba(30, 41, 59, 0.68)',
    },
    dropdownLight: {
        minHeight: 45,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderWidth: 1.2,
        borderColor: 'rgba(203, 213, 225, 0.95)',
        borderRadius: 12,
        paddingHorizontal: 13,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
    },
    dropdownCompact: { minHeight: 42, paddingHorizontal: 11 },
    dropdownMuted: { opacity: 0.72 },
    dropdownTextDark: { flex: 1, color: '#F8FAFC', fontSize: 14, fontWeight: '600' },
    dropdownTextLight: { flex: 1, color: '#0F172A', fontSize: 14, fontWeight: '600' },
    dropdownPlaceholderDark: { flex: 1, color: '#CBD5E1', fontSize: 14 },
    dropdownPlaceholderLight: { flex: 1, color: '#64748B', fontSize: 13.5 },

    loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
    loadingTextDark: { color: '#CBD5E1', fontSize: 12.5 },
    loadingTextLight: { color: '#334155', fontSize: 12.5 },
    messageBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 9,
        borderRadius: 10,
        backgroundColor: 'rgba(254, 242, 242, 0.95)',
    },
    errorText: { flex: 1, color: '#991B1B', fontSize: 12.5 },
    emptyTextDark: { color: '#CBD5E1', fontSize: 13, paddingVertical: 6 },
    emptyTextLight: { color: '#475569', fontSize: 13, paddingVertical: 6 },

    societySection: { gap: 8 },
    searchBoxDark: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.30)',
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        paddingHorizontal: 12,
        minHeight: 42,
    },
    searchBoxLight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 11,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
        minHeight: 40,
    },
    searchInputDark: { flex: 1, color: '#F8FAFC', fontSize: 13.5, paddingVertical: 6 },
    searchInputLight: { flex: 1, color: '#0F172A', fontSize: 13.5, paddingVertical: 6 },
    societyList: { maxHeight: 225 },
    societyListContent: { gap: 8 },
    societyCardDark: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 11,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.25)',
        backgroundColor: 'rgba(30, 41, 59, 0.62)',
    },
    societyCardDarkSelected: {
        borderColor: '#3B82F6',
        backgroundColor: 'rgba(37, 99, 235, 0.28)',
    },
    societyCardLight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        borderRadius: 12,
        borderWidth: 1.2,
        borderColor: '#E2E8F0',
        backgroundColor: 'rgba(255, 255, 255, 0.96)',
    },
    societyCardLightSelected: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
    societyIcon: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
    },
    societyIconDark: { backgroundColor: 'rgba(30, 41, 59, 0.9)' },
    societyIconSelected: { backgroundColor: '#2563EB' },
    societyCopy: { flex: 1, gap: 2 },
    societyNameDark: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
    societyNameLight: { color: '#0F172A', fontSize: 13.5, fontWeight: '800' },
    societyLocDark: { color: '#CBD5E1', fontSize: 11.5 },
    societyLocLight: { color: '#475569', fontSize: 11.5 },

    helperBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 9,
        backgroundColor: 'rgba(59, 130, 246, 0.14)',
    },
    helperTextDark: { flex: 1, color: '#DBEAFE', fontSize: 12 },
    helperTextLight: { flex: 1, color: '#1E40AF', fontSize: 12 },

    continueButton: { marginTop: 2, borderRadius: 11 },
    continueContent: { minHeight: 46 },
    continueLabel: { fontSize: 14.5, fontWeight: '800' },

    // Mobile Layout
    mobileWrap: {
        flex: 1,
        width: '100%',
        maxWidth: 500,
        alignSelf: 'center',
        paddingHorizontal: 14,
        paddingTop: 14,
        paddingBottom: 16,
        zIndex: 2,
    },
    mobileWrapCompact: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
    mobileHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        paddingVertical: 4,
    },
    mobileBrandGroup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    mobileBrandTitle: { color: '#FFFFFF', fontWeight: '900' },
    mobileBrandSubtitle: { color: '#CBD5E1', fontSize: 11.5 },
    mobileUtilityRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    backIconPill: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.24)',
    },
    languageGroupCompact: {
        flexDirection: 'row',
        padding: 3,
        borderRadius: 10,
        backgroundColor: 'rgba(15, 23, 42, 0.58)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.20)',
        gap: 2,
    },
    langChipMini: { paddingHorizontal: 7, paddingVertical: 5, borderRadius: 7 },
    langChipMiniActive: { backgroundColor: '#FFFFFF' },
    langMiniText: { color: '#E2E8F0', fontSize: 11, fontWeight: '700' },
    langMiniTextActive: { color: '#0F172A' },

    mobileWhiteCard: {
        padding: 19,
        borderRadius: 22,
        backgroundColor: 'rgba(255, 255, 255, 0.90)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.78)',
        gap: 13,
        shadowColor: '#020617',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.28,
        shadowRadius: 18,
        elevation: 8,
    },
    mobileGlassCardCompact: { padding: 13, borderRadius: 18, gap: 9 },
    mobileCardHeader: { alignItems: 'center', gap: 2, marginBottom: 1 },
    mobileStepPills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    mobileStepLabel: { color: '#64748B', fontSize: 12, fontWeight: '600' },
    mobileStepLabelActive: { color: '#2563EB', fontWeight: '800' },
    mobileStepDotSep: { color: '#94A3B8', fontSize: 11 },

    mobileDockSpacer: { flex: 1, minHeight: 10 },
    mobileBottomDock: {
        flexDirection: 'row',
        gap: 8,
        padding: 5,
        borderRadius: 16,
        backgroundColor: 'rgba(12, 22, 42, 0.64)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.26)',
    },
    dockTile: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        paddingVertical: 8,
        paddingHorizontal: 6,
        borderRadius: 11,
        backgroundColor: 'rgba(30, 41, 59, 0.45)',
    },
    dockTileLabel: { color: '#E2E8F0', fontSize: 11, fontWeight: '700' },

    dialog: { borderRadius: 16, backgroundColor: '#FFFFFF' },
    dialogScroll: { maxHeight: 390, paddingHorizontal: 0 },
    optionRow: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 22,
    },
    optionText: { color: '#0F172A', fontSize: 15 },
});
