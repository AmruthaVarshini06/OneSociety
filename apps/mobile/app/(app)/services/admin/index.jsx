import React from 'react';
import { StyleSheet, ScrollView, View } from 'react-native';
import { Card, Text, Button } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function PresidentAdminDashboardScreen() {
    const { t } = useTranslation();
    const router = useRouter();

    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.innerWrap}>
          <View style={styles.header}>
            <Text variant="headlineSmall" style={styles.title}>{t('External Service Providers')}</Text>
            <Text variant="bodySmall" style={styles.subtitle}>
              {t('Register, verify, and manage external Maid and Tutor accounts for your society.')}
            </Text>
          </View>

          <Card style={styles.card} mode="elevated" onPress={() => router.push('/(app)/services/admin/create-provider')}>
            <Card.Content style={styles.cardBody}>
              <View style={[styles.iconBox, { backgroundColor: '#EFF6FF' }]}>
                <MaterialCommunityIcons name="account-plus" size={32} color="#1E3A8A"/>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="titleLarge" style={styles.cardTitle}>{t('Add Service Provider')}</Text>
                <Text variant="bodySmall" style={styles.cardDesc}>
                  {t('Register a new external Maid or Tutor.')}
                </Text>
              </View>
            </Card.Content>
            <Card.Actions style={styles.cardActions}>
              <Button mode="contained" buttonColor="#1E3A8A" icon="account-plus" style={{ flex: 1 }} onPress={() => router.push('/(app)/services/admin/create-provider')}>
                {t('Add Provider')}
              </Button>
            </Card.Actions>
          </Card>

          <Card style={styles.card} mode="elevated" onPress={() => router.push('/(app)/services/admin/providers')}>
            <Card.Content style={styles.cardBody}>
              <View style={[styles.iconBox, { backgroundColor: '#DCFCE7' }]}>
                <MaterialCommunityIcons name="account-group" size={32} color="#15803D"/>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="titleLarge" style={styles.cardTitle}>{t('Manage Service Providers')}</Text>
                <Text variant="bodySmall" style={styles.cardDesc}>
                  {t('View, edit, verify, activate or remove external providers.')}
                </Text>
              </View>
            </Card.Content>
            <Card.Actions style={styles.cardActions}>
              <Button mode="contained" buttonColor="#15803D" icon="account-group" style={{ flex: 1 }} onPress={() => router.push('/(app)/services/admin/providers')}>
                {t('Manage Providers')}
              </Button>
            </Card.Actions>
          </Card>
        </View>
      </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 36 },
    innerWrap: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 16 },
    header: { marginBottom: 4 },
    title: { fontWeight: '800', color: '#0F172A' },
    subtitle: { color: '#475569', marginTop: 4 },
    card: { borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
    cardBody: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 18 },
    iconBox: { width: 60, height: 60, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
    cardTitle: { fontWeight: '800', color: '#0F172A' },
    cardDesc: { color: '#475569', lineHeight: 18 },
    cardActions: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 8 },
});
