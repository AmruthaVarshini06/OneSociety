import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { recordHandover, getCurrentlyInside, getSecurityGuards } from '../../../src/services/society-help';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '../../../src/i18n/index';

export default function ShiftHandoverScreen() {
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const { from } = useLocalSearchParams();
    const backTarget = Array.isArray(from) ? from[0] : from;
    const [notes, setNotes] = useState('');
    const [guards, setGuards] = useState([]);
    const [guardsLoading, setGuardsLoading] = useState(true);
    const [guardsError, setGuardsError] = useState(false);
    const [selectedGuardId, setSelectedGuardId] = useState('');
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [activeInside, setActiveInside] = useState(0);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        getCurrentlyInside()
            .then((res) => {
                setActiveInside((res.data.totalInsideManual || 0) + (res.data.totalInsidePasses || 0));
            })
            .catch(() => {
                setActiveInside((prev) => prev);
            });

        getSecurityGuards()
            .then((res) => {
                setGuards(Array.isArray(res.data) ? res.data : []);
                setGuardsError(false);
            })
            .catch(() => {
                setGuards([]);
                setGuardsError(true);
            })
            .finally(() => {
                setGuardsLoading(false);
            });
    }, []);

    const selectedGuard = guards.find((g) => g.id === selectedGuardId) || null;
    const formatGuardName = (g) => {
        if (!g)
            return '';
        return g.fullName ? `${g.fullName} (@${g.username})` : g.username;
    };

    const handleSubmit = async () => {
        if (!notes.trim()) {
            Alert.alert(t('Required'), t('Please add handover notes (e.g. key items, open gates, issues).'));
            return;
        }
        try {
            setLoading(true);
            await recordHandover({
                notes: notes.trim(),
                toGuardId: selectedGuardId || undefined,
            });
            Alert.alert(
                t('Handover Completed'),
                t('Shift handover logged. Carried over {{count}} active people inside count.', {
                    count: formatLocaleNumber(activeInside, i18n.language),
                })
            );
            if (typeof backTarget === 'string' && backTarget.startsWith('/(app)/')) {
                router.navigate(backTarget);
            }
            else if (router.canGoBack()) {
                router.back();
            }
            else {
                router.replace('/(app)/home');
            }
        }
        catch (err) {
            Alert.alert(t('Error'), err.response?.data?.error || t('Failed to record shift handover.'));
        }
        finally {
            setLoading(false);
        }
    };

    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('Guard Shift Handover')}</Text>
        <Text style={styles.subtitle}>
          {t('Transfer active gate logs and society custody to incoming shift guard.')}
        </Text>

        <View style={styles.card}>
          <View style={styles.snapshotRow}>
            <MaterialCommunityIcons name="transfer" size={24} color="#1E3A8A"/>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.snapshotLabel}>{t('Carried Over Inside Count')}</Text>
              <Text style={styles.snapshotNum}>
                {t('{{count}} Persons Currently Inside', { count: formatLocaleNumber(activeInside, i18n.language) })}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>{t('Incoming Guard Name (Optional)')}</Text>
          {guardsLoading ? (
            <View style={styles.statusBox}>
              <ActivityIndicator size="small" color="#1E3A8A"/>
              <Text style={styles.statusText}>{t('Loading security guards...')}</Text>
            </View>
          ) : guardsError ? (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B45309"/>
              <Text style={styles.emptyBoxText}>{t('Unable to load security guards. Please try again.')}</Text>
            </View>
          ) : guards.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons name="account-off-outline" size={18} color="#64748B"/>
              <Text style={styles.emptyBoxText}>{t('No security guards available')}</Text>
            </View>
          ) : (
            <View>
              <TouchableOpacity
                style={[styles.dropdownTrigger, dropdownOpen && styles.dropdownTriggerOpen]}
                activeOpacity={0.8}
                onPress={() => setDropdownOpen((prev) => !prev)}
                accessibilityRole="button"
                testID="guard-dropdown-trigger"
              >
                <Text style={[styles.dropdownTriggerText, !selectedGuard && styles.dropdownPlaceholder]} numberOfLines={1}>
                  {selectedGuard ? formatGuardName(selectedGuard) : t('Select incoming security guard')}
                </Text>
                <MaterialCommunityIcons
                  name={dropdownOpen ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color="#475569"
                />
              </TouchableOpacity>

              {dropdownOpen ? (
                <View style={styles.dropdownMenu} testID="guard-dropdown-list">
                  {selectedGuardId ? (
                    <TouchableOpacity
                      style={[styles.dropdownOption, styles.dropdownClearOption]}
                      onPress={() => {
                          setSelectedGuardId('');
                          setDropdownOpen(false);
                      }}
                    >
                      <Text style={styles.dropdownClearText}>{t('Clear selection')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {guards.map((g, idx) => {
                      const isSelected = g.id === selectedGuardId;
                      return (
                        <TouchableOpacity
                          key={g.id}
                          style={[
                              styles.dropdownOption,
                              idx === guards.length - 1 && styles.dropdownOptionLast,
                              isSelected && styles.dropdownOptionSelected,
                          ]}
                          onPress={() => {
                              setSelectedGuardId(g.id);
                              setDropdownOpen(false);
                          }}
                          testID={`guard-option-${g.username}`}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.dropdownOptionText, isSelected && styles.dropdownOptionTextSelected]}>
                              {formatGuardName(g)}
                            </Text>
                          </View>
                          {isSelected ? (
                            <MaterialCommunityIcons name="check-circle" size={18} color="#1E3A8A"/>
                          ) : null}
                        </TouchableOpacity>
                      );
                  })}
                </View>
              ) : null}
            </View>
          )}
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>{t('Handover Shift Notes *')}</Text>
          <TextInput
            style={[styles.input, { height: 100, textAlignVertical: 'top' }]}
            placeholder={t('Keys handed over, parcel count at desk, pending visitor exits, equipment status...')}
            multiline
            value={notes}
            onChangeText={setNotes}
          />
        </View>

        <TouchableOpacity style={styles.btn} onPress={handleSubmit} disabled={loading}>
          {loading ? (<ActivityIndicator color="#FFFFFF"/>) : (<Text style={styles.btnText}>{t('Submit Shift Handover')}</Text>)}
        </TouchableOpacity>
      </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    content: { padding: 16 },
    title: { fontSize: 20, fontWeight: '800', color: '#1E293B' },
    subtitle: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 16 },
    card: {
        backgroundColor: '#EFF6FF',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        marginBottom: 16,
    },
    snapshotRow: { flexDirection: 'row', alignItems: 'center' },
    snapshotLabel: { fontSize: 12, color: '#1E40AF', fontWeight: '600' },
    snapshotNum: { fontSize: 16, fontWeight: '800', color: '#1E3A8A', marginTop: 2 },
    formGroup: { marginBottom: 16 },
    label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 6 },
    input: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
    },
    dropdownTrigger: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    dropdownTriggerOpen: {
        borderColor: '#1E3A8A',
    },
    dropdownTriggerText: {
        flex: 1,
        fontSize: 15,
        color: '#0F172A',
        fontWeight: '600',
        marginRight: 8,
    },
    dropdownPlaceholder: {
        color: '#64748B',
        fontWeight: '400',
    },
    dropdownMenu: {
        marginTop: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        overflow: 'hidden',
    },
    dropdownOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    dropdownOptionLast: {
        borderBottomWidth: 0,
    },
    dropdownOptionSelected: {
        backgroundColor: '#EFF6FF',
    },
    dropdownOptionText: {
        fontSize: 14,
        color: '#0F172A',
        fontWeight: '600',
    },
    dropdownOptionTextSelected: {
        color: '#1E3A8A',
        fontWeight: '700',
    },
    dropdownClearOption: {
        backgroundColor: '#F8FAFC',
    },
    dropdownClearText: {
        fontSize: 13,
        color: '#64748B',
        fontWeight: '600',
    },
    statusBox: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    statusText: {
        fontSize: 14,
        color: '#475569',
    },
    emptyBox: {
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    emptyBoxText: {
        flex: 1,
        fontSize: 13.5,
        color: '#475569',
        fontWeight: '600',
    },
    btn: {
        backgroundColor: '#1E3A8A',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 10,
    },
    btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
});
