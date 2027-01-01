import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme';
import {
  WORKOUT_TEMPLATES,
  EXERCISE_LIBRARY,
  MUSCLE_GROUPS,
} from '../data/presets';
import ProgressBar from '../components/ProgressBar';

const makeId = (prefix = 'id') =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const formatClock = (totalSec = 0) => {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
};

const createExerciseEntry = (templateEx) => {
  const setCount = Math.max(1, Number(templateEx?.sets) || 3);
  const defaultWeight = String(Number(templateEx?.weight) || 0);
  const defaultReps = String(Math.max(1, Number(templateEx?.reps) || 10));

  return {
    id: makeId('ex'),
    name: templateEx?.name || 'Exercise',
    muscle: templateEx?.muscle || 'Custom',
    sets: Array.from({ length: setCount }, () => ({
      id: makeId('set'),
      weight: defaultWeight,
      reps: defaultReps,
      done: false,
    })),
  };
};

const sanitizeDecimal = (text) => {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 2) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('')}`;
};

const sanitizeInteger = (text) => text.replace(/[^0-9]/g, '');

const buildSessionFromTemplate = (template) => ({
  id: makeId('session'),
  title: template.title,
  startedAt: new Date().toISOString(),
  exercises: (template.exercises || []).map(createExerciseEntry),
});

export default function WorkoutScreen({
  activeWorkout = null,
  onChangeActiveWorkout,
  onStartTemplate,
  onFinishWorkout,
}) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restSec, setRestSec] = useState(0);
  const [defaultRest, setDefaultRest] = useState(60);
  const [saving, setSaving] = useState(false);

  // Add Exercise modal state
  const [pickerVisible, setPickerVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState('All');
  const [customExName, setCustomExName] = useState('');

  // Keep live elapsed workout clock synced with startedAt
  useEffect(() => {
    if (!activeWorkout?.startedAt) {
      setElapsedSec(0);
      setRestSec(0);
      return undefined;
    }

    const startMs = new Date(activeWorkout.startedAt).getTime();
    const updateClock = () => {
      if (Number.isNaN(startMs)) {
        setElapsedSec(0);
        return;
      }
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };

    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, [activeWorkout?.startedAt]);

  // Countdown rest timer
  useEffect(() => {
    if (restSec <= 0) return undefined;
    const timeout = setTimeout(() => {
      setRestSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timeout);
  }, [restSec]);

  const exercises = Array.isArray(activeWorkout?.exercises)
    ? activeWorkout.exercises
    : [];

  const liveStats = useMemo(() => {
    let totalSets = 0;
    let completedSets = 0;
    let volume = 0;

    for (const ex of exercises) {
      const sets = Array.isArray(ex?.sets) ? ex.sets : [];
      totalSets += sets.length;
      for (const s of sets) {
        if (s.done) {
          completedSets += 1;
          const wt = Number(s.weight) || 0;
          const rp = Number(s.reps) || 0;
          volume += wt * rp;
        }
      }
    }

    const progress =
      totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;
    const estCalories = Math.max(
      completedSets > 0 ? 15 : 0,
      Math.round((elapsedSec / 60) * 6 + completedSets * 5)
    );

    return {
      totalSets,
      completedSets,
      volume: Math.round(volume),
      progress,
      estCalories,
    };
  }, [exercises, elapsedSec]);

  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EXERCISE_LIBRARY.filter((item) => {
      const matchMuscle =
        selectedMuscle === 'All' || item.muscle === selectedMuscle;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.muscle.toLowerCase().includes(q);
      return matchMuscle && matchQuery;
    });
  }, [searchQuery, selectedMuscle]);

  const updateSession = (updater) => {
    if (!activeWorkout || !onChangeActiveWorkout) return;
    const next = typeof updater === 'function' ? updater(activeWorkout) : updater;
    onChangeActiveWorkout(next);
  };

  const handleStartTemplate = (template) => {
    if (onStartTemplate) {
      onStartTemplate(template);
    } else if (onChangeActiveWorkout) {
      onChangeActiveWorkout(buildSessionFromTemplate(template));
    }
  };

  const handleStartEmpty = () => {
    if (!onChangeActiveWorkout) return;
    onChangeActiveWorkout({
      id: makeId('session'),
      title: 'Custom Workout',
      startedAt: new Date().toISOString(),
      exercises: [],
    });
  };

  const handleTitleChange = (title) => {
    updateSession((prev) => ({ ...prev, title }));
  };

  const handleAddExercise = (templateEx) => {
    const entry = createExerciseEntry(templateEx);
    updateSession((prev) => ({
      ...prev,
      exercises: [...(prev.exercises || []), entry],
    }));
    setPickerVisible(false);
    setSearchQuery('');
    setCustomExName('');
  };

  const handleAddCustomExercise = () => {
    const clean = customExName.trim();
    if (!clean) {
      Alert.alert('Missing name', 'Please enter an exercise name first.');
      return;
    }
    handleAddExercise({
      name: clean,
      muscle: selectedMuscle === 'All' ? 'Custom' : selectedMuscle,
      weight: 0,
      reps: 10,
      sets: 3,
    });
  };

  const handleRemoveExercise = (exId) => {
    updateSession((prev) => ({
      ...prev,
      exercises: (prev.exercises || []).filter((ex) => ex.id !== exId),
    }));
  };

  const handleAddSet = (exId) => {
    updateSession((prev) => ({
      ...prev,
      exercises: (prev.exercises || []).map((ex) => {
        if (ex.id !== exId) return ex;
        const prevSets = ex.sets || [];
        const last = prevSets[prevSets.length - 1];
        return {
          ...ex,
          sets: [
            ...prevSets,
            {
              id: makeId('set'),
              weight: last ? last.weight : '0',
              reps: last ? last.reps : '10',
              done: false,
            },
          ],
        };
      }),
    }));
  };

  const handleRemoveSet = (exId, setId) => {
    updateSession((prev) => ({
      ...prev,
      exercises: (prev.exercises || []).map((ex) => {
        if (ex.id !== exId) return ex;
        return {
          ...ex,
          sets: (ex.sets || []).filter((s) => s.id !== setId),
        };
      }),
    }));
  };

  const handleUpdateSetField = (exId, setId, field, value) => {
    const cleaned =
      field === 'weight' ? sanitizeDecimal(value) : sanitizeInteger(value);
    updateSession((prev) => ({
      ...prev,
      exercises: (prev.exercises || []).map((ex) => {
        if (ex.id !== exId) return ex;
        return {
          ...ex,
          sets: (ex.sets || []).map((s) =>
            s.id === setId ? { ...s, [field]: cleaned } : s
          ),
        };
      }),
    }));
  };

  const handleToggleSetDone = (exId, setId) => {
    let turnedDone = false;
    updateSession((prev) => ({
      ...prev,
      exercises: (prev.exercises || []).map((ex) => {
        if (ex.id !== exId) return ex;
        return {
          ...ex,
          sets: (ex.sets || []).map((s) => {
            if (s.id !== setId) return s;
            const nextDone = !s.done;
            if (nextDone) turnedDone = true;
            return { ...s, done: nextDone };
          }),
        };
      }),
    }));

    if (turnedDone) {
      setRestSec(defaultRest);
    }
  };

  const handleDiscard = () => {
    Alert.alert(
      'Discard workout?',
      'Your current session progress will be removed and not saved to history.',
      [
        { text: 'Keep Training', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            setRestSec(0);
            onChangeActiveWorkout?.(null);
          },
        },
      ]
    );
  };

  const submitFinishedWorkout = async () => {
    if (saving || !activeWorkout) return;
    setSaving(true);
    try {
      const payload = {
        title: (activeWorkout.title || '').trim() || 'Workout',
        exercisesCount: exercises.length,
        setsCompleted: liveStats.completedSets,
        volume: liveStats.volume,
        calories: Math.max(15, liveStats.estCalories),
        durationSec: Math.max(1, elapsedSec),
        createdAt: new Date().toISOString(),
      };
      await onFinishWorkout?.(payload);
      setRestSec(0);
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = () => {
    if (liveStats.completedSets === 0) {
      Alert.alert(
        'No completed sets',
        'Check off at least one set before saving, or discard this session.',
        [
          { text: 'Continue Workout', style: 'cancel' },
          {
            text: 'Save Anyway',
            onPress: submitFinishedWorkout,
          },
        ]
      );
      return;
    }

    Alert.alert(
      'Finish workout?',
      `Save "${(activeWorkout?.title || 'Workout').trim()}"?\n\n${liveStats.completedSets} sets • ${liveStats.volume} kg vol • ${formatClock(elapsedSec)}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save Workout', onPress: submitFinishedWorkout },
      ]
    );
  };

  // -------------------------
  // IDLE VIEW (Pick a Routine)
  // -------------------------
  if (!activeWorkout) {
    return (
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.screenTitle}>Workouts</Text>
        <Text style={styles.screenSub}>
          Choose a preset routine or start a blank custom session.
        </Text>

        {/* Start Empty Workout Card */}
        <TouchableOpacity
          style={styles.emptyStartCard}
          onPress={handleStartEmpty}
          activeOpacity={0.85}
        >
          <View style={styles.emptyStartIcon}>
            <Ionicons name="add" size={26} color={COLORS.textOnPrimary} />
          </View>
          <View style={styles.emptyStartBody}>
            <Text style={styles.emptyStartTitle}>Start Empty Workout</Text>
            <Text style={styles.emptyStartSub}>
              Build on the fly from 23+ exercises or add your own
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={COLORS.textOnPrimary}
          />
        </TouchableOpacity>

        {/* Templates List */}
        <Text style={styles.sectionHeading}>Preset Routines</Text>

        {WORKOUT_TEMPLATES.map((template) => (
          <View key={template.id} style={styles.routineCard}>
            <View style={styles.routineTop}>
              <View
                style={[
                  styles.routineIcon,
                  { backgroundColor: `${template.color}22` },
                ]}
              >
                <Ionicons
                  name={template.icon}
                  size={22}
                  color={template.color}
                />
              </View>
              <View style={styles.routineInfo}>
                <Text style={styles.routineTitle}>{template.title}</Text>
                <Text style={styles.routineSub}>{template.subtitle}</Text>
              </View>
              <View
                style={[
                  styles.diffPill,
                  { backgroundColor: `${template.color}1F` },
                ]}
              >
                <Text style={[styles.diffPillText, { color: template.color }]}>
                  {template.difficulty}
                </Text>
              </View>
            </View>

            <View style={styles.routinePreviewList}>
              {template.exercises.map((ex, idx) => (
                <Text
                  key={`${template.id}-${ex.name}`}
                  style={styles.routinePreviewItem}
                >
                  {idx + 1}. {ex.name}{' '}
                  <Text style={styles.routinePreviewMeta}>
                    ({ex.sets}×{ex.reps})
                  </Text>
                </Text>
              ))}
            </View>

            <View style={styles.routineFooter}>
              <View style={styles.routineMetaRow}>
                <Ionicons
                  name="time-outline"
                  size={14}
                  color={COLORS.textMuted}
                />
                <Text style={styles.routineMetaText}>{template.duration}</Text>
                <Text style={styles.metaDot}>•</Text>
                <Text style={styles.routineMetaText}>
                  {template.exercises.length} exercises
                </Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.startRoutineBtn,
                  { backgroundColor: template.color },
                ]}
                onPress={() => handleStartTemplate(template)}
                activeOpacity={0.85}
              >
                <Ionicons name="play" size={13} color={COLORS.textOnPrimary} />
                <Text style={styles.startRoutineBtnText}>Start</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>
    );
  }

  // -------------------------
  // ACTIVE WORKOUT LOGGER VIEW
  // -------------------------
  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Active Header */}
      <View style={styles.activeHeader}>
        <View style={styles.activeHeaderTop}>
          <TextInput
            style={styles.titleInput}
            value={activeWorkout.title || ''}
            onChangeText={handleTitleChange}
            placeholder="Workout title"
            placeholderTextColor={COLORS.textMuted}
          />
          <View style={styles.timerBadge}>
            <Ionicons name="time-outline" size={14} color={COLORS.primary} />
            <Text style={styles.timerBadgeText}>{formatClock(elapsedSec)}</Text>
          </View>
        </View>

        <View style={styles.liveMetricsRow}>
          <Text style={styles.liveMetricText}>
            <Text style={styles.liveMetricVal}>
              {liveStats.completedSets}/{liveStats.totalSets}
            </Text>{' '}
            sets
          </Text>
          <Text style={styles.metaDot}>•</Text>
          <Text style={styles.liveMetricText}>
            <Text style={styles.liveMetricVal}>{liveStats.volume} kg</Text> vol
          </Text>
          <Text style={styles.metaDot}>•</Text>
          <Text style={styles.liveMetricText}>
            <Text style={styles.liveMetricVal}>~{liveStats.estCalories}</Text>{' '}
            kcal
          </Text>
        </View>

        <ProgressBar
          progress={liveStats.progress}
          height={6}
          color={COLORS.primary}
          trackColor={COLORS.surfaceInput}
          style={styles.headerProgress}
        />

        {/* Rest Timer Strip */}
        <View style={styles.restRow}>
          {restSec > 0 ? (
            <View style={styles.restActiveBar}>
              <Ionicons name="hourglass-outline" size={15} color={COLORS.cyan} />
              <Text style={styles.restCountdown}>
                Rest {formatClock(restSec)}
              </Text>
              <View style={styles.restControls}>
                <TouchableOpacity
                  style={styles.restMiniBtn}
                  onPress={() => setRestSec((prev) => Math.max(0, prev - 15))}
                >
                  <Text style={styles.restMiniText}>-15s</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.restMiniBtn}
                  onPress={() => setRestSec((prev) => prev + 15)}
                >
                  <Text style={styles.restMiniText}>+15s</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.restMiniBtn, styles.restSkipBtn]}
                  onPress={() => setRestSec(0)}
                >
                  <Text style={styles.restSkipText}>Skip</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.restPresetsRow}>
              <Text style={styles.restPresetLabel}>Rest Timer:</Text>
              {[60, 90, 120].map((sec) => {
                const selected = defaultRest === sec;
                return (
                  <TouchableOpacity
                    key={sec}
                    style={[
                      styles.restPresetChip,
                      selected && styles.restPresetChipActive,
                    ]}
                    onPress={() => {
                      setDefaultRest(sec);
                      setRestSec(sec);
                    }}
                  >
                    <Text
                      style={[
                        styles.restPresetChipText,
                        selected && styles.restPresetChipTextActive,
                      ]}
                    >
                      {sec}s
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* Exercises List */}
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.activeScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {exercises.length === 0 ? (
          <View style={styles.noExerciseCard}>
            <Ionicons
              name="barbell-outline"
              size={30}
              color={COLORS.primary}
            />
            <Text style={styles.noExerciseTitle}>No exercises added yet</Text>
            <Text style={styles.noExerciseSub}>
              Tap "Add Exercise" below to pick from the library or add your own
              custom movement.
            </Text>
          </View>
        ) : (
          exercises.map((ex, exIdx) => (
            <View key={ex.id} style={styles.exerciseCard}>
              <View style={styles.exerciseHeader}>
                <View style={styles.exerciseHeaderLeft}>
                  <View style={styles.muscleBadge}>
                    <Text style={styles.muscleBadgeText}>
                      {ex.muscle || 'Exercise'}
                    </Text>
                  </View>
                  <Text style={styles.exerciseTitle}>
                    {exIdx + 1}. {ex.name}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.trashBtn}
                  onPress={() => handleRemoveExercise(ex.id)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={COLORS.danger}
                  />
                </TouchableOpacity>
              </View>

              {/* Set Table Header */}
              <View style={styles.setHeaderRow}>
                <Text style={[styles.setColHeader, styles.colSet]}>SET</Text>
                <Text style={[styles.setColHeader, styles.colInput]}>KG</Text>
                <Text style={[styles.setColHeader, styles.colInput]}>REPS</Text>
                <Text style={[styles.setColHeader, styles.colDone]}>DONE</Text>
                <View style={styles.colDel} />
              </View>

              {(ex.sets || []).map((s, setIdx) => (
                <View
                  key={s.id}
                  style={[styles.setRow, s.done && styles.setRowDone]}
                >
                  <Text
                    style={[
                      styles.setIndex,
                      styles.colSet,
                      s.done && styles.setIndexDone,
                    ]}
                  >
                    {setIdx + 1}
                  </Text>

                  <View style={[styles.colInput, styles.inputPadding]}>
                    <TextInput
                      style={[styles.setInput, s.done && styles.setInputDone]}
                      value={String(s.weight ?? '')}
                      onChangeText={(txt) =>
                        handleUpdateSetField(ex.id, s.id, 'weight', txt)
                      }
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      placeholder="0"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>

                  <View style={[styles.colInput, styles.inputPadding]}>
                    <TextInput
                      style={[styles.setInput, s.done && styles.setInputDone]}
                      value={String(s.reps ?? '')}
                      onChangeText={(txt) =>
                        handleUpdateSetField(ex.id, s.id, 'reps', txt)
                      }
                      keyboardType="number-pad"
                      selectTextOnFocus
                      placeholder="10"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>

                  <View style={styles.colDone}>
                    <TouchableOpacity
                      style={[
                        styles.checkBtn,
                        s.done && styles.checkBtnActive,
                      ]}
                      onPress={() => handleToggleSetDone(ex.id, s.id)}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name="checkmark"
                        size={16}
                        color={s.done ? COLORS.textOnPrimary : COLORS.textMuted}
                      />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.colDel}
                    onPress={() => handleRemoveSet(ex.id, s.id)}
                    disabled={(ex.sets || []).length <= 1}
                  >
                    <Ionicons
                      name="close"
                      size={16}
                      color={
                        (ex.sets || []).length > 1
                          ? COLORS.textMuted
                          : 'transparent'
                      }
                    />
                  </TouchableOpacity>
                </View>
              ))}

              <TouchableOpacity
                style={styles.addSetBtn}
                onPress={() => handleAddSet(ex.id)}
                activeOpacity={0.8}
              >
                <Ionicons name="add" size={16} color={COLORS.primary} />
                <Text style={styles.addSetText}>Add Set</Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        {/* Add Exercise Button */}
        <TouchableOpacity
          style={styles.addExerciseBtn}
          onPress={() => setPickerVisible(true)}
          activeOpacity={0.85}
        >
          <Ionicons name="add-circle-outline" size={20} color={COLORS.cyan} />
          <Text style={styles.addExerciseText}>Add Exercise</Text>
        </TouchableOpacity>

        {/* Bottom Actions */}
        <View style={styles.bottomActions}>
          <TouchableOpacity
            style={styles.discardBtn}
            onPress={handleDiscard}
            disabled={saving}
            activeOpacity={0.8}
          >
            <Text style={styles.discardText}>Discard</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.finishBtn, saving && styles.finishBtnDisabled]}
            onPress={handleFinish}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving ? (
              <ActivityIndicator size="small" color={COLORS.textOnPrimary} />
            ) : (
              <View style={styles.finishBtnInner}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={COLORS.textOnPrimary}
                />
                <Text style={styles.finishText}>Finish Workout</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Exercise Library Modal */}
      <Modal
        visible={pickerVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Exercise</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setPickerVisible(false)}
              >
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {/* Search Input */}
            <View style={styles.searchWrap}>
              <Ionicons
                name="search-outline"
                size={18}
                color={COLORS.textMuted}
                style={styles.searchIcon}
              />
              <TextInput
                style={styles.searchInput}
                placeholder="Search exercises..."
                placeholderTextColor={COLORS.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={COLORS.textMuted}
                  />
                </TouchableOpacity>
              )}
            </View>

            {/* Muscle Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipScroll}
              contentContainerStyle={styles.chipScrollContent}
            >
              {MUSCLE_GROUPS.map((group) => {
                const active = selectedMuscle === group;
                return (
                  <TouchableOpacity
                    key={group}
                    style={[
                      styles.filterChip,
                      active && styles.filterChipActive,
                    ]}
                    onPress={() => setSelectedMuscle(group)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {group}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Custom Exercise Quick Add */}
            <View style={styles.customRow}>
              <TextInput
                style={styles.customInput}
                placeholder="Or type custom exercise name"
                placeholderTextColor={COLORS.textMuted}
                value={customExName}
                onChangeText={setCustomExName}
              />
              <TouchableOpacity
                style={styles.customAddBtn}
                onPress={handleAddCustomExercise}
              >
                <Text style={styles.customAddBtnText}>Add</Text>
              </TouchableOpacity>
            </View>

            {/* Library List */}
            <ScrollView
              style={styles.libraryScroll}
              keyboardShouldPersistTaps="handled"
            >
              {filteredLibrary.length === 0 ? (
                <Text style={styles.noResultsText}>
                  No exercises matched. Use the custom box above to add it!
                </Text>
              ) : (
                filteredLibrary.map((item) => (
                  <TouchableOpacity
                    key={`${item.muscle}-${item.name}`}
                    style={styles.libraryRow}
                    onPress={() => handleAddExercise(item)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.libraryInfo}>
                      <Text style={styles.libraryName}>{item.name}</Text>
                      <Text style={styles.libraryMeta}>
                        {item.muscle} • {item.sets} sets × {item.reps} reps
                        {item.weight > 0 ? ` • ${item.weight} kg` : ''}
                      </Text>
                    </View>
                    <Ionicons
                      name="add-circle"
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.md,
    paddingTop: 14,
    paddingBottom: 32,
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
    marginBottom: SPACING.lg,
  },
  emptyStartCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  emptyStartIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(9, 13, 22, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  emptyStartBody: {
    flex: 1,
    paddingRight: 8,
  },
  emptyStartTitle: {
    color: COLORS.textOnPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  emptyStartSub: {
    color: COLORS.textOnPrimary,
    fontSize: 12,
    opacity: 0.78,
    marginTop: 2,
  },
  sectionHeading: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: SPACING.sm,
  },
  routineCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: 14,
  },
  routineTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  routineIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  routineInfo: {
    flex: 1,
    paddingRight: 8,
  },
  routineTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '800',
  },
  routineSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  diffPill: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  diffPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  routinePreviewList: {
    backgroundColor: COLORS.surfaceInput,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  routinePreviewItem: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 20,
  },
  routinePreviewMeta: {
    color: COLORS.textMuted,
  },
  routineFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  routineMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  routineMetaText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  metaDot: {
    color: COLORS.textMuted,
    marginHorizontal: 6,
    fontSize: 12,
  },
  startRoutineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  startRoutineBtnText: {
    color: COLORS.textOnPrimary,
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 5,
  },

  // Active header
  activeHeader: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingTop: 12,
    paddingBottom: 12,
  },
  activeHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    paddingVertical: 0,
    marginRight: 10,
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.full,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  timerBadgeText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 4,
  },
  liveMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  liveMetricText: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  liveMetricVal: {
    color: COLORS.text,
    fontWeight: '700',
  },
  headerProgress: {
    marginTop: 10,
  },
  restRow: {
    marginTop: 10,
  },
  restActiveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cyanSoft,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  restCountdown: {
    color: COLORS.cyan,
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 6,
    flex: 1,
  },
  restControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  restMiniBtn: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 6,
  },
  restMiniText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  restSkipBtn: {
    backgroundColor: COLORS.cyan,
  },
  restSkipText: {
    color: COLORS.textOnPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  restPresetsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  restPresetLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginRight: 8,
  },
  restPresetChip: {
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginRight: 6,
  },
  restPresetChipActive: {
    borderColor: COLORS.cyan,
    backgroundColor: COLORS.cyanSoft,
  },
  restPresetChipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  restPresetChipTextActive: {
    color: COLORS.cyan,
  },

  // Active body
  activeScroll: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: 36,
  },
  noExerciseCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  noExerciseTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 10,
  },
  noExerciseSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  exerciseCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: 14,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  exerciseHeaderLeft: {
    flex: 1,
    paddingRight: 8,
  },
  muscleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 5,
  },
  muscleBadgeText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  exerciseTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  trashBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginBottom: 6,
  },
  setColHeader: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  colSet: {
    width: 36,
    textAlign: 'center',
  },
  colInput: {
    flex: 1,
  },
  inputPadding: {
    paddingHorizontal: 5,
  },
  colDone: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colDel: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.sm,
    paddingVertical: 5,
    paddingHorizontal: 4,
    marginBottom: 6,
  },
  setRowDone: {
    backgroundColor: 'rgba(200, 245, 60, 0.08)',
  },
  setIndex: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  setIndexDone: {
    color: COLORS.primary,
  },
  setInput: {
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    height: 38,
    paddingVertical: 0,
  },
  setInputDone: {
    borderColor: 'rgba(200, 245, 60, 0.45)',
    color: COLORS.primary,
  },
  checkBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  addSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 9,
    marginTop: 4,
  },
  addSetText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 4,
  },
  addExerciseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.cyanSoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    marginBottom: SPACING.md,
  },
  addExerciseText: {
    color: COLORS.cyan,
    fontSize: 14,
    fontWeight: '800',
    marginLeft: 6,
  },
  bottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  discardBtn: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: RADIUS.md,
    paddingHorizontal: 18,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  discardText: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: '700',
  },
  finishBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishBtnDisabled: {
    opacity: 0.7,
  },
  finishBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  finishText: {
    color: COLORS.textOnPrimary,
    fontSize: 15,
    fontWeight: '800',
    marginLeft: 6,
  },

  // Modal styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    borderColor: COLORS.borderLight,
    maxHeight: '86%',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: Platform.OS === 'ios' ? 30 : 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 44,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    paddingVertical: 0,
  },
  chipScroll: {
    marginTop: 10,
    marginBottom: 10,
    maxHeight: 36,
  },
  chipScrollContent: {
    alignItems: 'center',
  },
  filterChip: {
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 7,
  },
  filterChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  customInput: {
    flex: 1,
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    color: COLORS.text,
    fontSize: 13,
    paddingHorizontal: 12,
    height: 42,
    marginRight: 8,
  },
  customAddBtn: {
    backgroundColor: COLORS.cyan,
    borderRadius: RADIUS.md,
    paddingHorizontal: 16,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customAddBtnText: {
    color: COLORS.textOnPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  libraryScroll: {
    maxHeight: 360,
  },
  noResultsText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
  },
  libraryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  libraryInfo: {
    flex: 1,
    paddingRight: 10,
  },
  libraryName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  libraryMeta: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
});