import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert } from 'react-native';
import { Text, Button, Card, Chip, TextInput, RadioButton, ActivityIndicator, Divider, } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getGroupOrder } from '../../../src/services/group-orders';
import { getMyDeliveryPass } from '../../../src/services/delivery';
import { reportIssue, listIssues, escalateIssue } from '../../../src/services/disputes';
import { translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
export default function ReportIssueScreen() {
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [issueType, setIssueType] = useState('QUALITY');
    const [quantity, setQuantity] = useState('1');
    const [description, setDescription] = useState('');
    const { data: orderData, isLoading: isOrderLoading } = useQuery({
        queryKey: ['group-order', id],
        queryFn: () => getGroupOrder(id),
        enabled: !!id,
    });
    const { data: passData, isLoading: isPassLoading } = useQuery({
        queryKey: ['my-delivery-pass', id],
        queryFn: () => getMyDeliveryPass(id),
        enabled: !!id,
    });
    const { data: issuesData, isLoading: isIssuesLoading } = useQuery({
        queryKey: ['order-issues', id],
        queryFn: () => listIssues(id),
        enabled: !!id,
    });
    const order = orderData?.order;
    const pass = passData?.pass;
    const issues = issuesData?.issues ?? [];
    const reportMutation = useMutation({
        mutationFn: () => reportIssue(id, {
            productName: order?.productName ?? 'Item',
            quantity: parseInt(quantity, 10) || 1,
            issueType,
            description,
        }),
        onSuccess: () => {
            setDescription('');
            queryClient.invalidateQueries({ queryKey: ['order-issues', id] });
            Alert.alert(t('Issue Reported'), t('Your dispute was submitted. The supplier has been notified.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message ?? err.message ?? t('Failed to report issue'));
        },
    });
    const escalateMutation = useMutation({
        mutationFn: (issueId) => escalateIssue(id, issueId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['order-issues', id] });
            Alert.alert(t('Escalated'), t('Dispute escalated to society President for resolution.'));
        },
        onError: (err) => {
            Alert.alert(t('Error'), err.response?.data?.message ?? err.message ?? t('Failed to escalate issue'));
        },
    });
    if (isOrderLoading || isPassLoading) {
        return (<SafeAreaView style={styles.center}>
        <ActivityIndicator size="large"/>
        <Text style={styles.subtext}>{t('Loading issue details...')}</Text>
      </SafeAreaView>);
    }
    if (!order || !pass || pass.status !== 'DELIVERED') {
        return (<SafeAreaView style={styles.center}>
        <Text variant="titleMedium" style={styles.title}>
          {t('Delivery Not Confirmed')}
        </Text>
        <Text style={[styles.subtext, { textAlign: 'center', marginTop: 8 }]}>
          {t('Issues can only be reported after package pickup is confirmed.')}
        </Text>
        <Button mode="outlined" onPress={() => router.back()} style={{ marginTop: 24 }}>
          {t('Go Back')}
        </Button>
      </SafeAreaView>);
    }
    const deliveredAt = pass.deliveredAt ? new Date(pass.deliveredAt).getTime() : Date.now();
    const windowEnd = deliveredAt + 24 * 3600_000;
    const msRemaining = Math.max(0, windowEnd - Date.now());
    const hoursLeft = Math.floor(msRemaining / 3600_000);
    const minsLeft = Math.floor((msRemaining % 3600_000) / 60_000);
    const isWindowClosed = msRemaining <= 0;
    return (<SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        
        <Card style={[styles.card, { backgroundColor: isWindowClosed ? '#FFEBEE' : '#FFF9C4' }]}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: 'bold', color: isWindowClosed ? '#C62828' : '#F57F17' }}>
              {isWindowClosed
            ? t('24-Hour Issue Window Closed')
            : t('24-Hour Dispute Window: {{hours}}h {{mins}}m left', { hours: hoursLeft, mins: minsLeft })}
            </Text>
            <Text style={[styles.subtext, { marginTop: 4 }]}>
              {isWindowClosed
            ? t('The 24-hour window to report issues has expired. Delivery is finalized.')
            : t('Report any damaged items, quantity discrepancies, or quality issues before escrow is released.')}
            </Text>
          </Card.Content>
        </Card>

        
        {!isWindowClosed && (<Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium" style={styles.title}>
                {t('Report an Issue: {{productName}}', { productName: order.productName })}
              </Text>
              <Divider style={styles.divider}/>

              <Text variant="labelLarge" style={styles.fieldLabel}>
                {t('Issue Type')}
              </Text>
              <RadioButton.Group onValueChange={(val) => setIssueType(val)} value={issueType}>
                <View style={styles.radioRow}>
                  <RadioButton value="QUALITY"/>
                  <Text>{t('Quality Issue / Damaged')}</Text>
                </View>
                <View style={styles.radioRow}>
                  <RadioButton value="QUANTITY_SHORT"/>
                  <Text>{t('Quantity Short / Less Delivered')}</Text>
                </View>
                <View style={styles.radioRow}>
                  <RadioButton value="MISSING_ITEM"/>
                  <Text>{t('Missing Item Entirely')}</Text>
                </View>
              </RadioButton.Group>

              <TextInput label={t('Quantity Affected ({{unit}})', { unit: translateIfKnown(`unit.${order.unit}`, order.unit) })} value={quantity} onChangeText={setQuantity} keyboardType="number-pad" mode="outlined" style={styles.input}/>

              <TextInput label={t('Detailed Description')} value={description} onChangeText={setDescription} mode="outlined" multiline numberOfLines={3} style={styles.input} placeholder={t('Describe the issue clearly for the supplier...')}/>

              <Button mode="contained" style={styles.submitBtn} loading={reportMutation.isPending} disabled={reportMutation.isPending || description.length < 10} onPress={() => reportMutation.mutate()}>
                {t('Submit Issue to Supplier')}
              </Button>
            </Card.Content>
          </Card>)}

        
        <Text variant="titleMedium" style={styles.sectionHeader}>
          {t('Reported Issues ({{count}})', { count: issues.length })}
        </Text>

        {issues.length === 0 ? (<Card style={styles.card}>
            <Card.Content>
              <Text style={[styles.subtext, { textAlign: 'center' }]}>
                {t('No issues reported for your flat.')}
              </Text>
            </Card.Content>
          </Card>) : (issues.map((iss) => {
            const isResolved = iss.status === 'RESOLVED_REFUND' || iss.status === 'RESOLVED_REPLACEMENT';
            return (<Card key={iss._id} style={styles.issueCard}>
                <Card.Content>
                  <View style={styles.headerRow}>
                    <Text variant="titleSmall" style={{ fontWeight: 'bold' }}>
                      {translateIfKnown(`groupOrders.issueType.${iss.issueType}`, iss.issueType.replace('_', ' '))}: {iss.item.quantity} {translateIfKnown(`unit.${order.unit}`, order.unit)}
                    </Text>
                    <Chip style={{
                    backgroundColor: isResolved
                        ? '#E8F5E9'
                        : iss.status === 'ESCALATED'
                            ? '#EDE7F6'
                            : '#FFF9C4',
                    height: 28,
                }} textStyle={{
                    fontSize: 11,
                    color: isResolved
                        ? '#2E7D32'
                        : iss.status === 'ESCALATED'
                            ? '#512DA8'
                            : '#F57F17',
                    fontWeight: 'bold',
                }}>
                      {translateIfKnown(`groupOrders.status.${iss.status}`, iss.status)}
                    </Chip>
                  </View>

                  <Text style={[styles.subtext, { marginTop: 6 }]}>"<TranslatedText style={styles.subtext}>{iss.description}</TranslatedText>"</Text>

                  {iss.supplierResponse && (<View style={styles.responseBox}>
                      <Text style={{ fontWeight: 'bold', fontSize: 12 }}>
                        {t('Supplier Action: {{action}}', { action: iss.supplierResponse.action })}
                      </Text>
                      {iss.supplierResponse.note && (<Text style={styles.subtext}>{t('Note: {{note}}', { note: iss.supplierResponse.note })}</Text>)}
                    </View>)}

                  {iss.presidentResolution && (<View style={[styles.responseBox, { backgroundColor: '#EDE7F6' }]}>
                      <Text style={{ fontWeight: 'bold', fontSize: 12, color: '#512DA8' }}>
                        {t('President Ruling: {{decision}}', { decision: iss.presidentResolution.decision })}
                      </Text>
                      {iss.presidentResolution.note && (<Text style={styles.subtext}>{t('Note: {{note}}', { note: iss.presidentResolution.note })}</Text>)}
                    </View>)}

                  {iss.status === 'OPEN' && (<Button mode="outlined" textColor="#512DA8" style={{ marginTop: 8 }} loading={escalateMutation.isPending} onPress={() => escalateMutation.mutate(iss._id)}>
                      {t('Escalate to President')}
                    </Button>)}
                </Card.Content>
              </Card>);
        }))}
      </ScrollView>
    </SafeAreaView>);
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    scroll: { padding: 16 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    card: { marginBottom: 16, backgroundColor: '#FFFFFF' },
    issueCard: { marginBottom: 10, backgroundColor: '#FFFFFF' },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { fontWeight: 'bold' },
    divider: { marginVertical: 12 },
    fieldLabel: { fontWeight: 'bold', marginTop: 8, marginBottom: 4 },
    radioRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 2 },
    input: { marginBottom: 12 },
    subtext: { color: '#666666', fontSize: 13 },
    sectionHeader: { fontWeight: 'bold', marginVertical: 12, color: '#424242' },
    submitBtn: { backgroundColor: '#C62828', marginTop: 4 },
    responseBox: {
        backgroundColor: '#F5F5F5',
        padding: 8,
        borderRadius: 6,
        marginTop: 8,
    },
});
