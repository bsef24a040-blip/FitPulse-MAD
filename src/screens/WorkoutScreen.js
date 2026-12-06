import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

const CATEGORY_TABS = ['Chest', 'Back', 'Legs', 'Abs', 'Cardio'];

const STATIC_EXERCISES = [
  {
    id: '1',
    name: 'Flat Barbell Bench Press',
    target: 'Upper & Mid Chest',
    sets: [
      { setNo: 1, weight: '40', reps: '12', done: true },
      { setNo: 2, weight: '50', reps: '10', done: true },
      { setNo: 3, weight: '55', reps: '8', done: false },
    ],
  },
  {
    id: '2',
    name: 'Incline Dumbbell Press',
    target: 'Upper Chest',
    sets: [
      { setNo: 1, weight: '15', reps: '12', done: true },
      { setNo: 2, weight: '17.5', reps: '10', done: false },
      { setNo: 3, weight: '17.5', reps: '10', done: false },
    ],
  },
  {
    id: '3',
    name: 'Cable Chest Fly',
    target: 'Inner Chest',
    sets: [
      { setNo: 1, weight: '20', reps: '15', done: false },
      { setNo: 2, weight: '25', reps: '12', done: false },
    ],
  },
];

export default function WorkoutScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.screenTitle}>Workout Logger</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabRow}
        >
          {CATEGORY_TABS.map((tab, index) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tabChip, index === 0 && styles.activeTabChip]}
            >
              <Text style={[styles.tabText, index === 0 && styles.activeTabText]}>
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.timerCard}>
          <View style={styles.timerInfo}>
            <Ionicons name="timer-outline" size={26} color="#2563EB" />
            <View style={{ marginLeft: 10 }}>
              <Text style={styles.timerLabel}>Rest Timer</Text>
              <Text style={styles.timerValue}>01:30</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.timerBtn}>
            <Text style={styles.timerBtnText}>Start Rest</Text>
          </TouchableOpacity>
        </View>

        {STATIC_EXERCISES.map((exercise) => (
          <View key={exercise.id} style={styles.exerciseCard}>
            <Text style={styles.exerciseName}>{exercise.name}</Text>
            <Text style={styles.exerciseTarget}>{exercise.target}</Text>

            <View style={styles.tableHeader}>
              <Text style={[styles.colHeader, { flex: 0.7 }]}>SET</Text>
              <Text style={[styles.colHeader, { flex: 1.2 }]}>KG</Text>
              <Text style={[styles.colHeader, { flex: 1.2 }]}>REPS</Text>
              <Text style={[styles.colHeader, { flex: 0.7, textAlign: 'center' }]}>
                DONE
              </Text>
            </View>

            {exercise.sets.map((s) => (
              <View key={s.setNo} style={styles.setRow}>
                <Text style={[styles.setNumber, { flex: 0.7 }]}>{s.setNo}</Text>
                <TextInput
                  style={[styles.inputBox, { flex: 1.2 }]}
                  defaultValue={s.weight}
                  keyboardType="numeric"
                />
                <TextInput
                  style={[styles.inputBox, { flex: 1.2 }]}
                  defaultValue={s.reps}
                  keyboardType="numeric"
                />
                <View style={{ flex: 0.7, alignItems: 'center' }}>
                  <View style={[styles.checkbox, s.done && styles.checkboxDone]}>
                    {s.done && (
                      <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    )}
                  </View>
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6F9' },
  scrollContent: { padding: 20 },
  screenTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 14,
  },
  tabRow: { marginBottom: 16 },
  tabChip: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
  },
  activeTabChip: { backgroundColor: '#2563EB' },
  tabText: { color: '#334155', fontWeight: '600', fontSize: 14 },
  activeTabText: { color: '#FFFFFF' },
  timerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  timerInfo: { flexDirection: 'row', alignItems: 'center' },
  timerLabel: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  timerValue: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  timerBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  timerBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  exerciseCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
  },
  exerciseName: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  exerciseTarget: { fontSize: 13, color: '#64748B', marginBottom: 12 },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 6,
    marginBottom: 8,
  },
  colHeader: { fontSize: 11, fontWeight: '700', color: '#94A3B8' },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  setNumber: { fontSize: 15, fontWeight: '700', color: '#334155' },
  inputBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginRight: 8,
    textAlign: 'center',
    fontWeight: '600',
    color: '#0F172A',
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxDone: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
});