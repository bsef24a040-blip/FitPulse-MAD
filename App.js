import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase, isSupabaseConfigured } from './src/supabase';
import { COLORS, RADIUS } from './src/theme';
import {
  createEmptyState,
  getTodayKey,
  loadLocalState,
  saveLocalState,
  loadActiveWorkout,
  saveActiveWorkout,
  syncFromCloud,
  saveProfile,
  addWorkoutLog,
  deleteWorkoutLog,
  addWeightLog,
  deleteWeightLog,
  saveWaterLog,
} from './src/storage';
import AuthScreen from './src/screens/AuthScreen';
import HomeScreen from './src/screens/HomeScreen';
import WorkoutScreen from './src/screens/WorkoutScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import ProfileScreen from './src/screens/ProfileScreen';

const TABS = [
  { key: 'Home', label: 'Home', icon: 'home-outline', iconActive: 'home' },
  {
    key: 'Workout',
    label: 'Workout',
    icon: 'barbell-outline',
    iconActive: 'barbell',
  },
  {
    key: 'Progress',
    label: 'Progress',
    icon: 'stats-chart-outline',
    iconActive: 'stats-chart',
  },
  {
    key: 'Profile',
    label: 'Profile',
    icon: 'person-outline',
    iconActive: 'person',
  },
];

const makeId = (prefix = 'id') =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const getFallbackName = (user) => {
  const metaName = user?.user_metadata?.full_name?.trim();
  if (metaName) return metaName;
  const emailPrefix = user?.email?.split('@')[0]?.trim();
  if (emailPrefix) return emailPrefix;
  return 'Athlete';
};

const buildSessionFromTemplate = (template) => ({
  id: makeId('session'),
  title: template?.title || 'Workout',
  startedAt: new Date().toISOString(),
  exercises: (template?.exercises || []).map((ex) => ({
    id: makeId('ex'),
    name: ex?.name || 'Exercise',
    muscle: ex?.muscle || 'Custom',
    sets: Array.from({ length: Math.max(1, Number(ex?.sets) || 3) }, () => ({
      id: makeId('set'),
      weight: String(Number(ex?.weight) || 0),
      reps: String(Math.max(1, Number(ex?.reps) || 10)),
      done: false,
    })),
  })),
});

export default function App() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState(null);
  const [activeTab, setActiveTab] = useState('Home');
  const [appState, setAppState] = useState(() => createEmptyState('Athlete'));
  const [activeWorkout, setActiveWorkout] = useState(null);
  const [syncStatus, setSyncStatus] = useState('synced'); // 'synced' | 'syncing' | 'offline'

  const activeUserIdRef = useRef(null);
  const appStateRef = useRef(appState);

  const user = session?.user || null;
  const userId = user?.id || null;

  const commitLocalState = useCallback((uid, updater) => {
    const prev = appStateRef.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    appStateRef.current = next;
    setAppState(next);
    if (uid) {
      saveLocalState(uid, next);
    }
    return next;
  }, []);

  const hydrateUser = useCallback(async (nextUser) => {
    if (!nextUser?.id) return;
    const uid = nextUser.id;
    const fallbackName = getFallbackName(nextUser);

    activeUserIdRef.current = uid;
    setSyncStatus('syncing');

    const [local, savedWorkout] = await Promise.all([
      loadLocalState(uid, fallbackName),
      loadActiveWorkout(uid),
    ]);

    if (activeUserIdRef.current !== uid) return;

    appStateRef.current = local;
    setAppState(local);
    setActiveWorkout(savedWorkout);

    const result = await syncFromCloud(uid, fallbackName, local);
    if (activeUserIdRef.current !== uid) return;

    if (result?.state) {
      appStateRef.current = result.state;
      setAppState(result.state);
    }
    setSyncStatus(result?.synced ? 'synced' : 'offline');
  }, []);

  const clearUserContext = useCallback(() => {
    activeUserIdRef.current = null;
    const empty = createEmptyState('Athlete');
    appStateRef.current = empty;
    setAppState(empty);
    setActiveWorkout(null);
    setActiveTab('Home');
    setSyncStatus('synced');
  }, []);

  // Bootstrap auth session & subscribe to auth state changes
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      if (!isSupabaseConfigured || !supabase) {
        if (mounted) setBooting(false);
        return;
      }

      try {
        const { data } = await supabase.auth.getSession();
        const initialSession = data?.session || null;
        if (!mounted) return;
        setSession(initialSession);
        if (initialSession?.user) {
          await hydrateUser(initialSession.user);
        }
      } catch {
        // Stay on auth screen if session fetch fails
      } finally {
        if (mounted) setBooting(false);
      }
    };

    init();

    if (!isSupabaseConfigured || !supabase) {
      return undefined;
    }

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!mounted) return;
        const nextUid = nextSession?.user?.id || null;
        setSession(nextSession || null);

        if (!nextUid) {
          clearUserContext();
        } else if (nextUid !== activeUserIdRef.current) {
          hydrateUser(nextSession.user);
        }
      }
    );

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, [hydrateUser, clearUserContext]);

  const handleAuthSuccess = useCallback(
    async (nextSession) => {
      setSession(nextSession || null);
      if (nextSession?.user && nextSession.user.id !== activeUserIdRef.current) {
        setActiveTab('Home');
        await hydrateUser(nextSession.user);
      }
    },
    [hydrateUser]
  );

  const handleRefresh = useCallback(async () => {
    if (!userId || !user) return { synced: false, error: 'Not signed in' };
    setSyncStatus('syncing');
    const result = await syncFromCloud(
      userId,
      getFallbackName(user),
      appStateRef.current
    );
    if (activeUserIdRef.current === userId) {
      if (result?.state) {
        appStateRef.current = result.state;
        setAppState(result.state);
      }
      setSyncStatus(result?.synced ? 'synced' : 'offline');
    }
    return result;
  }, [userId, user]);

  const handleUpdateActiveWorkout = useCallback(
    (nextSession) => {
      setActiveWorkout(nextSession || null);
      if (userId) {
        saveActiveWorkout(userId, nextSession || null);
      }
    },
    [userId]
  );

  const handleStartTemplate = useCallback(
    (template) => {
      const startNow = () => {
        const nextSession = buildSessionFromTemplate(template);
        handleUpdateActiveWorkout(nextSession);
        setActiveTab('Workout');
      };

      if (activeWorkout) {
        Alert.alert(
          'Replace active workout?',
          `You already have "${activeWorkout.title || 'Workout'}" in progress. Start "${template?.title || 'New Workout'}" instead?`,
          [
            { text: 'Keep Current', style: 'cancel' },
            { text: 'Start New', style: 'destructive', onPress: startNow },
          ]
        );
        return;
      }

      startNow();
    },
    [activeWorkout, handleUpdateActiveWorkout]
  );

  const handleFinishWorkout = useCallback(
    async (payload) => {
      if (!userId) return;
      setSyncStatus('syncing');
      const res = await addWorkoutLog(userId, payload);
      const savedWorkout = res?.workout;

      if (savedWorkout) {
        commitLocalState(userId, (prev) => ({
          ...prev,
          workouts: [savedWorkout, ...(prev.workouts || [])],
        }));
      }

      handleUpdateActiveWorkout(null);
      setSyncStatus(res?.synced ? 'synced' : 'offline');
      setActiveTab('Home');

      Alert.alert(
        'Workout Saved!',
        `${savedWorkout?.title || 'Workout'} logged — ${savedWorkout?.setsCompleted || 0} sets, ${savedWorkout?.volume || 0} kg volume, ~${savedWorkout?.calories || 0} kcal.`
      );
    },
    [userId, commitLocalState, handleUpdateActiveWorkout]
  );

  const handleDeleteWorkout = useCallback(
    async (workoutId) => {
      if (!userId || !workoutId) return;
      commitLocalState(userId, (prev) => ({
        ...prev,
        workouts: (prev.workouts || []).filter((w) => w.id !== workoutId),
      }));
      const res = await deleteWorkoutLog(userId, workoutId);
      setSyncStatus(res?.synced ? 'synced' : 'offline');
    },
    [userId, commitLocalState]
  );

  const handleAddWeight = useCallback(
    async (entryPayload) => {
      if (!userId) return;
      setSyncStatus('syncing');
      const res = await addWeightLog(userId, entryPayload);
      if (res?.entry) {
        commitLocalState(userId, (prev) => ({
          ...prev,
          weights: [res.entry, ...(prev.weights || [])],
        }));
      }
      setSyncStatus(res?.synced ? 'synced' : 'offline');
    },
    [userId, commitLocalState]
  );

  const handleDeleteWeight = useCallback(
    async (entryId) => {
      if (!userId || !entryId) return;
      commitLocalState(userId, (prev) => ({
        ...prev,
        weights: (prev.weights || []).filter((w) => w.id !== entryId),
      }));
      const res = await deleteWeightLog(userId, entryId);
      setSyncStatus(res?.synced ? 'synced' : 'offline');
    },
    [userId, commitLocalState]
  );

  const handleAddWater = useCallback(
    async (deltaMl) => {
      if (!userId) return;
      const dateKey = getTodayKey();
      let nextAmount = 0;

      commitLocalState(userId, (prev) => {
        const current = Number(prev.waterLogs?.[dateKey]) || 0;
        nextAmount = Math.max(0, current + Number(deltaMl || 0));
        return {
          ...prev,
          waterLogs: {
            ...(prev.waterLogs || {}),
            [dateKey]: nextAmount,
          },
        };
      });

      const res = await saveWaterLog(userId, dateKey, nextAmount);
      setSyncStatus(res?.synced ? 'synced' : 'offline');
    },
    [userId, commitLocalState]
  );

  const handleResetWater = useCallback(async () => {
    if (!userId) return;
    const dateKey = getTodayKey();
    commitLocalState(userId, (prev) => ({
      ...prev,
      waterLogs: {
        ...(prev.waterLogs || {}),
        [dateKey]: 0,
      },
    }));
    const res = await saveWaterLog(userId, dateKey, 0);
    setSyncStatus(res?.synced ? 'synced' : 'offline');
  }, [userId, commitLocalState]);

  const handleSaveProfile = useCallback(
    async (profileData) => {
      if (!userId) return { synced: false };
      setSyncStatus('syncing');
      commitLocalState(userId, (prev) => ({
        ...prev,
        profile: { ...prev.profile, ...profileData },
      }));

      const res = await saveProfile(userId, profileData);
      if (res?.profile) {
        commitLocalState(userId, (prev) => ({
          ...prev,
          profile: res.profile,
        }));
      }
      setSyncStatus(res?.synced ? 'synced' : 'offline');
      return res;
    },
    [userId, commitLocalState]
  );

  const handleSignOut = useCallback(async () => {
    try {
      if (supabase) {
        await supabase.auth.signOut();
      }
    } finally {
      setSession(null);
      clearUserContext();
    }
  }, [clearUserContext]);

  // Splash Loading State
  if (booting) {
    return (
      <View style={styles.splash}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
        <View style={styles.splashBadge}>
          <Ionicons name="flash" size={34} color={COLORS.textOnPrimary} />
        </View>
        <Text style={styles.splashTitle}>FitPulse</Text>
        <ActivityIndicator
          size="small"
          color={COLORS.primary}
          style={styles.splashLoader}
        />
      </View>
    );
  }

  // Unauthenticated Flow
  if (!user) {
    return (
      <View style={styles.authShell}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
        <AuthScreen onAuthSuccess={handleAuthSuccess} />
      </View>
    );
  }

  const todayKey = getTodayKey();
  const todayWater = Number(appState.waterLogs?.[todayKey]) || 0;

  return (
    <SafeAreaView style={styles.safeRoot}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      <View style={styles.screenArea}>
        {activeTab === 'Home' && (
          <HomeScreen
            profile={appState.profile}
            workouts={appState.workouts}
            weights={appState.weights}
            todayWater={todayWater}
            activeWorkout={activeWorkout}
            syncStatus={syncStatus}
            onAddWater={handleAddWater}
            onResetWater={handleResetWater}
            onStartTemplate={handleStartTemplate}
            onResumeWorkout={() => setActiveTab('Workout')}
            onNavigate={setActiveTab}
            onRefresh={handleRefresh}
          />
        )}

        {activeTab === 'Workout' && (
          <WorkoutScreen
            activeWorkout={activeWorkout}
            onChangeActiveWorkout={handleUpdateActiveWorkout}
            onStartTemplate={handleStartTemplate}
            onFinishWorkout={handleFinishWorkout}
          />
        )}

        {activeTab === 'Progress' && (
          <ProgressScreen
            profile={appState.profile}
            workouts={appState.workouts}
            weights={appState.weights}
            onAddWeight={handleAddWeight}
            onDeleteWeight={handleDeleteWeight}
            onDeleteWorkout={handleDeleteWorkout}
            onRefresh={handleRefresh}
          />
        )}

        {activeTab === 'Profile' && (
          <ProfileScreen
            user={user}
            profile={appState.profile}
            workouts={appState.workouts}
            weights={appState.weights}
            syncStatus={syncStatus}
            onSaveProfile={handleSaveProfile}
            onSyncNow={handleRefresh}
            onSignOut={handleSignOut}
          />
        )}
      </View>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const isFocused = activeTab === tab.key;
          const showLiveDot = tab.key === 'Workout' && !!activeWorkout;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.tabIconWrap,
                  isFocused && styles.tabIconWrapActive,
                ]}
              >
                <Ionicons
                  name={isFocused ? tab.iconActive : tab.icon}
                  size={21}
                  color={isFocused ? COLORS.primary : COLORS.textMuted}
                />
                {showLiveDot && <View style={styles.liveDot} />}
              </View>
              <Text
                style={[styles.tabLabel, isFocused && styles.tabLabelActive]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 0,
  },
  authShell: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  splash: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashBadge: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  splashTitle: {
    color: COLORS.text,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  splashLoader: {
    marginTop: 22,
  },
  screenArea: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 6 : 10,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconWrap: {
    position: 'relative',
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginBottom: 2,
  },
  tabIconWrapActive: {
    backgroundColor: COLORS.primarySoft,
  },
  liveDot: {
    position: 'absolute',
    top: 3,
    right: 11,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.cyan,
    borderWidth: 1,
    borderColor: COLORS.surface,
  },
  tabLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },
});