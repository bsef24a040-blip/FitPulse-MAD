import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, isSupabaseConfigured } from './supabase';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isUUID = (value) => typeof value === 'string' && UUID_REGEX.test(value);

const makeLocalId = (prefix) =>
  `local-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const stateKey = (userId) => `@fitpulse_state_${userId}`;
const activeWorkoutKey = (userId) => `@fitpulse_active_workout_${userId}`;

export const DEFAULT_PROFILE = {
  name: 'Athlete',
  goal: 'Build Muscle',
  targetWeight: 72,
  weeklyGoal: 4,
  heightCm: 175,
  waterGoalMl: 2500,
};

export const getTodayKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const createEmptyState = (defaultName = 'Athlete') => ({
  profile: { ...DEFAULT_PROFILE, name: defaultName || 'Athlete' },
  workouts: [],
  weights: [],
  waterLogs: {},
});

const mapProfileFromDb = (row, fallbackName = 'Athlete') => ({
  name: row?.name || fallbackName || DEFAULT_PROFILE.name,
  goal: row?.goal || DEFAULT_PROFILE.goal,
  targetWeight: Number(row?.target_weight) || DEFAULT_PROFILE.targetWeight,
  weeklyGoal: Number(row?.weekly_goal) || DEFAULT_PROFILE.weeklyGoal,
  heightCm: Number(row?.height_cm) || DEFAULT_PROFILE.heightCm,
  waterGoalMl: Number(row?.water_goal_ml) || DEFAULT_PROFILE.waterGoalMl,
});

const mapWorkoutFromDb = (row) => ({
  id: row.id,
  title: row.title || 'Workout',
  exercisesCount: Number(row.exercises_count) || 0,
  setsCompleted: Number(row.sets_completed) || 0,
  volume: Number(row.volume) || 0,
  calories: Number(row.calories) || 0,
  durationSec: Number(row.duration_sec) || 0,
  createdAt: row.created_at || new Date().toISOString(),
});

const mapWeightFromDb = (row) => ({
  id: row.id,
  weight: Number(row.weight) || 0,
  note: row.note || '',
  createdAt: row.created_at || new Date().toISOString(),
});

export const loadLocalState = async (userId, fallbackName = 'Athlete') => {
  if (!userId) return createEmptyState(fallbackName);
  try {
    const raw = await AsyncStorage.getItem(stateKey(userId));
    if (!raw) return createEmptyState(fallbackName);
    const parsed = JSON.parse(raw);
    return {
      profile: {
        ...DEFAULT_PROFILE,
        name: fallbackName || DEFAULT_PROFILE.name,
        ...(parsed?.profile || {}),
      },
      workouts: Array.isArray(parsed?.workouts) ? parsed.workouts : [],
      weights: Array.isArray(parsed?.weights) ? parsed.weights : [],
      waterLogs:
        parsed?.waterLogs && typeof parsed.waterLogs === 'object'
          ? parsed.waterLogs
          : {},
    };
  } catch {
    return createEmptyState(fallbackName);
  }
};

export const saveLocalState = async (userId, state) => {
  if (!userId || !state) return;
  try {
    await AsyncStorage.setItem(stateKey(userId), JSON.stringify(state));
  } catch {
    // Ignore local cache write errors
  }
};

export const loadActiveWorkout = async (userId) => {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(activeWorkoutKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const saveActiveWorkout = async (userId, session) => {
  if (!userId) return;
  try {
    if (!session) {
      await AsyncStorage.removeItem(activeWorkoutKey(userId));
    } else {
      await AsyncStorage.setItem(
        activeWorkoutKey(userId),
        JSON.stringify(session)
      );
    }
  } catch {
    // Ignore local active session write errors
  }
};

const pushPendingWorkouts = async (userId, localWorkouts = []) => {
  const stillPending = [];
  for (const item of localWorkouts) {
    if (isUUID(item.id)) continue;
    const { error } = await supabase.from('workouts').insert({
      user_id: userId,
      title: item.title || 'Workout',
      exercises_count: Number(item.exercisesCount) || 0,
      sets_completed: Number(item.setsCompleted) || 0,
      volume: Number(item.volume) || 0,
      calories: Number(item.calories) || 0,
      duration_sec: Number(item.durationSec) || 0,
      created_at: item.createdAt || new Date().toISOString(),
    });
    if (error) stillPending.push(item);
  }
  return stillPending;
};

const pushPendingWeights = async (userId, localWeights = []) => {
  const stillPending = [];
  for (const item of localWeights) {
    if (isUUID(item.id)) continue;
    const { error } = await supabase.from('weights').insert({
      user_id: userId,
      weight: Number(item.weight) || 0,
      note: item.note || '',
      created_at: item.createdAt || new Date().toISOString(),
    });
    if (error) stillPending.push(item);
  }
  return stillPending;
};

export const syncFromCloud = async (
  userId,
  fallbackName = 'Athlete',
  existingLocalState = null
) => {
  const localState =
    existingLocalState || (await loadLocalState(userId, fallbackName));

  if (!userId || !isSupabaseConfigured || !supabase) {
    return { state: localState, synced: false };
  }

  try {
    const pendingWorkouts = await pushPendingWorkouts(
      userId,
      localState.workouts
    );
    const pendingWeights = await pushPendingWeights(userId, localState.weights);

    const [profileRes, workoutsRes, weightsRes, waterRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase
        .from('workouts')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('weights')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('water_logs')
        .select('log_date, amount_ml')
        .eq('user_id', userId),
    ]);

    if (
      profileRes.error ||
      workoutsRes.error ||
      weightsRes.error ||
      waterRes.error
    ) {
      return {
        state: localState,
        synced: false,
        error:
          profileRes.error?.message ||
          workoutsRes.error?.message ||
          weightsRes.error?.message ||
          waterRes.error?.message,
      };
    }

    let profile;
    if (profileRes.data) {
      profile = mapProfileFromDb(profileRes.data, fallbackName);
    } else {
      profile = {
        ...DEFAULT_PROFILE,
        ...localState.profile,
        name: localState.profile?.name || fallbackName || DEFAULT_PROFILE.name,
      };
      await supabase.from('profiles').upsert({
        id: userId,
        name: profile.name,
        goal: profile.goal,
        target_weight: profile.targetWeight,
        weekly_goal: profile.weeklyGoal,
        height_cm: profile.heightCm,
        water_goal_ml: profile.waterGoalMl,
        updated_at: new Date().toISOString(),
      });
    }

    const cloudWorkouts = (workoutsRes.data || []).map(mapWorkoutFromDb);
    const cloudWeights = (weightsRes.data || []).map(mapWeightFromDb);

    const waterLogs = {};
    (waterRes.data || []).forEach((row) => {
      if (row.log_date) {
        waterLogs[row.log_date] = Number(row.amount_ml) || 0;
      }
    });

    const mergedState = {
      profile,
      workouts: [...pendingWorkouts, ...cloudWorkouts],
      weights: [...pendingWeights, ...cloudWeights],
      waterLogs,
    };

    await saveLocalState(userId, mergedState);
    return { state: mergedState, synced: true };
  } catch (err) {
    return { state: localState, synced: false, error: err?.message };
  }
};

export const saveProfile = async (userId, profile) => {
  const clean = {
    name: (profile?.name || '').trim() || DEFAULT_PROFILE.name,
    goal: profile?.goal || DEFAULT_PROFILE.goal,
    targetWeight: Number(profile?.targetWeight) || DEFAULT_PROFILE.targetWeight,
    weeklyGoal: Math.max(
      1,
      Math.min(7, Math.round(Number(profile?.weeklyGoal) || DEFAULT_PROFILE.weeklyGoal))
    ),
    heightCm: Number(profile?.heightCm) || DEFAULT_PROFILE.heightCm,
    waterGoalMl: Math.max(
      500,
      Math.round(Number(profile?.waterGoalMl) || DEFAULT_PROFILE.waterGoalMl)
    ),
  };

  if (!userId || !isSupabaseConfigured || !supabase) {
    return { profile: clean, synced: false };
  }

  try {
    const { error } = await supabase.from('profiles').upsert({
      id: userId,
      name: clean.name,
      goal: clean.goal,
      target_weight: clean.targetWeight,
      weekly_goal: clean.weeklyGoal,
      height_cm: clean.heightCm,
      water_goal_ml: clean.waterGoalMl,
      updated_at: new Date().toISOString(),
    });
    if (error) return { profile: clean, synced: false, error: error.message };
    return { profile: clean, synced: true };
  } catch (err) {
    return { profile: clean, synced: false, error: err?.message };
  }
};

export const addWorkoutLog = async (userId, workout) => {
  const payload = {
    title: workout?.title || 'Workout',
    exercisesCount: Number(workout?.exercisesCount) || 0,
    setsCompleted: Number(workout?.setsCompleted) || 0,
    volume: Number(workout?.volume) || 0,
    calories: Number(workout?.calories) || 0,
    durationSec: Number(workout?.durationSec) || 0,
    createdAt: workout?.createdAt || new Date().toISOString(),
  };

  const fallbackRecord = { id: makeLocalId('w'), ...payload };

  if (!userId || !isSupabaseConfigured || !supabase) {
    return { workout: fallbackRecord, synced: false };
  }

  try {
    const { data, error } = await supabase
      .from('workouts')
      .insert({
        user_id: userId,
        title: payload.title,
        exercises_count: payload.exercisesCount,
        sets_completed: payload.setsCompleted,
        volume: payload.volume,
        calories: payload.calories,
        duration_sec: payload.durationSec,
        created_at: payload.createdAt,
      })
      .select()
      .single();

    if (error || !data) {
      return { workout: fallbackRecord, synced: false, error: error?.message };
    }
    return { workout: mapWorkoutFromDb(data), synced: true };
  } catch (err) {
    return { workout: fallbackRecord, synced: false, error: err?.message };
  }
};

export const deleteWorkoutLog = async (userId, workoutId) => {
  if (!userId || !isUUID(workoutId) || !isSupabaseConfigured || !supabase) {
    return { synced: false };
  }
  try {
    const { error } = await supabase
      .from('workouts')
      .delete()
      .eq('id', workoutId)
      .eq('user_id', userId);
    return { synced: !error, error: error?.message };
  } catch (err) {
    return { synced: false, error: err?.message };
  }
};

export const addWeightLog = async (userId, entry) => {
  const payload = {
    weight: Number(entry?.weight) || 0,
    note: (entry?.note || '').trim(),
    createdAt: entry?.createdAt || new Date().toISOString(),
  };

  const fallbackRecord = { id: makeLocalId('wt'), ...payload };

  if (!userId || !isSupabaseConfigured || !supabase) {
    return { entry: fallbackRecord, synced: false };
  }

  try {
    const { data, error } = await supabase
      .from('weights')
      .insert({
        user_id: userId,
        weight: payload.weight,
        note: payload.note,
        created_at: payload.createdAt,
      })
      .select()
      .single();

    if (error || !data) {
      return { entry: fallbackRecord, synced: false, error: error?.message };
    }
    return { entry: mapWeightFromDb(data), synced: true };
  } catch (err) {
    return { entry: fallbackRecord, synced: false, error: err?.message };
  }
};

export const deleteWeightLog = async (userId, entryId) => {
  if (!userId || !isUUID(entryId) || !isSupabaseConfigured || !supabase) {
    return { synced: false };
  }
  try {
    const { error } = await supabase
      .from('weights')
      .delete()
      .eq('id', entryId)
      .eq('user_id', userId);
    return { synced: !error, error: error?.message };
  } catch (err) {
    return { synced: false, error: err?.message };
  }
};

export const saveWaterLog = async (userId, dateKey, amountMl) => {
  const safeAmount = Math.max(0, Math.round(Number(amountMl) || 0));
  if (!userId || !dateKey || !isSupabaseConfigured || !supabase) {
    return { amountMl: safeAmount, synced: false };
  }
  try {
    const { error } = await supabase.from('water_logs').upsert(
      {
        user_id: userId,
        log_date: dateKey,
        amount_ml: safeAmount,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,log_date' }
    );
    return { amountMl: safeAmount, synced: !error, error: error?.message };
  } catch (err) {
    return { amountMl: safeAmount, synced: false, error: err?.message };
  }
};