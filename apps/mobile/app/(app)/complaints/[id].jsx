import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, Image, Alert, TouchableOpacity } from 'react-native';
import { Text, Card, Button, ActivityIndicator, Portal, Dialog, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getClusterDetails, reopenIssue, confirmIssueFixed, rateComplaint } from '../../../src/services/complaints';
import { useAuthStore } from '../../../src/store/auth';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleDateTime, formatLocaleNumber, translateIfKnown } from '../../../src/i18n';
import TranslatedText from '../../../src/components/TranslatedText';
import SpeakButton from '../../../src/components/SpeakButton';

function safeDateStr(val, withTime = false, t) {
    if (!val)
        return t ? t('Recently') : 'Recently';
    const d = new Date(val);
    if (isNaN(d.getTime()))
        return t ? t('Recently') : 'Recently';
    return withTime
        ? formatLocaleDateTime(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        : formatLocaleDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function IssueDetailsScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { id } = useLocalSearchParams();
    const { user } = useAuthStore();
    const isPresident = user?.role === 'president';
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [issue, setIssue] = useState(null);
    const [reopenVisible, setReopenVisible] = useState(false);
    const [reopenReason, setReopenReason] = useState('');
    const [reopenPhotos] = useState([
        'https://images.unsplash.com/photo-1584467735871-8e85353a8413?w=500',
    ]);
    const [submittingReopen, setSubmittingReopen] = useState(false);
    const [selectedRating, setSelectedRating] = useState(5);
    const [ratingReview, setRatingReview] = useState('');
    const [submittingRating, setSubmittingRating] = useState(false);

    const handleSubmitRating = async () => {
        setSubmittingRating(true);
        try {
            await rateComplaint(id, { rating: selectedRating, review: ratingReview.trim() });
            Alert.alert(t('Thank You!'), t('Your {{rating}}/5 rating has been recorded for this repair.', { rating: selectedRating }));
            setRatingReview('');
            fetchDetails();
        } catch (err) {
            Alert.alert(t('Rating Notice'), err.response?.data?.error || t('Could not submit rating.'));
        } finally {
            setSubmittingRating(false);
        }
    };

    const fetchDetails = useCallback(async () => {
        try {
            const res = await getClusterDetails(id);
            setIssue(res.data);
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to load issue details.'));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [id, t]);

    useEffect(() => {
        fetchDetails();
    }, [fetchDetails]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchDetails();
    };

    const handleConfirmFixed = async () => {
        try {
            await confirmIssueFixed(id);
            Alert.alert(t('Thank you!'), t('Your confirmation has been recorded.'));
            fetchDetails();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to confirm.'));
        }
    };

    const handleReopen = async () => {
        if (!reopenReason.trim() || reopenReason.trim().length < 5) {
            Alert.alert(t('Reason Required'), t('Please explain why the issue is not fixed.'));
            return;
        }
        if (reopenPhotos.length === 0) {
            Alert.alert(t('Photo Required'), t('Please provide a photo showing the issue still exists.'));
            return;
        }
        setSubmittingReopen(true);
        try {
            await reopenIssue(id, {
                reason: reopenReason.trim(),
                photos: reopenPhotos,
            });
            setReopenVisible(false);
            Alert.alert(t('Issue Reopened'), t('The issue has been reopened and placed at the top of the priority queue.'));
            fetchDetails();
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to reopen issue.'));
        }
        finally {
            setSubmittingReopen(false);
        }
    };

    if (loading || !issue) {
        return (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#D97706"/>
          </View>
        );
    }

    const getPriorityStyle = (level) => {
        switch (level) {
            case 'CRITICAL':
                return { color: '#B91C1C', bg: '#FEE2E2', label: 'Critical' };
            case 'HIGH':
                return { color: '#B45309', bg: '#FEF3C7', label: 'High Priority' };
            case 'MEDIUM':
                return { color: '#1D4ED8', bg: '#DBEAFE', label: 'Medium Priority' };
            default:
                return { color: '#475569', bg: '#F1F5F9', label: 'Low Priority' };
        }
    };

    const getStatusStyle = (status) => {
        switch (status) {
            case 'SOLVED':
                return { color: '#15803D', bg: '#DCFCE7', border: '#16A34A', label: 'Solved' };
            case 'IN_PROGRESS':
                return { color: '#B45309', bg: '#FEF3C7', border: '#D97706', label: 'In Progress' };
            case 'REOPENED':
                return { color: '#B91C1C', bg: '#FEE2E2', border: '#DC2626', label: 'Reopened' };
            case 'CONTACTED':
                return { color: '#0369A1', bg: '#E0F2FE', border: '#0284C7', label: 'Contacted' };
            default:
                return { color: '#4338CA', bg: '#EEF2FF', border: '#6366F1', label: 'New' };
        }
    };

    const pr = getPriorityStyle(issue.priorityLevel);
    const st = getStatusStyle(issue.status);
    const reportCount = Number(issue.reportCount) || issue.complaintIds?.length || 1;
    const residentCount = Number(issue.affectedResidentsCount) || 1;
    const priorityScore = issue.priorityScore ?? (issue.priorityLevel === 'HIGH' ? 85 : issue.priorityLevel === 'CRITICAL' ? 95 : 75);
    const firstDate = issue.firstReportedAt || issue.complaintIds?.[0]?.createdAt;
    const allPhotos = [
        ...(issue.complaintIds?.flatMap((c) => c.photos || []) || []),
    ];
    const canReopen = issue.status === 'SOLVED';

    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}/>}
      >
        <View style={styles.innerWrap}>
          <Card style={[styles.headerCard, { borderLeftColor: st.border }]} mode="elevated">
            <Card.Content style={{ gap: 10 }}>
              <View style={styles.headerRow}>
                <Text style={styles.clusterIdText}>#{issue.clusterNumber}</Text>
                <View style={styles.badgeGroup}>
                  <View style={[styles.badge, { backgroundColor: pr.bg }]}>
                    <Text style={[styles.badgeText, { color: pr.color }]}>
                      {t(pr.label)} • {priorityScore}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: st.bg }]}>
                    <Text style={[styles.badgeText, { color: st.color }]}>{t(st.label)}</Text>
                  </View>
                  <SpeakButton
                    text={`${issue.title}. ${t(pr.label)}. ${t(st.label)}.`}
                    label={t('Listen')}
                    compact
                  />
                </View>
              </View>

              <TranslatedText style={styles.title}>{issue.title}</TranslatedText>

              <View style={styles.locationRow}>
                <MaterialCommunityIcons name="map-marker-outline" size={16} color="#64748B"/>
                <Text style={styles.location}>
                  {issue.location?.specificArea ? (
                    <TranslatedText style={styles.location}>{issue.location.specificArea}</TranslatedText>
                  ) : (
                    t('Common Area')
                  )}
                  {issue.location?.block ? ` • ${t('Block {{block}}', { block: issue.location.block })}` : ''}
                  {issue.location?.floor ? ` • ${t('Floor {{floor}}', { floor: issue.location.floor })}` : ''}
                </Text>
              </View>

              {issue.isSafetyOverride && (
                <View style={styles.safetyBanner}>
                  <MaterialCommunityIcons name="alert-octagon" size={18} color="#B91C1C"/>
                  <Text style={styles.safetyText}>{t('SAFETY OVERRIDE: Danger to Life or Safety')}</Text>
                </View>
              )}

              <View style={styles.summaryRow}>
                <View style={styles.metaPill}>
                  <MaterialCommunityIcons name="account-group-outline" size={15} color="#475569"/>
                  <Text style={styles.metaPillText}>
                    {reportCount} {reportCount === 1 ? t('report') : t('reports')} ({residentCount} {residentCount === 1 ? t('resident') : t('residents')})
                  </Text>
                </View>
                <View style={styles.metaPill}>
                  <MaterialCommunityIcons name="clock-outline" size={15} color="#475569"/>
                  <Text style={styles.metaPillText}>{t('Reported')} {safeDateStr(firstDate, false, t)}</Text>
                </View>
              </View>

              {issue.priorityReason ? (
                <View style={styles.reasonBox}>
                  <MaterialCommunityIcons name="robot-outline" size={16} color="#4338CA"/>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reasonLabel}>
                      {t('AI Classification:')}{' '}
                      {t(issue.effectiveCategory || issue.category)}
                      {issue.aiConfidence !== null && issue.aiConfidence !== undefined ? ` (${Math.round(issue.aiConfidence * 100)}%)` : ''}
                      {issue.aiSeverity ? ` • ${t('Severity {{n}}/5', { n: issue.aiSeverity })}` : ''}
                    </Text>
                    <TranslatedText style={styles.reasonContent}>{issue.priorityReason}</TranslatedText>
                    {issue.slaDeadlineAt && (
                      <Text style={{ fontSize: 11, color: issue.slaStatus === 'ESCALATED' ? '#B91C1C' : '#312E81', fontWeight: '700', marginTop: 3 }}>
                        {t('SLA Status:')} {t(issue.slaStatus)} • {t('Deadline:')} {safeDateStr(issue.slaDeadlineAt, true, t)}
                      </Text>
                    )}
                    {issue.assignedProvider && (
                      <Text style={{ fontSize: 11, color: '#15803D', fontWeight: '700', marginTop: 2 }}>
                        ✅ {t('Assigned:')}{' '}
                        <TranslatedText>{issue.assignedProvider.name}</TranslatedText> ({t(issue.assignedProvider.category)})
                        {issue.assignedProvider.phone ? ` • ${issue.assignedProvider.phone}` : ''}
                        {issue.step1AutoCompleted ? ` — ${t('Step 1 Auto-Completed')}` : ''}
                      </Text>
                    )}
                  </View>
                </View>
              ) : null}
            </Card.Content>
          </Card>

          {isPresident && (
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.presidentActionCard}
              onPress={() => router.push(`/(app)/complaints/admin/action/${issue._id}`)}
            >
              <View style={styles.presidentIconBox}>
                <MaterialCommunityIcons name="shield-crown-outline" size={22} color="#4338CA"/>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.presidentActionTitle}>{t('President Workflow Tools')}</Text>
                <Text style={styles.presidentActionSub}>{t('Contact vendor, update progress, record cost & payment')}</Text>
              </View>
              <View style={styles.manageBtn}>
                <Text style={styles.manageBtnText}>{t('Manage')}</Text>
              </View>
            </TouchableOpacity>
          )}

          {issue.complaintIds && issue.complaintIds.length > 0 && (
            <Card style={styles.sectionCard} mode="elevated">
              <Card.Content style={{ gap: 10 }}>
                <View style={styles.secHeader}>
                  <MaterialCommunityIcons name="message-text-outline" size={18} color="#0F172A"/>
                  <Text style={styles.sectionTitle}>{t('Resident Reports')}</Text>
                </View>
                {issue.complaintIds.map((c, idx) => (
                  <View key={c._id || idx} style={styles.reportItem}>
                    <View style={styles.reportTop}>
                      <Text style={styles.reportFlat}>{t('Flat')} {c.flatCode || t('Resident')}</Text>
                      <Text style={styles.reportDate}>{safeDateStr(c.createdAt, true, t)}</Text>
                    </View>
                    <TranslatedText style={styles.reportDesc}>{c.description}</TranslatedText>
                  </View>
                ))}
              </Card.Content>
            </Card>
          )}

          {(allPhotos.length > 0 || (issue.afterPhotos && issue.afterPhotos.length > 0)) && (
            <Card style={styles.sectionCard} mode="elevated">
              <Card.Content style={{ gap: 10 }}>
                <View style={styles.secHeader}>
                  <MaterialCommunityIcons name="camera-outline" size={18} color="#0F172A"/>
                  <Text style={styles.sectionTitle}>{t('Evidence & Photos')}</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoScroll}>
                  {allPhotos.map((uri, idx) => (
                    <Image key={`comp-${idx}`} source={{ uri }} style={styles.galleryImage}/>
                  ))}
                  {issue.afterPhotos?.map((uri, idx) => (
                    <View key={`after-${idx}`} style={styles.afterPhotoWrap}>
                      <Image source={{ uri }} style={styles.galleryImage}/>
                      <View style={styles.afterTag}>
                        <Text style={styles.afterTagText}>{t('After Fix')}</Text>
                      </View>
                    </View>
                  ))}
                </ScrollView>
              </Card.Content>
            </Card>
          )}

          {issue.assignedVendors && issue.assignedVendors.length > 0 && (
            <Card style={styles.sectionCard} mode="elevated">
              <Card.Content style={{ gap: 10 }}>
                <View style={styles.secHeader}>
                  <MaterialCommunityIcons name="wrench-outline" size={18} color="#0F172A"/>
                  <Text style={styles.sectionTitle}>{t('Assigned Vendor')}</Text>
                </View>
                {issue.assignedVendors.map((v, idx) => (
                  <View key={idx} style={styles.vendorRow}>
                    <View style={{ flex: 1 }}>
                      <TranslatedText style={styles.vendorName}>{v.vendorName}</TranslatedText>
                      <Text style={styles.vendorTrade}>
                        {translateIfKnown(`vendor.trade.${v.trade}`, v.trade)} • {v.vendorType === 'SERVICE_HUB' ? t('ServiceHub Pro') : t('Local Vendor')}
                      </Text>
                      {isPresident && v.vendorPhone ? (
                        <Text style={styles.vendorPhone}>{v.vendorPhone}</Text>
                      ) : null}
                      {v.visitDate ? (
                        <Text style={styles.vendorVisit}>{t('Visit')}: {safeDateStr(v.visitDate, false, t)}</Text>
                      ) : null}
                    </View>
                    <View style={[styles.badge, { backgroundColor: '#E0F2FE' }]}>
                      <Text style={[styles.badgeText, { color: '#0369A1' }]}>{t(v.status)}</Text>
                    </View>
                  </View>
                ))}
              </Card.Content>
            </Card>
          )}

          <Card style={styles.sectionCard} mode="elevated">
            <Card.Content style={{ gap: 12 }}>
              <View style={styles.secHeader}>
                <MaterialCommunityIcons name="timeline-clock-outline" size={18} color="#0F172A"/>
                <Text style={styles.sectionTitle}>{t('Progress Timeline')}</Text>
              </View>

              <View style={styles.timelineItem}>
                <View style={[styles.timelineDot, { backgroundColor: '#16A34A' }]}/>
                <View style={styles.timelineBody}>
                  <Text style={styles.timelineStep}>{t('Issue Reported')}</Text>
                  <Text style={styles.timelineDate}>{safeDateStr(firstDate, true, t)}</Text>
                  <Text style={styles.timelineText}>{t('Logged with priority score {{score}}.', { score: priorityScore })}</Text>
                </View>
              </View>

              {issue.assignedVendors && issue.assignedVendors.length > 0 && (
                <View style={styles.timelineItem}>
                  <View style={[styles.timelineDot, { backgroundColor: '#0284C7' }]}/>
                  <View style={styles.timelineBody}>
                    <Text style={styles.timelineStep}>{t('Vendor Assigned')}</Text>
                    <Text style={styles.timelineDate}>{safeDateStr(issue.assignedVendors[0].contactedAt, true, t)}</Text>
                    <Text style={styles.timelineText}>
                      {t('President assigned {{name}} ({{trade}}).', { name: issue.assignedVendors[0].vendorName, trade: translateIfKnown(`vendor.trade.${issue.assignedVendors[0].trade}`, issue.assignedVendors[0].trade) })}
                    </Text>
                  </View>
                </View>
              )}

              {issue.progressUpdates?.map((u, idx) => (
                <View key={idx} style={styles.timelineItem}>
                  <View style={[styles.timelineDot, { backgroundColor: '#D97706' }]}/>
                  <View style={styles.timelineBody}>
                    <Text style={styles.timelineStep}>{t('Work In Progress')}</Text>
                    <Text style={styles.timelineDate}>{safeDateStr(u.updatedAt, true, t)}</Text>
                    <Text style={styles.timelineText}>{u.note}</Text>
                  </View>
                </View>
              ))}

              {issue.solvedAt && (
                <View style={styles.timelineItem}>
                  <View style={[styles.timelineDot, { backgroundColor: '#15803D' }]}/>
                  <View style={styles.timelineBody}>
                    <Text style={styles.timelineStep}>{t('Issue Marked Solved')}</Text>
                    <Text style={styles.timelineDate}>{safeDateStr(issue.solvedAt, true, t)}</Text>
                    <Text style={styles.timelineText}>{t('After photo uploaded by president. 7-day review window started.')}</Text>
                  </View>
                </View>
              )}

              {issue.reopenHistory?.map((r, idx) => (
                <View key={idx} style={styles.timelineItem}>
                  <View style={[styles.timelineDot, { backgroundColor: '#DC2626' }]}/>
                  <View style={styles.timelineBody}>
                    <Text style={styles.timelineStep}>{t('Issue Reopened (Flat {{flat}})', { flat: r.residentFlatCode })}</Text>
                    <Text style={styles.timelineDate}>{safeDateStr(r.reopenedAt, true, t)}</Text>
                    <Text style={styles.timelineText}>{t('Reason: {{reason}}', { reason: r.reason })}</Text>
                  </View>
                </View>
              ))}
            </Card.Content>
          </Card>

          {issue.costs?.totalAmountPaise > 0 && (
            <Card style={styles.costCard} mode="elevated">
              <Card.Content style={{ gap: 8 }}>
                <View style={styles.secHeader}>
                  <MaterialCommunityIcons name="cash-check" size={18} color="#15803D"/>
                  <Text style={styles.costHeader}>{t('Transparent Cost & Payment')}</Text>
                </View>
                <Text style={styles.totalAmount}>
                  {t('Total Cost')}: ₹{formatLocaleNumber(issue.costs.totalAmountPaise / 100)}
                </Text>
                {issue.costs.breakdown?.map((b, idx) => (
                  <View key={idx} style={styles.costLine}>
                    <Text style={styles.costItemDesc}>{translateIfKnown(`costBreakdown.${b.description}`, b.description)} ({translateIfKnown(`costItemType.${b.itemType}`, b.itemType.replace('_', ' '))})</Text>
                    <Text style={styles.costItemAmount}>₹{formatLocaleNumber(b.amountPaise / 100)}</Text>
                  </View>
                ))}
                {issue.payment?.isPaid && (
                  <View style={styles.paymentBox}>
                    <Text style={styles.paymentStatusText}>
                      {t('Paid to {{vendor}} via {{mode}} on {{date}}', {
                          vendor: issue.payment.paidToVendor,
                          mode: translateIfKnown(`paymentMode.${issue.payment.paymentMode}`, issue.payment.paymentMode),
                          date: safeDateStr(issue.payment.paidAt, false, t),
                      })}
                    </Text>
                    {issue.payment.referenceNumber && (
                      <Text style={styles.paymentRef}>{t('Ref: {{ref}}', { ref: issue.payment.referenceNumber })}</Text>
                    )}
                  </View>
                )}
              </Card.Content>
            </Card>
          )}

          {(issue.status === 'SOLVED' || issue.status === 'CLOSED') && (
            <Card style={[styles.sectionCard, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]} mode="elevated">
              <Card.Content style={{ gap: 8 }}>
                <View style={styles.secHeader}>
                  <MaterialCommunityIcons name="star-outline" size={18} color="#B45309"/>
                  <Text style={[styles.sectionTitle, { color: '#92400E' }]}>{t('Rate Completed Repair')}</Text>
                </View>
                {issue.myRating ? (
                  <View style={{ gap: 2 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: '#B45309' }}>
                      {'★'.repeat(issue.myRating.rating)}{'☆'.repeat(5 - issue.myRating.rating)} ({issue.myRating.rating}/5)
                    </Text>
                    {issue.myRating.review ? <Text style={{ fontSize: 13, color: '#334155', fontStyle: 'italic' }}>"{issue.myRating.review}"</Text> : null}
                    <Text style={{ fontSize: 11, color: '#64748B' }}>{t('Thank you — your rating is recorded and visible to the President.')}</Text>
                  </View>
                ) : (
                  <>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <TouchableOpacity key={star} onPress={() => setSelectedRating(star)}>
                          <Text style={{ fontSize: 28, color: star <= selectedRating ? '#D97706' : '#CBD5E1' }}>★</Text>
                        </TouchableOpacity>
                      ))}
                      <Text style={{ fontWeight: '800', color: '#92400E', marginLeft: 4 }}>{selectedRating}/5</Text>
                    </View>
                    <TextInput
                      label={t('Optional Feedback / Review')}
                      value={ratingReview}
                      onChangeText={setRatingReview}
                      mode="outlined"
                      multiline
                      numberOfLines={2}
                      style={{ backgroundColor: '#FFFFFF' }}
                    />
                    <Button mode="contained" buttonColor="#D97706" loading={submittingRating} onPress={handleSubmitRating}>
                      {t('Submit Rating')}
                    </Button>
                  </>
                )}
              </Card.Content>
            </Card>
          )}

          <View style={styles.actionsSection}>
            {canReopen && (
              <View style={styles.reopenButtonGroup}>
                <TouchableOpacity activeOpacity={0.85} style={styles.confirmFixedBtn} onPress={handleConfirmFixed}>
                  <MaterialCommunityIcons name="check-circle-outline" size={18} color="#FFFFFF"/>
                  <Text style={styles.actionBtnWhiteText}>{t('Confirm Fixed')}</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.8} style={styles.reopenBtn} onPress={() => setReopenVisible(true)}>
                  <MaterialCommunityIcons name="alert-outline" size={18} color="#DC2626"/>
                  <Text style={styles.reopenBtnText}>{t('Reopen Issue')}</Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.addReportBtn}
              onPress={() => router.push(`/(app)/complaints/new?linkToClusterId=${issue._id}`)}
            >
              <MaterialCommunityIcons name="plus-circle-outline" size={18} color="#B45309"/>
              <Text style={styles.addReportBtnText}>{t('Post another report for this issue')}</Text>
            </TouchableOpacity>
          </View>

          <Portal>
            <Dialog visible={reopenVisible} onDismiss={() => setReopenVisible(false)}>
              <Dialog.Title>{t('Reopen Issue')}</Dialog.Title>
              <Dialog.Content>
                <Text style={styles.dialogNotice}>
                  {t("If the problem was not solved or has re-occurred, reopening will return it to the top of the president's priority queue.")}
                </Text>
                <TextInput
                  label={t('Why is this issue still not fixed? *')}
                  value={reopenReason}
                  onChangeText={setReopenReason}
                  multiline
                  numberOfLines={3}
                  mode="outlined"
                  style={styles.dialogInput}
                />
                <Text style={styles.dialogPhotoText}>{t('Evidence photo attached')}</Text>
              </Dialog.Content>
              <Dialog.Actions>
                <Button onPress={() => setReopenVisible(false)}>{t('Cancel')}</Button>
                <Button mode="contained" buttonColor="#DC2626" onPress={handleReopen} loading={submittingReopen} disabled={submittingReopen}>
                  {t('Reopen')}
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
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
    content: { padding: 16, paddingBottom: 44 },
    innerWrap: { width: '100%', maxWidth: 860, alignSelf: 'center', gap: 14 },
    headerCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
    },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    clusterIdText: { fontSize: 13, fontWeight: '800', color: '#64748B' },
    badgeGroup: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    title: { fontSize: 20, fontWeight: '900', color: '#0F172A' },
    locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    location: { fontSize: 13, color: '#475569', flex: 1 },
    safetyBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEE2E2',
        padding: 10,
        borderRadius: 10,
    },
    safetyText: { color: '#991B1B', fontWeight: '800', fontSize: 12, flex: 1 },
    summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    metaPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    metaPillText: { fontSize: 12, color: '#475569', fontWeight: '600' },
    reasonBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: '#EEF2FF',
        padding: 10,
        borderRadius: 10,
    },
    reasonLabel: { fontSize: 11, fontWeight: '800', color: '#4338CA' },
    reasonContent: { fontSize: 12, color: '#312E81', marginTop: 2 },
    presidentActionCard: {
        backgroundColor: '#EEF2FF',
        borderWidth: 1,
        borderColor: '#C7D2FE',
        borderRadius: 14,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    presidentIconBox: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: '#E0E7FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    presidentActionTitle: { fontSize: 14, fontWeight: '800', color: '#312E81' },
    presidentActionSub: { fontSize: 12, color: '#4338CA', marginTop: 1 },
    manageBtn: { backgroundColor: '#4F46E5', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
    manageBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    secHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    reportItem: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        padding: 12,
        gap: 4,
    },
    reportTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    reportFlat: { fontSize: 12, fontWeight: '800', color: '#1E3A8A' },
    reportDate: { fontSize: 11, color: '#64748B' },
    reportDesc: { fontSize: 13, color: '#334155', lineHeight: 19 },
    photoScroll: { flexDirection: 'row', gap: 10 },
    galleryImage: { width: 110, height: 110, borderRadius: 12, backgroundColor: '#F1F5F9' },
    afterPhotoWrap: { position: 'relative' },
    afterTag: {
        position: 'absolute',
        bottom: 6,
        left: 6,
        backgroundColor: '#16A34A',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    afterTagText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
    vendorRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        padding: 12,
        borderRadius: 12,
        gap: 10,
    },
    vendorName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    vendorTrade: { fontSize: 12, color: '#64748B', marginTop: 2 },
    vendorPhone: { fontSize: 12, color: '#0284C7', fontWeight: '700', marginTop: 2 },
    vendorVisit: { fontSize: 11, color: '#D97706', marginTop: 2 },
    timelineItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    timelineDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
    timelineBody: { flex: 1, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    timelineStep: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
    timelineDate: { fontSize: 11, color: '#64748B', marginVertical: 2 },
    timelineText: { fontSize: 12, color: '#475569' },
    costCard: { backgroundColor: '#F0FDF4', borderRadius: 16, borderWidth: 1, borderColor: '#BBF7D0' },
    costHeader: { fontSize: 15, fontWeight: '800', color: '#166534' },
    totalAmount: { fontSize: 16, fontWeight: '800', color: '#15803D' },
    costLine: { flexDirection: 'row', justifyContent: 'space-between' },
    costItemDesc: { fontSize: 12, color: '#166534' },
    costItemAmount: { fontSize: 12, fontWeight: '700', color: '#166534' },
    paymentBox: { backgroundColor: '#DCFCE7', padding: 10, borderRadius: 8 },
    paymentStatusText: { fontSize: 12, fontWeight: '700', color: '#15803D' },
    paymentRef: { fontSize: 11, color: '#166534', marginTop: 2 },
    actionsSection: { gap: 10 },
    reopenButtonGroup: { flexDirection: 'row', gap: 10 },
    confirmFixedBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#16A34A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    actionBtnWhiteText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
    reopenBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    reopenBtnText: { fontSize: 14, fontWeight: '700', color: '#DC2626' },
    addReportBtn: {
        height: 44,
        borderRadius: 12,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    addReportBtnText: { fontSize: 13, fontWeight: '800', color: '#B45309' },
    dialogNotice: { fontSize: 12, color: '#64748B', marginBottom: 10 },
    dialogInput: { backgroundColor: '#FFFFFF', marginBottom: 10 },
    dialogPhotoText: { fontSize: 12, color: '#16A34A', fontWeight: '600' },
});
