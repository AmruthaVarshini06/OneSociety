import React, { useState } from 'react';
import { StyleSheet, ScrollView, View, TouchableOpacity, Modal } from 'react-native';
import { Card, Text, Button, TextInput, Switch, Divider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { submitReview } from '../../../../src/services/service-hub-reviews';
import { useTranslation } from 'react-i18next';
export default function SubmitServiceReviewScreen() {
    const { t } = useTranslation();
    const { requestId, agreementId } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [reviewType, setReviewType] = useState('FINAL');
    const [overallRating, setOverallRating] = useState(5);
    const [punctualityRating, setPunctualityRating] = useState(5);
    const [qualityRating, setQualityRating] = useState(5);
    const [behaviourRating, setBehaviourRating] = useState(5);
    const [comment, setComment] = useState('');
    const [wouldHireAgain, setWouldHireAgain] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [submittedModal, setSubmittedModal] = useState(false);
    const reviewMutation = useMutation({
        mutationFn: async () => {
            setErrorMsg('');
            return submitReview({
                agreementId: agreementId || requestId,
                reviewType,
                overallRating,
                punctualityRating,
                qualityRating,
                behaviourRating,
                comment,
                wouldHireAgain,
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['provider-reviews'] });
            setSubmittedModal(true);
        },
        onError: (err) => {
            setErrorMsg(err.response?.data?.message || err.response?.data?.error || err.message);
        },
    });
    const StarSelector = ({ label, value, onChange, icon }) => (<View style={styles.starRow}>
      <View style={styles.starLabelWrap}>
        <MaterialCommunityIcons name={icon} size={18} color="#1E3A8A"/>
        <Text variant="bodyMedium" style={styles.starLabel}>{label}</Text>
      </View>
      <View style={styles.starsGroup}>
        {[1, 2, 3, 4, 5].map((star) => (<TouchableOpacity key={star} onPress={() => onChange(star)} activeOpacity={0.7} style={styles.starBtn}>
            <MaterialCommunityIcons name={star <= value ? 'star' : 'star-outline'} size={28} color={star <= value ? '#F59E0B' : '#CBD5E1'}/>
          </TouchableOpacity>))}
        <Text style={styles.scoreBadge}>{value}/5</Text>
      </View>
    </View>);
    return (<ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.innerWrap}>
        <Card style={styles.card} mode="elevated">
          <Card.Content style={{ gap: 16 }}>
            <View style={styles.headerRow}>
              <View style={styles.headerIconBox}>
                <MaterialCommunityIcons name="star-face" size={26} color="#D97706"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="titleLarge" style={styles.headerTitle}>{t('Rate & Review Service')}</Text>
                <Text variant="bodySmall" style={styles.headerSub}>{t('Share feedback with the society community')}</Text>
              </View>
            </View>

            {errorMsg ? (<View style={styles.errorBox}>
                <MaterialCommunityIcons name="alert-circle" size={18} color="#DC2626"/>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>) : null}

            <View>
              <Text style={styles.sectionLabel}>{t('Review Type')}</Text>
              <View style={styles.pillRow}>
                {[
            { value: 'MID_SERVICE', label: t('Mid-Service Check') },
            { value: 'FINAL', label: t('Final Completion Review') },
        ].map((item) => (<TouchableOpacity key={item.value} style={[styles.typePill, reviewType === item.value && styles.typePillActive]} onPress={() => setReviewType(item.value)}>
                    <Text style={[styles.typePillText, reviewType === item.value && styles.typePillTextActive]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>))}
              </View>
            </View>

            <Divider />

            <View style={styles.ratingsBox}>
              <StarSelector label={t('Overall Experience')} value={overallRating} onChange={setOverallRating} icon="thumb-up-outline"/>
              <StarSelector label={t('Punctuality / On-Time')} value={punctualityRating} onChange={setPunctualityRating} icon="clock-check-outline"/>
              <StarSelector label={t('Work Quality')} value={qualityRating} onChange={setQualityRating} icon="sparkles"/>
              <StarSelector label={t('Behaviour & Etiquette')} value={behaviourRating} onChange={setBehaviourRating} icon="account-heart-outline"/>
            </View>

            <Divider />

            <TextInput label={t('Feedback & Comments')} value={comment} onChangeText={setComment} mode="outlined" multiline numberOfLines={4} style={{ backgroundColor: '#FFFFFF' }} placeholder={t('Describe the quality of work, punctuality, and attitude...')}/>

            {reviewType === 'FINAL' && (<View style={styles.hireAgainRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <MaterialCommunityIcons name="repeat" size={18} color="#15803D"/>
                  <Text variant="bodyMedium" style={{ fontWeight: '700', color: '#0F172A' }}>
                    {t('Would you hire this provider again?')}
                  </Text>
                </View>
                <Switch value={wouldHireAgain} onValueChange={setWouldHireAgain} color="#15803D"/>
              </View>)}

            <Button mode="contained" icon="check-circle" buttonColor="#15803D" contentStyle={{ paddingVertical: 6 }} loading={reviewMutation.isPending} onPress={() => reviewMutation.mutate()}>
              {t('Submit Review')}
            </Button>
          </Card.Content>
        </Card>
      </View>

      <Modal visible={submittedModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.successIcon}>
              <MaterialCommunityIcons name="check-decagram" size={38} color="#15803D"/>
            </View>
            <Text style={styles.modalTitle}>{t('Review Submitted')}</Text>
            <Text style={styles.modalSub}>{t('Thank you for your rating! It helps neighbours find trusted providers.')}</Text>
            <Button mode="contained" buttonColor="#1E3A8A" style={{ width: '100%', marginTop: 14 }} onPress={() => {
            setSubmittedModal(false);
            router.replace('/(app)/services/my-services');
        }}>
              {t('Done')}
            </Button>
          </View>
        </View>
      </Modal>
    </ScrollView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 760, alignSelf: 'center' },
    card: { borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    headerIconBox: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#FEF3C7', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontWeight: '800', color: '#0F172A' },
    headerSub: { color: '#64748B', marginTop: 1 },
    errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', padding: 12, borderRadius: 10 },
    errorText: { color: '#991B1B', fontSize: 13, fontWeight: '700', flex: 1 },
    sectionLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 8 },
    pillRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    typePill: { flex: 1, minWidth: 160, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
    typePillActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
    typePillText: { fontSize: 13, fontWeight: '700', color: '#334155' },
    typePillTextActive: { color: '#FFFFFF' },
    ratingsBox: { backgroundColor: '#F8FAFC', borderRadius: 14, padding: 14, gap: 14 },
    starRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
    starLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 180, flex: 1 },
    starLabel: { fontWeight: '700', color: '#1E293B' },
    starsGroup: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    starBtn: { padding: 2 },
    scoreBadge: { marginLeft: 8, fontSize: 13, fontWeight: '800', color: '#B45309', minWidth: 28, textAlign: 'right' },
    hireAgainRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F0FDF4', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#BBF7D0' },
    modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    modalCard: { width: '100%', maxWidth: 400, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, alignItems: 'center' },
    successIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#DCFCE7', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
    modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
    modalSub: { fontSize: 13, color: '#475569', textAlign: 'center', marginTop: 6 },
});
