import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme';
import { WORKOUT_TEMPLATES } from '../data/presets';
import { getTodayKey } from '../storage';
import ProgressBar from '../components/ProgressBar';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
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

const formatWorkoutDate = (iso) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recent';
  const today = new Date();
  const yesterday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - 1
  );
  const key = getTodayKey(date);
  if (key === getTodayKey(today)) return 'Today';
  if (key === getTodayKey(yesterday)) return 'Yesterday';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const getSyncBadge = (status) => {
  if (status === 'syncing') {
    return {
      label: 'Syncing',
      color: COLORS.cyan,
      bg: COLORS.cyanSoft,
      icon: 'sync-outline',
    };
  }
  if (status === 'offline') {
    return {
      label: 'Offline',
      color: COLORS.orange,
      bg: COLORS.orangeSoft,
      icon: 'cloud-offline-outline',
    };
  }
  return {
    label: 'Synced',
    color: COLORS.emerald,
    bg: COLORS.emeraldSoft,
    icon: 'cloud-done-outline',
  };
};

export default function HomeScreen({
  profile,
  workouts = [],
  weights = [],
  todayWater = 0,
  activeWorkout = null,
  syncStatus = 'synced',
  onAddWater,
  onResetWater,
  onStartTemplate,
  onResumeWorkout,
  onNavigate,
  onRefresh,
}) {
  const [refreshing, setRefreshing] = useState(false);

  const firstName = (profile?.name || 'Athlete').trim().split(/\s+/)[0];
  const initials = (profile?.name || 'A')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const weeklyGoal = Math.max(1, Number(profile?.weeklyGoal) || 4);
  const waterGoal = Math.max(500, Number(profile?.waterGoalMl) || 2500);
  const targetWeight = Number(profile?.targetWeight) || 72;

  const stats = useMemo(() => {
    const now = new Date();
    const todayIndex = (now.getDay() + 6) % 7; // Mon = 0 ... Sun = 6
    const weekStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - todayIndex
    );

    const workoutDays = new Set();
    let weeklyWorkouts = 0;
    let weeklyCalories = 0;

    for (const w of workouts) {
      const d = new Date(w?.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      workoutDays.add(getTodayKey(d));
      if (d >= weekStart) {
        weeklyWorkouts += 1;
        weeklyCalories += Number(w?.calories) || 0;
      }
    }

    const weekStrip = DAY_LABELS.map((label, idx) => {
      const d = new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() + idx
      );
      const key = getTodayKey(d);
      return {
        label,
        key,
        done: workoutDays.has(key),
        isToday: idx === todayIndex,
      };
    });

    // Streak calculation (checks today first, or yesterday if today not logged yet)
    let streak = 0;
    const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!workoutDays.has(getTodayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (workoutDays.has(getTodayKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      weeklyWorkouts,
      weeklyCalories,
      streak,
      weekStrip,
    };
  }, [workouts]);

  const weeklyPct = Math.min(
    100,
    Math.round((stats.weeklyWorkouts / weeklyGoal) * 100)
  );
  const waterPct = Math.min(100, Math.round((todayWater / waterGoal) * 100));
  const latestWeight = weights.length > 0 ? Number(weights[0].weight) : null;
  const weightDiff =
    latestWeight !== null
      ? Number((latestWeight - targetWeight).toFixed(1))
      : null;

  const recentWorkouts = workouts.slice(0, 3);
  const badge = getSyncBadge(syncStatus);

  const handlePullRefresh = async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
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
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.greeting}>{getGreeting()},</Text>
          <Text style={styles.userName} numberOfLines={1}>
            {firstName}
          </Text>
          <View style={[styles.syncPill, { backgroundColor: badge.bg }]}>
            <Ionicons name={badge.icon} size={12} color={badge.color} />
            <Text style={[styles.syncText, { color: badge.color }]}>
              {badge.label}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.avatarBtn}
          onPress={() => onNavigate?.('Profile')}
          activeOpacity={0.8}
        >
          <Text style={styles.avatarText}>{initials}</Text>
        </TouchableOpacity>
      </View>

      {/* Active Workout Resume Banner */}
      {activeWorkout && (
        <TouchableOpacity
          style={styles.resumeBanner}
          onPress={onResumeWorkout}
          activeOpacity={0.85}
        >
          <View style={styles.resumeIcon}>
            <Ionicons name="play" size={18} color={COLORS.textOnPrimary} />
          </View>
          <View style={styles.resumeInfo}>
            <Text style={styles.resumeTag}>WORKOUT IN PROGRESS</Text>
            <Text style={styles.resumeTitle} numberOfLines={1}>
              {activeWorkout.title || 'Active Session'}
            </Text>
          </View>
          <View style={styles.resumeAction}>
            <Text style={styles.resumeActionText}>Resume</Text>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={COLORS.textOnPrimary}
            />
          </View>
        </TouchableOpacity>
      )}

      {/* Weekly Goal Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.cardEyebrow}>WEEKLY GOAL</Text>
            <View style={styles.heroValueRow}>
              <Text style={styles.heroBig}>{stats.weeklyWorkouts}</Text>
              <Text style={styles.heroSlash}> / {weeklyGoal} workouts</Text>
            </View>
          </View>
          <View style={styles.goalBadge}>
            <Ionicons name="trophy-outline" size={14} color={COLORS.primary} />
            <Text style={styles.goalBadgeText}>{weeklyPct}%</Text>
          </View>
        </View>

        <ProgressBar
          progress={weeklyPct}
          height={10}
          color={COLORS.primary}
          trackColor={COLORS.surfaceInput}
          style={styles.heroBar}
        />

        <View style={styles.weekStrip}>
          {stats.weekStrip.map((day) => (
            <View key={day.key} style={styles.dayCol}>
              <View
                style={[
                  styles.dayDot,
                  day.done && styles.dayDotDone,
                  !day.done && day.isToday && styles.dayDotToday,
                ]}
              >
                {day.done ? (
                  <Ionicons
                    name="checkmark"
                    size={13}
                    color={COLORS.textOnPrimary}
                  />
                ) : (
                  <View
                    style={[
                      styles.innerDot,
                      day.isToday && { backgroundColor: COLORS.primary },
                    ]}
                  />
                )}
              </View>
              <Text
                style={[
                  styles.dayLabel,
                  (day.isToday || day.done) && styles.dayLabelActive,
                ]}
              >
                {day.label}
              </Text>
            </View>
          ))}
        </View>

        <Text style={styles.heroFooter}>
          {stats.weeklyWorkouts >= weeklyGoal
            ? 'Weekly target crushed! Keep the momentum going.'
            : `${weeklyGoal - stats.weeklyWorkouts} more workout${
                weeklyGoal - stats.weeklyWorkouts === 1 ? '' : 's'
              } to hit your target (${profile?.goal || 'Build Muscle'}).`}
        </Text>
      </View>

      {/* 2x2 Quick Stats */}
      <View style={styles.statGrid}>
        <View style={[styles.statCard, styles.statCardLeft]}>
          <View style={[styles.statIcon, { backgroundColor: COLORS.orangeSoft }]}>
            <Ionicons name="flame-outline" size={18} color={COLORS.orange} />
          </View>
          <Text style={styles.statValue}>{stats.streak}d</Text>
          <Text style={styles.statLabel}>Current Streak</Text>
        </View>

        <View style={[styles.statCard, styles.statCardRight]}>
          <View style={[styles.statIcon, { backgroundColor: COLORS.purpleSoft }]}>
            <Ionicons name="flash-outline" size={18} color={COLORS.purple} />
          </View>
          <Text style={styles.statValue}>{stats.weeklyCalories}</Text>
          <Text style={styles.statLabel}>Week kcal Burned</Text>
        </View>

        <View style={[styles.statCard, styles.statCardLeft]}>
          <View style={[styles.statIcon, { backgroundColor: COLORS.primarySoft }]}>
            <Ionicons name="barbell-outline" size={18} color={COLORS.primary} />
          </View>
          <Text style={styles.statValue}>{workouts.length}</Text>
          <Text style={styles.statLabel}>Total Workouts</Text>
        </View>

        <TouchableOpacity
          style={[styles.statCard, styles.statCardRight]}
          onPress={() => onNavigate?.('Progress')}
          activeOpacity={0.8}
        >
          <View style={[styles.statIcon, { backgroundColor: COLORS.emeraldSoft }]}>
            <Ionicons name="scale-outline" size={18} color={COLORS.emerald} />
          </View>
          <Text style={styles.statValue}>
            {latestWeight !== null ? `${latestWeight} kg` : '--'}
          </Text>
          <Text style={styles.statLabel}>
            {weightDiff === null
              ? 'Log Weight'
              : weightDiff === 0
              ? 'At Target'
              : `${weightDiff > 0 ? '+' : ''}${weightDiff} kg vs goal`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Hydration Tracker */}
      <View style={styles.waterCard}>
        <View style={styles.waterHeader}>
          <View style={styles.waterTitleRow}>
            <View style={[styles.statIcon, { backgroundColor: COLORS.cyanSoft, marginBottom: 0 }]}>
              <Ionicons name="water-outline" size={18} color={COLORS.cyan} />
            </View>
            <View style={styles.waterTextBlock}>
              <Text style={styles.sectionTitleSmall}>Daily Hydration</Text>
              <Text style={styles.waterSub}>
                {todayWater} / {waterGoal} ml ({waterPct}%)
              </Text>
            </View>
          </View>
          {todayWater > 0 && (
            <TouchableOpacity
              style={styles.resetBtn}
              onPress={onResetWater}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh-outline" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <ProgressBar
          progress={waterPct}
          height={9}
          color={COLORS.cyan}
          trackColor={COLORS.surfaceInput}
          style={styles.waterBar}
        />

        <View style={styles.waterActions}>
          <TouchableOpacity
            style={styles.waterBtn}
            onPress={() => onAddWater?.(250)}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={15} color={COLORS.cyan} />
            <Text style={styles.waterBtnText}>250 ml</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.waterBtn, styles.waterBtnPrimary]}
            onPress={() => onAddWater?.(500)}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={15} color={COLORS.textOnPrimary} />
            <Text style={styles.waterBtnPrimaryText}>500 ml</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.waterBtn, todayWater <= 0 && styles.waterBtnDisabled]}
            onPress={() => onAddWater?.(-250)}
            disabled={todayWater <= 0}
            activeOpacity={0.8}
          >
            <Ionicons
              name="remove"
              size={15}
              color={todayWater > 0 ? COLORS.textSecondary : COLORS.textMuted}
            />
            <Text
              style={[
                styles.waterBtnUndoText,
                todayWater <= 0 && { color: COLORS.textMuted },
              ]}
            >
              250 ml
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Quick Start Templates */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Quick Start</Text>
        <TouchableOpacity onPress={() => onNavigate?.('Workout')}>
          <Text style={styles.sectionLink}>All Routines</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.templateScroll}
      >
        {WORKOUT_TEMPLATES.map((template) => (
          <TouchableOpacity
            key={template.id}
            style={styles.templateCard}
            onPress={() => onStartTemplate?.(template)}
            activeOpacity={0.85}
          >
            <View
              style={[
                styles.templateIcon,
                { backgroundColor: `${template.color}22` },
              ]}
            >
              <Ionicons
                name={template.icon}
                size={22}
                color={template.color}
              />
            </View>
            <Text style={styles.templateTitle}>{template.title}</Text>
            <Text style={styles.templateSub} numberOfLines={2}>
              {template.subtitle}
            </Text>
            <View style={styles.templateMetaRow}>
              <Ionicons
                name="time-outline"
                size={12}
                color={COLORS.textMuted}
              />
              <Text style={styles.templateMetaText}>{template.duration}</Text>
              <Text style={styles.metaDot}>•</Text>
              <Text style={[styles.templateDiff, { color: template.color }]}>
                {template.difficulty}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Recent Activity */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Activity</Text>
        <TouchableOpacity onPress={() => onNavigate?.('Progress')}>
          <Text style={styles.sectionLink}>View All</Text>
        </TouchableOpacity>
      </View>

      {recentWorkouts.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Ionicons
              name="calendar-outline"
              size={24}
              color={COLORS.primary}
            />
          </View>
          <Text style={styles.emptyTitle}>No workouts logged yet</Text>
          <Text style={styles.emptySub}>
            Pick a Quick Start routine above to log your first session and start
            building your streak.
          </Text>
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => onNavigate?.('Workout')}
            activeOpacity={0.85}
          >
            <Text style={styles.emptyBtnText}>Start a Workout</Text>
          </TouchableOpacity>
        </View>
      ) : (
        recentWorkouts.map((item) => (
          <View key={item.id} style={styles.activityCard}>
            <View style={styles.activityIcon}>
              <Ionicons
                name="barbell-outline"
                size={18}
                color={COLORS.primary}
              />
            </View>
            <View style={styles.activityBody}>
              <View style={styles.activityTop}>
                <Text style={styles.activityTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.activityDate}>
                  {formatWorkoutDate(item.createdAt)}
                </Text>
              </View>
              <Text style={styles.activityMeta}>
                {formatDuration(item.durationSec)} • {item.setsCompleted} sets •{' '}
                {item.volume} kg vol • {item.calories} kcal
              </Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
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
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  headerLeft: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  greeting: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
  userName: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginTop: 1,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginTop: 6,
  },
  syncText: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  avatarBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: COLORS.primary,
    fontSize: 17,
    fontWeight: '800',
  },
  resumeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    padding: 14,
    marginBottom: SPACING.md,
  },
  resumeIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(9, 13, 22, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  resumeInfo: {
    flex: 1,
  },
  resumeTag: {
    color: COLORS.textOnPrimary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    opacity: 0.72,
  },
  resumeTitle: {
    color: COLORS.textOnPrimary,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 1,
  },
  resumeAction: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  resumeActionText: {
    color: COLORS.textOnPrimary,
    fontSize: 13,
    fontWeight: '800',
    marginRight: 2,
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardEyebrow: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
  },
  heroBig: {
    color: COLORS.text,
    fontSize: 34,
    fontWeight: '800',
  },
  heroSlash: {
    color: COLORS.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  goalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  goalBadgeText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
    marginLeft: 4,
  },
  heroBar: {
    marginTop: 14,
  },
  weekStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  dayCol: {
    alignItems: 'center',
    flex: 1,
  },
  dayDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotDone: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dayDotToday: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  innerDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.borderLight,
  },
  dayLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 5,
  },
  dayLabelActive: {
    color: COLORS.text,
    fontWeight: '700',
  },
  heroFooter: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 14,
    lineHeight: 18,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  statCard: {
    width: '48.2%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: SPACING.sm,
  },
  statCardLeft: {
    marginRight: '3.6%',
  },
  statCardRight: {},
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  statValue: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
  },
  statLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  waterCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  waterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  waterTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  waterTextBlock: {
    marginLeft: 10,
  },
  sectionTitleSmall: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  waterSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 1,
  },
  resetBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waterBar: {
    marginVertical: 14,
  },
  waterActions: {
    flexDirection: 'row',
  },
  waterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    marginRight: 8,
  },
  waterBtnPrimary: {
    backgroundColor: COLORS.cyan,
    borderColor: COLORS.cyan,
  },
  waterBtnDisabled: {
    opacity: 0.5,
    marginRight: 0,
  },
  waterBtnText: {
    color: COLORS.cyan,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 3,
  },
  waterBtnPrimaryText: {
    color: COLORS.textOnPrimary,
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 3,
  },
  waterBtnUndoText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
  },
  sectionLink: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  templateScroll: {
    paddingBottom: SPACING.lg,
  },
  templateCard: {
    width: 178,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginRight: 12,
  },
  templateIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  templateTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  templateSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 3,
    lineHeight: 16,
    minHeight: 32,
  },
  templateMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  templateMetaText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 4,
  },
  metaDot: {
    color: COLORS.textMuted,
    marginHorizontal: 5,
    fontSize: 11,
  },
  templateDiff: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 19,
  },
  emptyBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: 20,
    paddingVertical: 11,
    marginTop: SPACING.md,
  },
  emptyBtnText: {
    color: COLORS.textOnPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: SPACING.sm,
  },
  activityIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  activityBody: {
    flex: 1,
  },
  activityTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  activityDate: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  activityMeta: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 4,
  },
});