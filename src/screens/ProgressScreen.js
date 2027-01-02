import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  RefreshControl,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme';
import { getTodayKey } from '../storage';
import ProgressBar from '../components/ProgressBar';

const sanitizeDecimal = (text) => {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 2) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('')}`;
};

const formatDuration = (sec) => {
  const total = Math.max(0, Math.round(Number(sec) || 0));
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
};

const formatShortDate = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  const today = new Date();
  const yesterday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 1
  );
  const key = getTodayKey(d);
  if (key === getTodayKey(today)) return 'Today';
  if (key === getTodayKey(yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const formatCompactValue = (val) => {
  const n = Math.round(Number(val) || 0);
  if (n >= 1000) {
    return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  }
  return String(n);
};

const getBmiInfo = (weightKg, heightCm) => {
  const w = Number(weightKg) || 0;
  const hM = (Number(heightCm) || 0) / 100;
  if (w <= 0 || hM <= 0.5) return null;
  const value = w / (hM * hM);
  let label = 'Healthy';
  let color = COLORS.emerald;
  let bg = COLORS.emeraldSoft;

  if (value < 18.5) {
    label = 'Underweight';
    color = COLORS.cyan;
    bg = COLORS.cyanSoft;
  } else if (value >= 25 && value < 30) {
    label = 'Overweight';
    color = COLORS.orange;
    bg = COLORS.orangeSoft;
  } else if (value >= 30) {
    label = 'Obese';
    color = COLORS.danger;
    bg = COLORS.dangerSoft;
  }

  return { value: value.toFixed(1), label, color, bg };
};

export default function ProgressScreen({
  profile,
  workouts = [],
  weights = [],
  waterLogs = {},
  onAddWeight,
  onDeleteWeight,
  onDeleteWorkout,
  onRefresh,
}) {
  const [tab, setTab] = useState('workouts'); // 'workouts' | 'weight'
  const [chartMode, setChartMode] = useState('calories'); // 'calories' | 'volume'
  const [refreshing, setRefreshing] = useState(false);

  // Log weight form state
  const [weightInput, setWeightInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [weightError, setWeightError] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);

  const targetWeight = Number(profile?.targetWeight) || 72;
  const heightCm = Number(profile?.heightCm) || 175;
  const waterGoalMl = Math.max(500, Number(profile?.waterGoalMl) || 2500);

  // Workout lifetime totals + last 7 days chart
  const workoutStats = useMemo(() => {
    let totalVolume = 0;
    let totalCalories = 0;
    let totalDurationSec = 0;

    const now = new Date();
    const days = [];
    const dayMap = {};

    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = getTodayKey(d);
      const dayLabel = d
        .toLocaleDateString('en-US', { weekday: 'short' })
        .slice(0, 3);
      const item = {
        key,
        label: dayLabel,
        isToday: i === 0,
        calories: 0,
        volume: 0,
        count: 0,
        waterMl: Number(waterLogs?.[key]) || 0,
      };
      days.push(item);
      dayMap[key] = item;
    }

    for (const w of workouts) {
      const vol = Number(w?.volume) || 0;
      const cal = Number(w?.calories) || 0;
      const dur = Number(w?.durationSec) || 0;
      totalVolume += vol;
      totalCalories += cal;
      totalDurationSec += dur;

      const d = new Date(w?.createdAt);
      if (!Number.isNaN(d.getTime())) {
        const key = getTodayKey(d);
        if (dayMap[key]) {
          dayMap[key].calories += cal;
          dayMap[key].volume += vol;
          dayMap[key].count += 1;
        }
      }
    }

    const totalWater7d = days.reduce((acc, item) => acc + item.waterMl, 0);
    const avgWater7d = Math.round(totalWater7d / 7);
    const hydrationGoalDays = days.filter(
      (item) => item.waterMl >= waterGoalMl
    ).length;

    return {
      totalWorkouts: workouts.length,
      totalVolume: Math.round(totalVolume),
      totalCalories: Math.round(totalCalories),
      totalDurationSec,
      days,
      avgWater7d,
      hydrationGoalDays,
    };
  }, [workouts, waterLogs, waterGoalMl]);

  const maxChartVal = useMemo(() => {
    const values = workoutStats.days.map((d) =>
      chartMode === 'calories' ? d.calories : d.volume
    );
    return Math.max(1, ...values);
  }, [workoutStats.days, chartMode]);

  // Weight stats + chart (oldest -> newest)
  const weightStats = useMemo(() => {
    const latest = weights.length > 0 ? Number(weights[0].weight) : null;
    const oldest =
      weights.length > 0 ? Number(weights[weights.length - 1].weight) : null;
    const diffGoal =
      latest !== null ? Number((latest - targetWeight).toFixed(1)) : null;
    const totalChange =
      latest !== null && oldest !== null && weights.length > 1
        ? Number((latest - oldest).toFixed(1))
        : 0;

    let goalProgressPct = 0;
    if (latest !== null && oldest !== null) {
      if (Math.abs(latest - targetWeight) < 0.05) {
        goalProgressPct = 100;
      } else if (weights.length > 1 && oldest !== targetWeight) {
        const startDist = Math.abs(oldest - targetWeight);
        const currentDist = Math.abs(latest - targetWeight);
        const movedTowardGoal = startDist - currentDist;
        goalProgressPct = Math.max(
          0,
          Math.min(100, Math.round((movedTowardGoal / startDist) * 100))
        );
      }
    }

    const recent = weights.slice(0, 7).reverse();
    const numeric = recent.map((item) => Number(item.weight) || 0);
    const minW = numeric.length > 0 ? Math.min(...numeric) : 0;
    const maxW = numeric.length > 0 ? Math.max(...numeric) : 0;

    const trendBars = recent.map((item) => {
      const val = Number(item.weight) || 0;
      const heightPct =
        maxW === minW
          ? 65
          : Math.round(28 + ((val - minW) / (maxW - minW)) * 72);
      const d = new Date(item.createdAt);
      const label = Number.isNaN(d.getTime())
        ? ''
        : d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' });
      return {
        id: item.id,
        weight: val,
        label,
        heightPct,
      };
    });

    const bmi = latest !== null ? getBmiInfo(latest, heightCm) : null;

    return {
      latest,
      oldest,
      diffGoal,
      totalChange,
      goalProgressPct,
      trendBars,
      bmi,
    };
  }, [weights, targetWeight, heightCm]);

  const handlePullRefresh = async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveWeight = async () => {
    if (savingWeight) return;
    setWeightError('');

    const parsed = Number(weightInput);
    if (!weightInput.trim() || Number.isNaN(parsed)) {
      setWeightError('Please enter your current weight in kg.');
      return;
    }
    if (parsed < 20 || parsed > 400) {
      setWeightError('Weight must be between 20 kg and 400 kg.');
      return;
    }

    setSavingWeight(true);
    try {
      await onAddWeight?.({
        weight: Number(parsed.toFixed(1)),
        note: noteInput.trim(),
      });
      setWeightInput('');
      setNoteInput('');
    } finally {
      setSavingWeight(false);
    }
  };

  const confirmDeleteWorkout = (item) => {
    Alert.alert(
      'Delete workout?',
      `Remove "${item.title || 'Workout'}" from your history?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDeleteWorkout?.(item.id),
        },
      ]
    );
  };

  const confirmDeleteWeight = (item) => {
    Alert.alert(
      'Delete weight entry?',
      `Remove ${item.weight} kg logged on ${formatShortDate(item.createdAt)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDeleteWeight?.(item.id),
        },
      ]
    );
  };

  const avgHydrationPct = Math.min(
    100,
    Math.round((workoutStats.avgWater7d / waterGoalMl) * 100)
  );

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
            progressBackgroundColor={COLORS.surfaceElevated}
          />
        }
      >
        <Text style={styles.screenTitle}>Progress</Text>
        <Text style={styles.screenSub}>
          Analyze your training history, hydration & body weight trends.
        </Text>

        {/* Segment Switcher */}
        <View style={styles.segmentWrap}>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              tab === 'workouts' && styles.segmentBtnActive,
            ]}
            onPress={() => setTab('workouts')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="barbell-outline"
              size={15}
              color={tab === 'workouts' ? COLORS.primary : COLORS.textMuted}
              style={styles.segmentIcon}
            />
            <Text
              style={[
                styles.segmentText,
                tab === 'workouts' && styles.segmentTextActive,
              ]}
            >
              Workouts ({workouts.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentBtn,
              tab === 'weight' && styles.segmentBtnActive,
            ]}
            onPress={() => setTab('weight')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="scale-outline"
              size={15}
              color={tab === 'weight' ? COLORS.primary : COLORS.textMuted}
              style={styles.segmentIcon}
            />
            <Text
              style={[
                styles.segmentText,
                tab === 'weight' && styles.segmentTextActive,
              ]}
            >
              Body Weight ({weights.length})
            </Text>
          </TouchableOpacity>
        </View>

        {tab === 'workouts' ? (
          <>
            {/* Lifetime 2x2 Summary KPIs */}
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, styles.kpiLeft]}>
                <View
                  style={[styles.kpiIcon, { backgroundColor: COLORS.primarySoft }]}
                >
                  <Ionicons
                    name="trophy-outline"
                    size={17}
                    color={COLORS.primary}
                  />
                </View>
                <Text style={styles.kpiVal}>{workoutStats.totalWorkouts}</Text>
                <Text style={styles.kpiLabel}>Total Sessions</Text>
              </View>

              <View style={styles.kpiCard}>
                <View
                  style={[styles.kpiIcon, { backgroundColor: COLORS.cyanSoft }]}
                >
                  <Ionicons
                    name="layers-outline"
                    size={17}
                    color={COLORS.cyan}
                  />
                </View>
                <Text style={styles.kpiVal}>
                  {formatCompactValue(workoutStats.totalVolume)} kg
                </Text>
                <Text style={styles.kpiLabel}>Total Volume</Text>
              </View>

              <View style={[styles.kpiCard, styles.kpiLeft]}>
                <View
                  style={[styles.kpiIcon, { backgroundColor: COLORS.purpleSoft }]}
                >
                  <Ionicons
                    name="time-outline"
                    size={17}
                    color={COLORS.purple}
                  />
                </View>
                <Text style={styles.kpiVal}>
                  {formatDuration(workoutStats.totalDurationSec)}
                </Text>
                <Text style={styles.kpiLabel}>Time Trained</Text>
              </View>

              <View style={styles.kpiCard}>
                <View
                  style={[styles.kpiIcon, { backgroundColor: COLORS.orangeSoft }]}
                >
                  <Ionicons
                    name="flame-outline"
                    size={17}
                    color={COLORS.orange}
                  />
                </View>
                <Text style={styles.kpiVal}>
                  {formatCompactValue(workoutStats.totalCalories)}
                </Text>
                <Text style={styles.kpiLabel}>Total kcal Burned</Text>
              </View>
            </View>

            {/* 7-Day Activity Bar Chart */}
            <View style={styles.card}>
              <View style={styles.chartHeader}>
                <View>
                  <Text style={styles.cardTitle}>Last 7 Days</Text>
                  <Text style={styles.cardSub}>
                    {chartMode === 'calories'
                      ? 'Calories burned per day'
                      : 'Volume lifted (kg) per day'}
                  </Text>
                </View>

                <View style={styles.miniToggle}>
                  <TouchableOpacity
                    style={[
                      styles.miniToggleBtn,
                      chartMode === 'calories' && styles.miniToggleBtnActive,
                    ]}
                    onPress={() => setChartMode('calories')}
                  >
                    <Text
                      style={[
                        styles.miniToggleText,
                        chartMode === 'calories' && styles.miniToggleTextActive,
                      ]}
                    >
                      kcal
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.miniToggleBtn,
                      chartMode === 'volume' && styles.miniToggleBtnActive,
                    ]}
                    onPress={() => setChartMode('volume')}
                  >
                    <Text
                      style={[
                        styles.miniToggleText,
                        chartMode === 'volume' && styles.miniToggleTextActive,
                      ]}
                    >
                      vol
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.barChartArea}>
                {workoutStats.days.map((day) => {
                  const val =
                    chartMode === 'calories' ? day.calories : day.volume;
                  const pct =
                    val > 0 ? Math.max(10, Math.round((val / maxChartVal) * 100)) : 4;
                  const activeColor =
                    chartMode === 'calories' ? COLORS.primary : COLORS.cyan;
                  return (
                    <View key={day.key} style={styles.barCol}>
                      <Text style={styles.barTopVal}>
                        {val > 0 ? formatCompactValue(val) : ''}
                      </Text>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${pct}%`,
                              backgroundColor:
                                val > 0 ? activeColor : COLORS.surfaceElevated,
                            },
                          ]}
                        />
                      </View>
                      <Text
                        style={[
                          styles.barLabel,
                          day.isToday && styles.barLabelToday,
                        ]}
                      >
                        {day.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* 7-Day Hydration Consistency */}
            <View style={styles.card}>
              <View style={styles.hydrationTop}>
                <View style={styles.hydrationTitleWrap}>
                  <View
                    style={[
                      styles.kpiIcon,
                      { backgroundColor: COLORS.cyanSoft, marginBottom: 0 },
                    ]}
                  >
                    <Ionicons
                      name="water-outline"
                      size={17}
                      color={COLORS.cyan}
                    />
                  </View>
                  <View style={styles.hydrationText}>
                    <Text style={styles.cardTitle}>7-Day Hydration</Text>
                    <Text style={styles.cardSub}>
                      Avg {workoutStats.avgWater7d} ml / day •{' '}
                      {workoutStats.hydrationGoalDays}/7 goals hit
                    </Text>
                  </View>
                </View>
                <Text style={styles.hydrationPct}>{avgHydrationPct}%</Text>
              </View>
              <ProgressBar
                progress={avgHydrationPct}
                height={8}
                color={COLORS.cyan}
                trackColor={COLORS.surfaceInput}
                style={styles.hydrationBar}
              />
            </View>

            {/* Workout History */}
            <Text style={styles.sectionHeading}>Workout History</Text>

            {workouts.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons
                  name="calendar-outline"
                  size={28}
                  color={COLORS.primary}
                />
                <Text style={styles.emptyTitle}>No sessions recorded yet</Text>
                <Text style={styles.emptySub}>
                  Complete a workout from the Workout tab to see your full
                  history and charts here.
                </Text>
              </View>
            ) : (
              workouts.map((item) => (
                <View key={item.id} style={styles.historyCard}>
                  <View style={styles.historyIcon}>
                    <Ionicons
                      name="barbell-outline"
                      size={18}
                      color={COLORS.primary}
                    />
                  </View>
                  <View style={styles.historyBody}>
                    <View style={styles.historyTopRow}>
                      <Text style={styles.historyTitle} numberOfLines={1}>
                        {item.title || 'Workout'}
                      </Text>
                      <Text style={styles.historyDate}>
                        {formatShortDate(item.createdAt)}
                      </Text>
                    </View>
                    <Text style={styles.historyMeta}>
                      {formatDuration(item.durationSec)} • {item.exercisesCount}{' '}
                      ex • {item.setsCompleted} sets • {item.volume} kg •{' '}
                      {item.calories} kcal
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.deleteIconBtn}
                    onPress={() => confirmDeleteWorkout(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={COLORS.danger}
                    />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </>
        ) : (
          <>
            {/* Body Weight Summary & BMI Card */}
            <View style={styles.card}>
              <View style={styles.weightSummaryTop}>
                <View>
                  <Text style={styles.eyebrow}>CURRENT WEIGHT</Text>
                  <View style={styles.weightBigRow}>
                    <Text style={styles.weightBig}>
                      {weightStats.latest !== null
                        ? weightStats.latest
                        : '--'}
                    </Text>
                    <Text style={styles.weightUnit}> kg</Text>
                  </View>
                </View>

                {weightStats.bmi && (
                  <View
                    style={[
                      styles.bmiPill,
                      { backgroundColor: weightStats.bmi.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.bmiVal,
                        { color: weightStats.bmi.color },
                      ]}
                    >
                      BMI {weightStats.bmi.value}
                    </Text>
                    <Text
                      style={[
                        styles.bmiLabel,
                        { color: weightStats.bmi.color },
                      ]}
                    >
                      {weightStats.bmi.label}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.weightMetaStrip}>
                <View style={styles.weightMetaBox}>
                  <Text style={styles.weightMetaLabel}>Target</Text>
                  <Text style={styles.weightMetaVal}>{targetWeight} kg</Text>
                </View>
                <View style={styles.weightMetaDivider} />
                <View style={styles.weightMetaBox}>
                  <Text style={styles.weightMetaLabel}>Vs Target</Text>
                  <Text style={styles.weightMetaVal}>
                    {weightStats.diffGoal === null
                      ? '--'
                      : weightStats.diffGoal === 0
                      ? 'Reached!'
                      : `${weightStats.diffGoal > 0 ? '+' : ''}${weightStats.diffGoal} kg`}
                  </Text>
                </View>
                <View style={styles.weightMetaDivider} />
                <View style={styles.weightMetaBox}>
                  <Text style={styles.weightMetaLabel}>Change</Text>
                  <Text style={styles.weightMetaVal}>
                    {weights.length < 2
                      ? '--'
                      : `${weightStats.totalChange > 0 ? '+' : ''}${weightStats.totalChange} kg`}
                  </Text>
                </View>
              </View>

              {weightStats.latest !== null && (
                <View style={styles.goalProgWrap}>
                  <View style={styles.goalProgRow}>
                    <Text style={styles.goalProgLabel}>Goal Progress</Text>
                    <Text style={styles.goalProgPct}>
                      {weightStats.goalProgressPct}%
                    </Text>
                  </View>
                  <ProgressBar
                    progress={weightStats.goalProgressPct}
                    height={8}
                    color={COLORS.emerald}
                    trackColor={COLORS.surfaceInput}
                  />
                </View>
              )}
            </View>

            {/* Log Weight Form */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Log Weight</Text>
              <Text style={styles.cardSub}>
                Saved offline and synced to your Supabase account.
              </Text>

              <View style={styles.formRow}>
                <View style={styles.weightInputWrap}>
                  <TextInput
                    style={styles.formInput}
                    placeholder="Weight (kg)"
                    placeholderTextColor={COLORS.textMuted}
                    keyboardType="decimal-pad"
                    value={weightInput}
                    onChangeText={(txt) => {
                      setWeightError('');
                      setWeightInput(sanitizeDecimal(txt));
                    }}
                  />
                </View>

                <View style={styles.noteInputWrap}>
                  <TextInput
                    style={styles.formInput}
                    placeholder="Note (optional)"
                    placeholderTextColor={COLORS.textMuted}
                    value={noteInput}
                    onChangeText={setNoteInput}
                  />
                </View>
              </View>

              {!!weightError && (
                <Text style={styles.errorText}>{weightError}</Text>
              )}

              <TouchableOpacity
                style={[styles.saveBtn, savingWeight && styles.saveBtnDisabled]}
                onPress={handleSaveWeight}
                disabled={savingWeight}
                activeOpacity={0.85}
              >
                {savingWeight ? (
                  <ActivityIndicator
                    size="small"
                    color={COLORS.textOnPrimary}
                  />
                ) : (
                  <View style={styles.saveBtnInner}>
                    <Ionicons
                      name="add-circle-outline"
                      size={18}
                      color={COLORS.textOnPrimary}
                    />
                    <Text style={styles.saveBtnText}>Save Weight Entry</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* Weight Trend Bar Chart */}
            {weightStats.trendBars.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Weight Trend</Text>
                <Text style={styles.cardSub}>
                  Last {weightStats.trendBars.length} weigh-ins (oldest to newest)
                </Text>

                <View style={styles.barChartArea}>
                  {weightStats.trendBars.map((bar, idx) => {
                    const isLatest = idx === weightStats.trendBars.length - 1;
                    return (
                      <View key={bar.id} style={styles.barCol}>
                        <Text
                          style={[
                            styles.barTopVal,
                            isLatest && { color: COLORS.emerald },
                          ]}
                        >
                          {bar.weight}
                        </Text>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                height: `${bar.heightPct}%`,
                                backgroundColor: isLatest
                                  ? COLORS.emerald
                                  : COLORS.purple,
                              },
                            ]}
                          />
                        </View>
                        <Text
                          style={[
                            styles.barLabel,
                            isLatest && styles.barLabelToday,
                          ]}
                        >
                          {bar.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Weight History */}
            <Text style={styles.sectionHeading}>Weigh-In History</Text>

            {weights.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons
                  name="scale-outline"
                  size={28}
                  color={COLORS.emerald}
                />
                <Text style={styles.emptyTitle}>No weight logs yet</Text>
                <Text style={styles.emptySub}>
                  Use the form above to record your first weigh-in and unlock
                  your BMI and progress chart.
                </Text>
              </View>
            ) : (
              weights.map((item, idx) => {
                const prev = weights[idx + 1];
                const delta = prev
                  ? Number((Number(item.weight) - Number(prev.weight)).toFixed(1))
                  : null;
                return (
                  <View key={item.id} style={styles.historyCard}>
                    <View
                      style={[
                        styles.historyIcon,
                        { backgroundColor: COLORS.emeraldSoft },
                      ]}
                    >
                      <Ionicons
                        name="trending-up-outline"
                        size={18}
                        color={COLORS.emerald}
                      />
                    </View>
                    <View style={styles.historyBody}>
                      <View style={styles.historyTopRow}>
                        <Text style={styles.historyTitle}>
                          {item.weight} kg
                        </Text>
                        {delta !== null && delta !== 0 && (
                          <View
                            style={[
                              styles.deltaPill,
                              {
                                backgroundColor:
                                  delta < 0
                                    ? COLORS.emeraldSoft
                                    : COLORS.orangeSoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.deltaText,
                                {
                                  color:
                                    delta < 0 ? COLORS.emerald : COLORS.orange,
                                },
                              ]}
                            >
                              {delta > 0 ? '+' : ''}
                              {delta} kg
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.historyMeta}>
                        {formatShortDate(item.createdAt)}
                        {item.note ? ` • ${item.note}` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.deleteIconBtn}
                      onPress={() => confirmDeleteWeight(item)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={COLORS.danger}
                      />
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </>
        )}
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
    paddingBottom: 34,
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
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  segmentIcon: {
    marginRight: 6,
  },
  segmentText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: COLORS.text,
    fontWeight: '700',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  kpiCard: {
    width: '48.2%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: SPACING.sm,
  },
  kpiLeft: {
    marginRight: '3.6%',
  },
  kpiIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  kpiVal: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '800',
  },
  kpiLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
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
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  miniToggle: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceInput,
    borderRadius: RADIUS.full,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  miniToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  miniToggleBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  miniToggleText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  miniToggleTextActive: {
    color: COLORS.primary,
  },
  barChartArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 148,
    paddingTop: 6,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  barTopVal: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
    height: 14,
  },
  barTrack: {
    width: 22,
    height: 98,
    backgroundColor: COLORS.surfaceInput,
    borderRadius: RADIUS.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  barFill: {
    width: '100%',
    borderRadius: RADIUS.sm,
  },
  barLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 6,
  },
  barLabelToday: {
    color: COLORS.text,
    fontWeight: '800',
  },
  hydrationTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  hydrationTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  hydrationText: {
    marginLeft: 10,
    flex: 1,
  },
  hydrationPct: {
    color: COLORS.cyan,
    fontSize: 16,
    fontWeight: '800',
    marginLeft: 8,
  },
  hydrationBar: {
    marginTop: 12,
  },
  sectionHeading: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: SPACING.sm,
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 10,
  },
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 19,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 13,
    marginBottom: SPACING.sm,
  },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  historyBody: {
    flex: 1,
    paddingRight: 8,
  },
  historyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  historyDate: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  historyMeta: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
  deleteIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  weightSummaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  weightBigRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
  },
  weightBig: {
    color: COLORS.text,
    fontSize: 36,
    fontWeight: '800',
  },
  weightUnit: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '600',
  },
  bmiPill: {
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'center',
  },
  bmiVal: {
    fontSize: 13,
    fontWeight: '800',
  },
  bmiLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  weightMetaStrip: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceInput,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 11,
    marginTop: 14,
  },
  weightMetaBox: {
    flex: 1,
    alignItems: 'center',
  },
  weightMetaDivider: {
    width: 1,
    backgroundColor: COLORS.border,
  },
  weightMetaLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  weightMetaVal: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  goalProgWrap: {
    marginTop: 14,
  },
  goalProgRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  goalProgLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  goalProgPct: {
    color: COLORS.emerald,
    fontSize: 12,
    fontWeight: '800',
  },
  formRow: {
    flexDirection: 'row',
    marginTop: 12,
  },
  weightInputWrap: {
    width: '38%',
    marginRight: 8,
  },
  noteInputWrap: {
    flex: 1,
  },
  formInput: {
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    color: COLORS.text,
    fontSize: 14,
    height: 46,
    paddingHorizontal: 12,
    paddingVertical: 0,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 12,
    marginTop: 8,
  },
  saveBtn: {
    backgroundColor: COLORS.emerald,
    borderRadius: RADIUS.md,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  saveBtnDisabled: {
    opacity: 0.7,
  },
  saveBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  saveBtnText: {
    color: COLORS.textOnPrimary,
    fontSize: 14,
    fontWeight: '800',
    marginLeft: 6,
  },
  deltaPill: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  deltaText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
