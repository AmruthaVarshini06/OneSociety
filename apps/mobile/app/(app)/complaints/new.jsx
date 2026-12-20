import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Alert, Image, TouchableOpacity, Platform, Modal } from 'react-native';
import { Text, TextInput, Button, Card, Chip, Dialog, Portal, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { checkComplaintScope, getSimilarComplaints, submitComplaint, previewClassification } from '../../../src/services/complaints';
import { useTranslation } from 'react-i18next';
import TranslatedText from '../../../src/components/TranslatedText';
import { validateTextField, extractApiError } from '../../../src/utils/validation';

const CATEGORIES = [
    { label: 'Lift', icon: 'elevator-passenger' },
    { label: 'Water supply', icon: 'water' },
    { label: 'Electricity in common areas', icon: 'flash' },
    { label: 'Drainage and plumbing in common areas', icon: 'pipe-leak' },
    { label: 'Security', icon: 'shield-account' },
    { label: 'Cleanliness and garbage', icon: 'trash-can-outline' },
    { label: 'Parking', icon: 'car' },
    { label: 'Garden and landscaping', icon: 'tree' },
    { label: 'Fire safety', icon: 'fire-extinguisher' },
    { label: 'Structural issues in common areas', icon: 'wall' },
    { label: 'Clubhouse, gym, pool, and play area', icon: 'pool' },
    { label: 'Other', icon: 'dots-horizontal' },
];

const ISSUE_TEMPLATES = [
    {
        label: 'Lift not working',
        icon: 'elevator-passenger',
        category: 'Lift',
        specificArea: 'Passenger Lift 1',
        description: 'Lift is unresponsive on call and doors are not opening.',
    },
    {
        label: 'Corridor light out',
        icon: 'lightbulb-off-outline',
        category: 'Electricity in common areas',
        specificArea: '2nd Floor Corridor',
        description: 'Common corridor LED light is flickering and needs replacement.',
    },
    {
        label: 'Basement water leak',
        icon: 'pipe-leak',
        category: 'Drainage and plumbing in common areas',
        specificArea: 'Basement Parking',
        description: 'Continuous water leakage from overhead pipe onto the parking floor.',
    },
    {
        label: 'Garbage overflow',
        icon: 'trash-can-outline',
        category: 'Cleanliness and garbage',
        specificArea: 'Block Bin Area',
        description: 'Common waste bins are overflowing and need immediate clearance.',
    },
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

export default function NewComplaintScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const params = useLocalSearchParams();
    const prelinkedClusterId = params.linkToClusterId;
    const [category, setCategory] = useState('Lift');
    const [block, setBlock] = useState('B');
    const [floor, setFloor] = useState('');
    const [specificArea, setSpecificArea] = useState('');
    const [description, setDescription] = useState('');
    const [photos, setPhotos] = useState([]);
    const [linkToClusterId, setLinkToClusterId] = useState(prelinkedClusterId);
    const [scopeModalVisible, setScopeModalVisible] = useState(false);
    const [scopeResult, setScopeResult] = useState(null);
    const [similarMatches, setSimilarMatches] = useState([]);
    const [checkingSimilar, setCheckingSimilar] = useState(false);
    const [hasCheckedSimilar, setHasCheckedSimilar] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState('');
    const [aiPreview, setAiPreview] = useState(null);

    useEffect(() => {
        if (description.trim().length < 6) {
            setAiPreview(null);
            return;
        }
        const timer = setTimeout(async () => {
            try {
                const res = await previewClassification({
                    title: specificArea.trim(),
                    description: description.trim(),
                    location: `${specificArea} ${block}`,
                });
                setAiPreview(res.data);
            } catch {
                // Non-fatal preview
            }
        }, 450);
        return () => clearTimeout(timer);
    }, [description, specificArea, block]);
    const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
    const selectedCatObj = CATEGORIES.find((c) => c.label === category) || CATEGORIES[0];

    useEffect(() => {
        if (description.trim().length < 8 || specificArea.trim().length < 3) {
            setSimilarMatches([]);
            setHasCheckedSimilar(false);
            return;
        }
        const timer = setTimeout(() => {
            checkSimilarIssues();
        }, 600);
        return () => clearTimeout(timer);
    }, [category, block, specificArea, description]);

    const applyTemplate = (tpl) => {
        setCategory(tpl.category);
        setSpecificArea(tpl.specificArea);
        setDescription(tpl.description);
        setFormError('');
    };

    const resetForm = () => {
        setCategory('Lift');
        setBlock('B');
        setFloor('');
        setSpecificArea('');
        setDescription('');
        setPhotos([]);
        setLinkToClusterId(prelinkedClusterId);
        setSimilarMatches([]);
        setHasCheckedSimilar(false);
        setFormError('');
    };

    const checkSimilarIssues = async () => {
        if (!description.trim() || !specificArea.trim())
            return;
        setCheckingSimilar(true);
        try {
            const res = await getSimilarComplaints({
                category,
                block,
                specificArea,
                description,
            });
            setSimilarMatches(res.data.matches || []);
            setHasCheckedSimilar(true);
        }
        catch (err) {
            console.warn('Similar issue check failed:', err);
        }
        finally {
            setCheckingSimilar(false);
        }
    };

    const handleScopeCheckAndSubmit = async () => {
        setFormError('');
        const areaErr = validateTextField(specificArea, { required: true, label: 'Specific area', min: 2, max: 200 });
        if (areaErr) {
            const msg = t(areaErr);
            setFormError(msg);
            Alert.alert(t('Location Required'), msg);
            return;
        }
        const descErr = validateTextField(description, { required: true, label: 'Description', min: 5, max: 2000 });
        if (descErr) {
            const msg = t(descErr);
            setFormError(msg);
            Alert.alert(t('Description Required'), msg);
            return;
        }
        if (photos.length === 0) {
            const msg = t('Please add at least 1 photo for evidence.');
            setFormError(msg);
            Alert.alert(t('Photo Required'), msg);
            return;
        }
        if (photos.length > 6) {
            const msg = t('Maximum 6 photos allowed.');
            setFormError(msg);
            Alert.alert(t('Photo Limit'), msg);
            return;
        }
        setSubmitting(true);
        try {
            const res = await submitComplaint({
                title: specificArea.trim(),
                category,
                location: {
                    block: block === 'NONE' ? undefined : block,
                    floor: floor.trim() || undefined,
                    specificArea: specificArea.trim(),
                },
                description: description.trim(),
                photos,
                linkToClusterId,
            });
            const aiCat = res.data.aiClassification?.category || category;
            const confPct = res.data.aiClassification?.confidence ? Math.round(res.data.aiClassification.confidence * 100) : null;
            const routedCnt = res.data.routing?.notifiedCount ?? 0;
            Alert.alert(
                t('Complaint Submitted'),
                t('Complaint #{{num}} logged! AI classified as {{cat}}{{conf}} • Routed to {{count}} active {{role}} worker(s).', {
                    num: res.data.complaint.complaintNumber,
                    cat: t(aiCat),
                    conf: confPct ? ` (${confPct}%)` : '',
                    count: routedCnt,
                    role: t(aiCat),
                }),
                [
                    {
                        text: t('View Issue'),
                        onPress: () => router.replace(`/(app)/complaints/${res.data.cluster._id}`),
                    },
                ]
            );
            router.replace(`/(app)/complaints/${res.data.cluster._id}`);
        }
        catch (err) {
            if (err.response?.data?.isScopeError) {
                setScopeResult(err.response.data);
                setScopeModalVisible(true);
            }
            else {
                const { message } = extractApiError(err, t('Failed to submit complaint.'));
                setFormError(message);
                Alert.alert(t('Error'), message);
            }
        }
        finally {
            setSubmitting(false);
        }
    };

    const pickFromNativeGallery = async () => {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
            Alert.alert(t('Permission Needed'), t('Please allow photo library access to attach evidence.'));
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
            Alert.alert(t('Permission Needed'), t('Please allow camera access to take a photo.'));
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
                const picked = files.slice(0, remaining);
                try {
                    const dataUrls = await Promise.all(picked.map(readCompressedDataUrl));
                    setPhotos((prev) => [...prev, ...dataUrls].slice(0, 5));
                    setFormError('');
                }
                catch {
                    setFormError(t('Could not read the selected photo. Please try another image.'));
                }
            };
            input.click();
            return;
        }
        Alert.alert(t('Add Photo Evidence'), t('Choose how you want to add a photo'), [
            { text: t('Take Photo'), onPress: takeNativePhoto },
            { text: t('Choose from Gallery'), onPress: pickFromNativeGallery },
            { text: t('Cancel'), style: 'cancel' },
        ]);
    };

    const removePhoto = (index) => {
        setPhotos(photos.filter((_, i) => i !== index));
    };

    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.innerWrap}>
          <View style={styles.heroCard}>
            <View style={styles.heroIconBox}>
              <MaterialCommunityIcons name="alert-circle-outline" size={26} color="#FFFFFF"/>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="titleLarge" style={styles.heroTitle}>{t('Report a Common-Area Issue')}</Text>
              <Text style={styles.heroSub}>
                {t('AI automatically groups duplicate reports and prioritizes urgent society repairs.')}
              </Text>
            </View>
          </View>

          <View style={styles.alertsRow}>
            <View style={styles.scopeBanner}>
              <MaterialCommunityIcons name="office-building-outline" size={20} color="#1D4ED8"/>
              <Text style={styles.scopeText}>
                {t('Common Areas Only: Personal flat repairs are handled via ServiceHub.')}
              </Text>
            </View>
          </View>

          {formError ? (
            <View style={styles.errorBanner}>
              <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
              <Text style={styles.errorText}>{formError}</Text>
            </View>
          ) : null}

          <View style={styles.templateSection}>
            <Text style={styles.subLabel}>{t('Quick Fill Common Issues')}</Text>
            <View style={styles.templateRow}>
              {ISSUE_TEMPLATES.map((tpl) => (
                <TouchableOpacity
                  key={tpl.label}
                  activeOpacity={0.8}
                  style={styles.templateChip}
                  onPress={() => applyTemplate(tpl)}
                >
                  <MaterialCommunityIcons name={tpl.icon} size={14} color="#B45309"/>
                  <Text style={styles.templateChipText}>{t(tpl.label)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <Card style={styles.card} mode="elevated">
            <Card.Content style={{ gap: 10 }}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>1</Text></View>
                <Text style={styles.stepTitle}>{t('Select Category *')}</Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.catSelectBtn}
                onPress={() => setCategoryPickerOpen(true)}
              >
                <View style={styles.catSelectLeft}>
                  <View style={styles.catSelectIcon}>
                    <MaterialCommunityIcons name={selectedCatObj.icon} size={20} color="#B45309"/>
                  </View>
                  <Text style={styles.catSelectLabel} numberOfLines={1}>
                    {t(selectedCatObj.label)}
                  </Text>
                </View>
                <View style={styles.catSelectRight}>
                  <Text style={styles.catChangeText}>{t('Change')}</Text>
                  <MaterialCommunityIcons name="chevron-down" size={20} color="#64748B"/>
                </View>
              </TouchableOpacity>
            </Card.Content>
          </Card>

          <Modal
            visible={categoryPickerOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setCategoryPickerOpen(false)}
          >
            <View style={styles.pickerOverlay}>
              <View style={styles.pickerCard}>
                <View style={styles.pickerHeader}>
                  <Text style={styles.pickerTitle}>{t('Select Issue Category')}</Text>
                  <TouchableOpacity style={styles.pickerCloseBtn} onPress={() => setCategoryPickerOpen(false)}>
                    <MaterialCommunityIcons name="close" size={20} color="#64748B"/>
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.pickerList} contentContainerStyle={{ gap: 6 }}>
                  {CATEGORIES.map((c) => {
                      const active = category === c.label;
                      return (
                        <TouchableOpacity
                          key={c.label}
                          activeOpacity={0.8}
                          style={[styles.pickerRow, active && styles.pickerRowActive]}
                          onPress={() => {
                              setCategory(c.label);
                              setCategoryPickerOpen(false);
                          }}
                        >
                          <View style={[styles.pickerRowIcon, active && styles.pickerRowIconActive]}>
                            <MaterialCommunityIcons name={c.icon} size={18} color={active ? '#FFFFFF' : '#475569'}/>
                          </View>
                          <Text style={[styles.pickerRowText, active && styles.pickerRowTextActive]}>
                            {t(c.label)}
                          </Text>
                          {active ? (
                            <MaterialCommunityIcons name="check-circle" size={18} color="#D97706"/>
                          ) : null}
                        </TouchableOpacity>
                      );
                  })}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Card style={styles.card} mode="elevated">
            <Card.Content style={{ gap: 12 }}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>2</Text></View>
                <Text style={styles.stepTitle}>{t('Location in Society *')}</Text>
              </View>

              <Text style={styles.subLabel}>{t('Block / Tower')}</Text>
              <View style={styles.blockRow}>
                {['A', 'B', 'C', 'D', 'NONE'].map((b) => {
                    const active = block === b;
                    return (
                      <TouchableOpacity
                        key={b}
                        activeOpacity={0.8}
                        style={[styles.blockPill, active && styles.blockPillActive]}
                        onPress={() => setBlock(b)}
                      >
                        <Text style={[styles.blockPillText, active && styles.blockPillTextActive]}>
                          {b === 'NONE' ? t('Common Area') : t('Block {{b}}', { b })}
                        </Text>
                      </TouchableOpacity>
                    );
                })}
              </View>

              <View style={styles.twoColRow}>
                <TextInput
                  label={t('Floor (optional)')}
                  placeholder={t('e.g. 2nd floor, Basement')}
                  value={floor}
                  onChangeText={setFloor}
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#1E3A8A"
                  style={styles.colInput}
                />
                <TextInput
                  label={t('Specific Location *')}
                  placeholder={t('e.g. Lift 2, Staircase light')}
                  value={specificArea}
                  onChangeText={setSpecificArea}
                  onBlur={checkSimilarIssues}
                  mode="outlined"
                  outlineColor="#CBD5E1"
                  activeOutlineColor="#1E3A8A"
                  style={styles.colInput}
                />
              </View>
            </Card.Content>
          </Card>

          <Card style={styles.card} mode="elevated">
            <Card.Content style={{ gap: 12 }}>
              <View style={styles.stepHeader}>
                <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>3</Text></View>
                <Text style={styles.stepTitle}>{t('Problem Description & Photos *')}</Text>
              </View>

              <TextInput
                label={t('Describe the issue clearly')}
                value={description}
                onChangeText={setDescription}
                onBlur={checkSimilarIssues}
                mode="outlined"
                multiline
                numberOfLines={4}
                outlineColor="#CBD5E1"
                activeOutlineColor="#1E3A8A"
                style={styles.input}
              />

              <View style={styles.aiHintRow}>
                <MaterialCommunityIcons name="robot-outline" size={16} color="#0284C7"/>
                <Text style={styles.aiHintText}>
                  {aiPreview
                    ? t('AI Detected: {{cat}} ({{conf}}% confidence) • Severity {{sev}}/5 • {{priority}} priority → routes to {{role}} workers', {
                        cat: t(aiPreview.category),
                        conf: Math.round(aiPreview.confidence * 100),
                        sev: aiPreview.severity,
                        priority: t(aiPreview.priority),
                        role: t(aiPreview.workerRole),
                    })
                    : checkingSimilar
                        ? t('Checking for similar open issues...')
                        : hasCheckedSimilar && similarMatches.length === 0
                            ? t('No duplicate open issues found — ready to submit as a new report.')
                            : t('AI automatically classifies category, severity, priority, and routes to matching workers.')}
                </Text>
                {description.trim().length > 0 && specificArea.trim().length > 0 && (
                  <TouchableOpacity onPress={checkSimilarIssues} disabled={checkingSimilar}>
                    <Text style={styles.checkNowText}>{t('Check Now')}</Text>
                  </TouchableOpacity>
                )}
              </View>

              {similarMatches.length > 0 && (
                <View style={styles.similarCard}>
                  <Text style={styles.similarHeader}>{t('Similar Open Issue Found')}</Text>
                  <Text style={styles.similarSub}>
                    {t('Link your report to increase its priority or submit separately.')}
                  </Text>
                  {similarMatches.map((m, idx) => {
                      const linked = linkToClusterId === m.cluster._id;
                      return (
                        <View key={idx} style={styles.matchItem}>
                          <View style={styles.matchRow}>
                            <Text style={styles.matchTitle}>#{m.cluster.clusterNumber} <TranslatedText style={styles.matchTitle}>{m.cluster.title}</TranslatedText></Text>
                            <Chip style={styles.matchChip} compact>
                              {t('{{count}} reports', { count: m.cluster.reportCount })}
                            </Chip>
                          </View>
                          <Text style={styles.matchReason}>
                            {m.matchReason ? (
                              <>
                                {t('Match:')} <TranslatedText style={styles.matchReason}>{m.matchReason}</TranslatedText>
                              </>
                            ) : (
                              t('{{pct}}% similar', { pct: Math.round((m.similarityScore || 0) * 100) })
                            )}
                            {m.similarityScore ? ` (${Math.round(m.similarityScore * 100)}%)` : ''}
                          </Text>
                          <TouchableOpacity
                            activeOpacity={0.8}
                            style={[styles.linkBtn, linked && styles.linkBtnActive]}
                            onPress={() => setLinkToClusterId(linked ? undefined : m.cluster._id)}
                          >
                            <Text style={[styles.linkBtnText, linked && { color: '#FFFFFF' }]}>
                              {linked ? t('Linked to this issue') : t('+ Link my report to this issue')}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      );
                  })}
                </View>
              )}

              <View style={styles.photoHeaderRow}>
                <Text style={styles.subLabel}>{t('Photo Evidence')} ({photos.length}/5) *</Text>
                {photos.length > 0 && (
                  <TouchableOpacity onPress={() => setPhotos([])}>
                    <Text style={styles.clearPhotosText}>{t('Clear All')}</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.photosContainer}>
                {photos.map((uri, idx) => (
                  <View key={idx} style={styles.photoWrapper}>
                    <Image source={{ uri }} style={styles.photoThumb}/>
                    <TouchableOpacity style={styles.removePhotoBadge} onPress={() => removePhoto(idx)}>
                      <MaterialCommunityIcons name="close" size={13} color="#FFFFFF"/>
                    </TouchableOpacity>
                  </View>
                ))}
                {photos.length < 5 && (
                  <TouchableOpacity style={styles.addPhotoButton} activeOpacity={0.8} onPress={pickPhotos}>
                    <MaterialCommunityIcons name="camera-plus-outline" size={24} color="#64748B"/>
                    <Text style={styles.addPhotoText}>{t('Add Photo')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </Card.Content>
          </Card>

          {formError ? (
            <View style={styles.errorBanner}>
              <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
              <Text style={styles.errorText}>{formError}</Text>
            </View>
          ) : null}

          <View style={styles.footerActions}>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={submitting}
              style={styles.resetBtn}
              onPress={resetForm}
            >
              <MaterialCommunityIcons name="refresh" size={18} color="#475569"/>
              <Text style={styles.resetBtnText}>{t('Reset')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={submitting}
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
              onPress={handleScopeCheckAndSubmit}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small"/>
              ) : (
                <>
                  <MaterialCommunityIcons name="send-check-outline" size={18} color="#FFFFFF"/>
                  <Text style={styles.submitBtnText}>{t('Submit Complaint')}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <Portal>
            <Dialog visible={scopeModalVisible} onDismiss={() => setScopeModalVisible(false)}>
              <Dialog.Title>{t('Flat-Internal Issue Detected')}</Dialog.Title>
              <Dialog.Content>
                <Text style={styles.modalText}>
                  {scopeResult?.message ||
                    t('This looks like a problem inside your flat. Common society funds cannot be used for internal repairs.')}
                </Text>
                <Text style={styles.modalSubText}>
                  {t('You can quickly hire a verified neighbour or professional technician on ServiceHub.')}
                </Text>
              </Dialog.Content>
              <Dialog.Actions>
                <Button onPress={() => setScopeModalVisible(false)}>{t('Dismiss')}</Button>
                <Button
                  mode="contained"
                  buttonColor="#0284C7"
                  onPress={() => {
                      setScopeModalVisible(false);
                      router.push('/(app)/services');
                  }}
                >
                  {t('Open ServiceHub')}
                </Button>
              </Dialog.Actions>
            </Dialog>
          </Portal>
        </View>
      </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 14 },
    heroCard: {
        backgroundColor: '#B45309',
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
    heroSub: { fontSize: 13, color: '#FEF3C7', marginTop: 2 },
    alertsRow: { gap: 8 },
    scopeBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
        borderRadius: 12,
        padding: 12,
    },
    scopeText: { flex: 1, color: '#1E40AF', fontWeight: '600', fontSize: 12, lineHeight: 17 },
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
    card: {
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBadge: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#1E3A8A',
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    stepTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    subLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
    categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catPill: {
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
    catPillActive: { backgroundColor: '#D97706', borderColor: '#D97706' },
    catPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    catPillTextActive: { color: '#FFFFFF' },
    blockRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    blockPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    blockPillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    blockPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
    blockPillTextActive: { color: '#FFFFFF' },
    twoColRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    colInput: { flex: 1, minWidth: 220, backgroundColor: '#FFFFFF' },
    input: { backgroundColor: '#FFFFFF' },
    aiHintRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#F0F9FF',
        padding: 10,
        borderRadius: 10,
    },
    aiHintText: { flex: 1, fontSize: 12, color: '#0369A1', fontWeight: '600' },
    checkNowText: { fontSize: 12, fontWeight: '800', color: '#0284C7', paddingHorizontal: 4 },
    templateSection: { gap: 6 },
    templateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    templateChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    templateChipText: { fontSize: 12, fontWeight: '700', color: '#92400E' },
    photoHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    clearPhotosText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
    similarCard: {
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 12,
        padding: 12,
        gap: 6,
    },
    similarHeader: { fontSize: 14, fontWeight: '800', color: '#92400E' },
    similarSub: { fontSize: 12, color: '#B45309' },
    matchItem: {
        backgroundColor: '#FFFFFF',
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#FDE68A',
        gap: 4,
    },
    matchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    matchTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B', flex: 1 },
    matchChip: { height: 24, backgroundColor: '#FEF3C7' },
    matchReason: { fontSize: 11, color: '#64748B' },
    linkBtn: {
        marginTop: 4,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#D97706',
        alignItems: 'center',
    },
    linkBtnActive: { backgroundColor: '#D97706' },
    linkBtnText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    photosContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    photoWrapper: { position: 'relative' },
    photoThumb: { width: 82, height: 82, borderRadius: 12 },
    removePhotoBadge: {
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
    addPhotoButton: {
        width: 82,
        height: 82,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#94A3B8',
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        gap: 4,
    },
    addPhotoText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
    footerActions: { flexDirection: 'row', gap: 10 },
    resetBtn: {
        height: 48,
        paddingHorizontal: 18,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    resetBtnText: { fontSize: 14, fontWeight: '700', color: '#475569' },
    submitBtn: {
        flex: 1,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#D97706',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    submitBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
    modalText: { fontSize: 14, color: '#1E293B', marginBottom: 8 },
    modalSubText: { fontSize: 12, color: '#64748B' },
    catSelectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 10,
    },
    catSelectLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    catSelectIcon: {
        width: 34,
        height: 34,
        borderRadius: 9,
        backgroundColor: '#FEF3C7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    catSelectLabel: { fontSize: 14, fontWeight: '700', color: '#0F172A', flex: 1 },
    catSelectRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    catChangeText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
    pickerOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    pickerCard: {
        width: '100%',
        maxWidth: 440,
        maxHeight: '80%',
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        padding: 16,
    },
    pickerHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    pickerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
    pickerCloseBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    pickerList: { maxHeight: 420 },
    pickerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 11,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#F8FAFC',
    },
    pickerRowActive: {
        backgroundColor: '#FFFBEB',
        borderColor: '#F59E0B',
    },
    pickerRowIcon: {
        width: 30,
        height: 30,
        borderRadius: 8,
        backgroundColor: '#E2E8F0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    pickerRowIconActive: { backgroundColor: '#D97706' },
    pickerRowText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#1E293B' },
    pickerRowTextActive: { color: '#92400E', fontWeight: '800' },
});
