import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme';
import { GOALS } from '../data/presets';

const WATER_PRESETS = [2000, 2500, 3000, 3500];

const sanitizeDecimal = (text) => {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 2) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('')}`;
};

const sanitizeInteger = (text) => text.replace(/[^0-9]/g, '');

const getSyncMeta = (status) => {
  if (status === 'syncing') {
    return {
      label: 'Syncing...',
      sub: 'Updating your cloud backup',
      color: COLORS.cyan,
      bg: COLORS.cyanSoft,
      icon: 'sync-outline',
    };
  }
  if (status === 'offline') {
    return {
      label: 'Offline Mode',
      sub: 'Saved locally — will sync when online',
      color: COLORS.orange,
      bg: COLORS.orangeSoft,
      icon: 'cloud-offline-outline',
    };
  }
  return {
    label: 'Cloud Synced',
    sub: 'Supabase backup is up to date',
    color: COLORS.emerald,
    bg: COLORS.emeraldSoft,
    icon: 'cloud-done-outline',
  };
};

export default function ProfileScreen({
  user = null,
  profile = {},
  workouts = [],
  weights = [],
  syncStatus = 'synced',
  onSaveProfile,
  onSyncNow,
  onSignOut,
}) {
  const [name, setName] = useState(profile?.name || 'Athlete');
  const [goal, setGoal] = useState(profile?.goal || GOALS[1]);
  const [weeklyGoal, setWeeklyGoal] = useState(
    Math.max(1, Math.min(7, Number(profile?.weeklyGoal) || 4))
  );
  const [heightCm, setHeightCm] = useState(String(profile?.heightCm || 175));
  const [targetWeight, setTargetWeight] = useState(
    String(profile?.targetWeight || 72)
  );
  const [waterGoalMl, setWaterGoalMl] = useState(
    String(profile?.waterGoalMl || 2500)
  );

  const [saving, setSaving] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Keep form synced whenever profile updates from cloud/storage
  useEffect(() => {
    setName(profile?.name || 'Athlete');
    setGoal(profile?.goal || GOALS[1]);
    setWeeklyGoal(Math.max(1, Math.min(7, Number(profile?.weeklyGoal) || 4)));
    setHeightCm(String(profile?.heightCm || 175));
    setTargetWeight(String(profile?.targetWeight || 72));
    setWaterGoalMl(String(profile?.waterGoalMl || 2500));
  }, [
    profile?.name,
    profile?.goal,
    profile?.weeklyGoal,
    profile?.heightCm,
    profile?.targetWeight,
    profile?.waterGoalMl,
  ]);

  const initials = useMemo(() => {
    const source = (name || profile?.name || 'A').trim();
    return source
      .split(/\s+/)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }, [name, profile?.name]);

  const latestWeight = weights.length > 0 ? Number(weights[0].weight) : null;
  const syncMeta = getSyncMeta(syncingNow ? 'syncing' : syncStatus);

  const hasChanges = useMemo(() => {
    const origName = (profile?.name || 'Athlete').trim();
    const origGoal = profile?.goal || GOALS[1];
    const origWeekly = Math.max(1, Math.min(7, Number(profile?.weeklyGoal) || 4));
    const origHeight = Number(profile?.heightCm) || 175;
    const origTarget = Number(profile?.targetWeight) || 72;
    const origWater = Number(profile?.waterGoalMl) || 2500;

    return (
      name.trim() !== origName ||
      goal !== origGoal ||
      weeklyGoal !== origWeekly ||
      Number(heightCm) !== origHeight ||
      Number(targetWeight) !== origTarget ||
      Number(waterGoalMl) !== origWater
    );
  }, [name, goal, weeklyGoal, heightCm, targetWeight, waterGoalMl, profile]);

  const clearFeedback = () => {
    if (errorMsg) setErrorMsg('');
    if (successMsg) setSuccessMsg('');
  };

  const handleSave = async () => {
    if (saving) return;
    clearFeedback();

    const cleanName = name.trim();
    const numHeight = Number(heightCm);
    const numTarget = Number(targetWeight);
    const numWater = Number(waterGoalMl);

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      return;
    }
    if (!heightCm.trim() || Number.isNaN(numHeight) || numHeight < 100 || numHeight > 260) {
      setErrorMsg('Height must be between 100 and 260 cm.');
      return;
    }
    if (!targetWeight.trim() || Number.isNaN(numTarget) || numTarget < 20 || numTarget > 350) {
      setErrorMsg('Target weight must be between 20 and 350 kg.');
      return;
    }
    if (!waterGoalMl.trim() || Number.isNaN(numWater) || numWater < 500 || numWater > 8000) {
      setErrorMsg('Daily water goal must be between 500 and 8000 ml.');
      return;
    }

    setSaving(true);
    try {
      const result = await onSaveProfile?.({
        name: cleanName,
        goal,
        weeklyGoal,
        heightCm: Math.round(numHeight),
        targetWeight: Number(numTarget.toFixed(1)),
        waterGoalMl: Math.round(numWater),
      });

      if (result?.synced === false) {
        setSuccessMsg('Goals saved locally (will sync when online).');
      } else {
        setSuccessMsg('Profile & goals saved to cloud.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncPress = async () => {
    if (syncingNow || !onSyncNow) return;
    clearFeedback();
    setSyncingNow(true);
    try {
      const res = await onSyncNow();
      if (res?.synced) {
        setSuccessMsg('Synced successfully with Supabase.');
      } else {
        setErrorMsg(res?.error || 'Could not reach cloud. Saved locally.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Sync failed. Check internet connection.');
    } finally {
      setSyncingNow(false);
    }
  };

  const confirmSignOut = () => {
    Alert.alert(
      'Sign out of FitPulse?',
      'Your synced workouts and progress remain safely stored in your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            setSigningOut(true);
            try {
              await onSignOut?.();
            } finally {
              setSigningOut(false);
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.screenTitle}>Profile</Text>
        <Text style={styles.screenSub}>
          Manage your fitness targets, hydration goal & cloud account.
        </Text>

        {/* Athlete Identity Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials || 'A'}</Text>
            </View>
            <View style={styles.heroInfo}>
              <Text style={styles.heroName} numberOfLines={1}>
                {profile?.name || 'Athlete'}
              </Text>
              <Text style={styles.heroEmail} numberOfLines={1}>
                {user?.email || 'Local Athlete Account'}
              </Text>
              <View style={styles.badgeRow}>
                <View style={styles.goalTag}>
                  <Ionicons
                    name="trophy-outline"
                    size={11}
                    color={COLORS.primary}
                  />
                  <Text style={styles.goalTagText}>
                    {profile?.goal || GOALS[1]}
                  </Text>
                </View>
                <View style={[styles.syncTag, { backgroundColor: syncMeta.bg }]}>
                  <Ionicons
                    name={syncMeta.icon}
                    size={11}
                    color={syncMeta.color}
                  />
                  <Text style={[styles.syncTagText, { color: syncMeta.color }]}>
                    {syncMeta.label}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.summaryStrip}>
            <View style={styles.summaryCol}>
              <Text style={styles.summaryVal}>{workouts.length}</Text>
              <Text style={styles.summaryLabel}>Workouts</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCol}>
              <Text style={styles.summaryVal}>
                {latestWeight !== null ? `${latestWeight} kg` : '--'}
              </Text>
              <Text style={styles.summaryLabel}>Current</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCol}>
              <Text style={styles.summaryVal}>
                {Number(profile?.weeklyGoal) || 4}/wk
              </Text>
              <Text style={styles.summaryLabel}>Target</Text>
            </View>
          </View>
        </View>

        {/* Edit Profile & Goals Form */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Fitness Goals & Body Metrics</Text>
          <Text style={styles.cardSub}>
            These targets personalize your Home dashboard and BMI insights.
          </Text>

          {/* Name */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Display Name</Text>
            <View style={styles.inputWrap}>
              <Ionicons
                name="person-outline"
                size={17}
                color={COLORS.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={(txt) => {
                  setName(txt);
                  clearFeedback();
                }}
                placeholder="Your full name"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="words"
                maxLength={40}
              />
            </View>
          </View>

          {/* Goal Chips */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Primary Goal</Text>
            <View style={styles.chipRow}>
              {GOALS.map((item) => {
                const active = goal === item;
                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      setGoal(item);
                      clearFeedback();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Weekly Workout Goal Stepper */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Weekly Workout Target</Text>
            <View style={styles.stepperRow}>
              <TouchableOpacity
                style={[
                  styles.stepperBtn,
                  weeklyGoal <= 1 && styles.stepperBtnDisabled,
                ]}
                onPress={() => {
                  setWeeklyGoal((prev) => Math.max(1, prev - 1));
                  clearFeedback();
                }}
                disabled={weeklyGoal <= 1}
              >
                <Ionicons name="remove" size={20} color={COLORS.text} />
              </TouchableOpacity>

              <View style={styles.stepperCenter}>
                <Text style={styles.stepperVal}>{weeklyGoal}</Text>
                <Text style={styles.stepperUnit}>
                  day{weeklyGoal === 1 ? '' : 's'} / week
                </Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.stepperBtn,
                  weeklyGoal >= 7 && styles.stepperBtnDisabled,
                ]}
                onPress={() => {
                  setWeeklyGoal((prev) => Math.min(7, prev + 1));
                  clearFeedback();
                }}
                disabled={weeklyGoal >= 7}
              >
                <Ionicons name="add" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Height & Target Weight Row */}
          <View style={styles.twoColRow}>
            <View style={[styles.fieldGroup, styles.halfLeft]}>
              <Text style={styles.label}>Height</Text>
              <View style={styles.inputWrap}>
                <TextInput
                  style={styles.input}
                  value={heightCm}
                  onChangeText={(txt) => {
                    setHeightCm(sanitizeInteger(txt));
                    clearFeedback();
                  }}
                  keyboardType="number-pad"
                  placeholder="175"
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={3}
                />
                <Text style={styles.unitText}>cm</Text>
              </View>
            </View>

            <View style={[styles.fieldGroup, styles.halfRight]}>
              <Text style={styles.label}>Target Weight</Text>
              <View style={styles.inputWrap}>
                <TextInput
                  style={styles.input}
                  value={targetWeight}
                  onChangeText={(txt) => {
                    setTargetWeight(sanitizeDecimal(txt));
                    clearFeedback();
                  }}
                  keyboardType="decimal-pad"
                  placeholder="72"
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={5}
                />
                <Text style={styles.unitText}>kg</Text>
              </View>
            </View>
          </View>

          {/* Daily Hydration Goal */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Daily Hydration Goal</Text>
            <View style={styles.inputWrap}>
              <Ionicons
                name="water-outline"
                size={17}
                color={COLORS.cyan}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                value={waterGoalMl}
                onChangeText={(txt) => {
                  setWaterGoalMl(sanitizeInteger(txt));
                  clearFeedback();
                }}
                keyboardType="number-pad"
                placeholder="2500"
                placeholderTextColor={COLORS.textMuted}
                maxLength={4}
              />
              <Text style={styles.unitText}>ml</Text>
            </View>

            <View style={styles.presetRow}>
              {WATER_PRESETS.map((ml) => {
                const selected = Number(waterGoalMl) === ml;
                return (
                  <TouchableOpacity
                    key={ml}
                    style={[
                      styles.waterPresetChip,
                      selected && styles.waterPresetChipActive,
                    ]}
                    onPress={() => {
                      setWaterGoalMl(String(ml));
                      clearFeedback();
                    }}
                  >
                    <Text
                      style={[
                        styles.waterPresetText,
                        selected && styles.waterPresetTextActive,
                      ]}
                    >
                      {(ml / 1000).toFixed(1)}L
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Inline Feedback Banners */}
          {!!errorMsg && (
            <View style={styles.errorBox}>
              <Ionicons
                name="alert-circle-outline"
                size={17}
                color={COLORS.danger}
                style={styles.bannerIcon}
              />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {!!successMsg && (
            <View style={styles.successBox}>
              <Ionicons
                name="checkmark-circle-outline"
                size={17}
                color={COLORS.emerald}
                style={styles.bannerIcon}
              />
              <Text style={styles.successText}>{successMsg}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.saveBtn,
              (!hasChanges || saving) && styles.saveBtnDisabled,
            ]}
            onPress={handleSave}
            disabled={!hasChanges || saving}
            activeOpacity={0.85}
          >
            {saving ? (
              <ActivityIndicator size="small" color={COLORS.textOnPrimary} />
            ) : (
              <View style={styles.btnInner}>
                <Ionicons
                  name="save-outline"
                  size={17}
                  color={COLORS.textOnPrimary}
                />
                <Text style={styles.saveBtnText}>
                  {hasChanges ? 'Save Changes' : 'All Changes Saved'}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Cloud Sync & App Details Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account & Sync</Text>

          <View style={styles.rowItem}>
            <View style={[styles.rowIcon, { backgroundColor: syncMeta.bg }]}>
              <Ionicons
                name={syncMeta.icon}
                size={18}
                color={syncMeta.color}
              />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>{syncMeta.label}</Text>
              <Text style={styles.rowSub}>{syncMeta.sub}</Text>
            </View>
            <TouchableOpacity
              style={styles.syncNowBtn}
              onPress={handleSyncPress}
              disabled={syncingNow}
              activeOpacity={0.8}
            >
              {syncingNow ? (
                <ActivityIndicator size="small" color={COLORS.cyan} />
              ) : (
                <Text style={styles.syncNowText}>Sync Now</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.itemDivider} />

          <View style={styles.rowItem}>
            <View
              style={[
                styles.rowIcon,
                { backgroundColor: COLORS.purpleSoft },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color={COLORS.purple}
              />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>FitPulse v1.0.0</Text>
              <Text style={styles.rowSub}>
                Offline-first storage with Supabase RLS security
              </Text>
            </View>
          </View>
        </View>

        {/* Sign Out Button */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={confirmSignOut}
          disabled={signingOut}
          activeOpacity={0.85}
        >
          {signingOut ? (
            <ActivityIndicator size="small" color={COLORS.danger} />
          ) : (
            <View style={styles.btnInner}>
              <Ionicons
                name="log-out-outline"
                size={19}
                color={COLORS.danger}
              />
              <Text style={styles.logoutText}>Sign Out</Text>
            </View>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    paddingHorizontal: SPACING.md,
    paddingTop: 14,
    paddingBottom: 36,
  },
  screenTitle: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  screenSub: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    color: COLORS.primary,
    fontSize: 22,
    fontWeight: '800',
  },
  heroInfo: {
    flex: 1,
  },
  heroName: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
  },
  heroEmail: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  goalTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginRight: 6,
    marginBottom: 4,
  },
  goalTagText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  syncTag: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginBottom: 4,
  },
  syncTagText: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: SPACING.md,
    paddingVertical: 12,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.border,
  },
  summaryVal: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  summaryLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  cardSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
    marginBottom: SPACING.md,
  },
  fieldGroup: {
    marginBottom: SPACING.md,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 7,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    height: 46,
  },
  inputIcon: {
    marginRight: 9,
  },
  input: {
    flex: 1,
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 0,
  },
  unitText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  chipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  chipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  chipTextActive: {
    color: COLORS.primary,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 6,
  },
  stepperBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.4,
  },
  stepperCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  stepperVal: {
    color: COLORS.primary,
    fontSize: 22,
    fontWeight: '800',
    marginRight: 6,
  },
  stepperUnit: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  twoColRow: {
    flexDirection: 'row',
  },
  halfLeft: {
    flex: 1,
    marginRight: 6,
  },
  halfRight: {
    flex: 1,
    marginLeft: 6,
  },
  presetRow: {
    flexDirection: 'row',
    marginTop: 8,
  },
  waterPresetChip: {
    flex: 1,
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingVertical: 7,
    alignItems: 'center',
    marginRight: 6,
  },
  waterPresetChipActive: {
    backgroundColor: COLORS.cyanSoft,
    borderColor: COLORS.cyan,
  },
  waterPresetText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  waterPresetTextActive: {
    color: COLORS.cyan,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: RADIUS.sm,
    padding: 11,
    marginBottom: SPACING.md,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderRadius: RADIUS.sm,
    padding: 11,
    marginBottom: SPACING.md,
  },
  bannerIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  successText: {
    flex: 1,
    color: COLORS.emerald,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.45,
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: COLORS.textOnPrimary,
    fontSize: 15,
    fontWeight: '800',
    marginLeft: 7,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 4,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowBody: {
    flex: 1,
    paddingRight: 8,
  },
  rowTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  syncNowBtn: {
    backgroundColor: COLORS.cyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minWidth: 78,
    alignItems: 'center',
  },
  syncNowText: {
    color: COLORS.cyan,
    fontSize: 12,
    fontWeight: '800',
  },
  itemDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 4,
  },
  logoutBtn: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: RADIUS.md,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    color: COLORS.danger,
    fontSize: 15,
    fontWeight: '800',
    marginLeft: 7,
  },
});