import React, { useState, useEffect } from 'react';
import { View, ScrollView, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { Text, TextInput, ActivityIndicator, Divider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { submitRating, getMyRating } from '../../../src/services/disputes';
import TranslatedText from '../../../src/components/TranslatedText';

export default function RateOrderScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const queryClient = useQueryClient();
    const [productRating, setProductRating] = useState(5);
    const [productComment, setProductComment] = useState('');
    const [supplierRating, setSupplierRating] = useState(5);
    const [supplierComment, setSupplierComment] = useState('');

    const { data: orderData, isLoading: isOrderLoading } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });

    const { data: ratingData, isLoading: isRatingLoading } = useQuery({
        queryKey: ['my-rating', id],
        queryFn: () => getMyRating(id),
        enabled: !!id,
    });

    const order = orderData?.order;
    const existingRating = ratingData?.rating;

    useEffect(() => {
        if (existingRating) {
            setProductRating(existingRating.productRating);
            setProductComment(existingRating.productComment ?? '');
            setSupplierRating(existingRating.supplierRating);
            setSupplierComment(existingRating.supplierComment ?? '');
        }
    }, [existingRating]);

    const ratingMutation = useMutation({
        mutationFn: () => submitRating(id, {
            productRating,
            productComment: productComment || undefined,
            supplierRating,
            supplierComment: supplierComment || undefined,
        }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['my-rating', id] });
            Alert.alert(t('Thank You!'), t('Your rating and feedback have been recorded.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err?.response?.data?.message ?? err.message ?? t('Failed to submit rating'));
        },
    });

    if (isOrderLoading || isRatingLoading) {
        return (
          <SafeAreaView style={styles.center}>
            <ActivityIndicator size="large" color="#1D4ED8"/>
            <Text style={styles.subtext}>{t('Loading rating form...')}</Text>
          </SafeAreaView>
        );
    }

    if (!order) {
        return (
          <SafeAreaView style={styles.center}>
            <Text style={styles.errorText}>{t('Order not found.')}</Text>
          </SafeAreaView>
        );
    }

    const renderStars = (current, setRating) => (
      <View style={styles.starsRow}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity key={star} onPress={() => setRating(star)}>
            <MaterialCommunityIcons
              name={star <= current ? 'star' : 'star-outline'}
              size={34}
              color={star <= current ? '#F59E0B' : '#CBD5E1'}
            />
          </TouchableOpacity>
        ))}
        <View style={styles.scorePill}>
          <Text style={styles.starScore}>{current} / 5</Text>
        </View>
      </View>
    );

    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.innerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroEyebrow}>{t('RATE & REVIEW')}</Text>
              <TranslatedText variant="headlineSmall" style={styles.heroTitle}>{order.productName}</TranslatedText>
              <Text style={styles.heroSub}>
                {t('Help your society neighbours by rating the product quality and supplier reliability.')}
              </Text>
            </View>

            <View style={styles.card}>
              <Text variant="titleMedium" style={styles.sectionTitle}>{t('1. Product Quality Rating')}</Text>
              {renderStars(productRating, setProductRating)}
              <TextInput
                label={t('Product Feedback (Optional)')}
                value={productComment}
                onChangeText={setProductComment}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                multiline
                numberOfLines={2}
                style={styles.input}
                placeholder={t('e.g. Fresh, well-packaged, good quality...')}
              />

              <Divider style={styles.divider}/>

              <Text variant="titleMedium" style={styles.sectionTitle}>{t('2. Supplier Delivery & Service')}</Text>
              {renderStars(supplierRating, setSupplierRating)}
              <TextInput
                label={t('Supplier Feedback (Optional)')}
                value={supplierComment}
                onChangeText={setSupplierComment}
                mode="outlined"
                outlineColor="#CBD5E1"
                activeOutlineColor="#1D4ED8"
                multiline
                numberOfLines={2}
                style={styles.input}
                placeholder={t('e.g. Punctual delivery, polite driver, intact cartons...')}
              />

              <TouchableOpacity
                activeOpacity={0.85}
                disabled={ratingMutation.isPending}
                style={[styles.submitBtn, ratingMutation.isPending && { opacity: 0.7 }]}
                onPress={() => ratingMutation.mutate()}
              >
                {ratingMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF"/>
                ) : (
                  <>
                    <MaterialCommunityIcons name="star-check-outline" size={18} color="#FFFFFF"/>
                    <Text style={styles.submitBtnText}>
                      {existingRating ? t('Update Review') : t('Submit Review')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F1F5F9', gap: 10 },
    heroCard: {
        backgroundColor: '#1E40AF',
        borderRadius: 18,
        padding: 18,
        gap: 4,
    },
    heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#BFDBFE', letterSpacing: 0.6 },
    heroTitle: { color: '#FFFFFF', fontWeight: '800' },
    heroSub: { color: '#DBEAFE', fontSize: 13, marginTop: 2 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 12,
    },
    sectionTitle: { fontWeight: '800', color: '#0F172A' },
    divider: { backgroundColor: '#E2E8F0', marginVertical: 4 },
    starsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    scorePill: { marginLeft: 8, backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    starScore: { fontWeight: '800', color: '#B45309', fontSize: 12 },
    input: { backgroundColor: '#FFFFFF' },
    subtext: { color: '#64748B', fontSize: 13 },
    errorText: { color: '#DC2626', fontSize: 15, fontWeight: '700' },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1D4ED8',
        paddingVertical: 14,
        borderRadius: 12,
        marginTop: 4,
    },
    submitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
