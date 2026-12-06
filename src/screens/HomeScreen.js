import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

const CATEGORIES = [
  { id: '1', name: 'Chest', exercises: '6 Exercises', icon: 'barbell-outline' },
  { id: '2', name: 'Back', exercises: '5 Exercises', icon: 'body-outline' },
  { id: '3', name: 'Legs', exercises: '6 Exercises', icon: 'walk-outline' },
  { id: '4', name: 'Abs', exercises: '4 Exercises', icon: 'flame-outline' },
  { id: '5', name: 'Cardio', exercises: '3 Exercises', icon: 'heart-outline' },
];

export default function HomeScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Welcome back,</Text>
            <Text style={styles.userName}>Sudais Butt</Text>
          </View>
          <View style={styles.badge}>
            <Ionicons name="flame" size={18} color="#FF6B35" />
            <Text style={styles.badgeText}>4 Day Streak</Text>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.cardLabel}>WEEKLY ACTIVITY</Text>
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>4 / 5</Text>
              <Text style={styles.statSub}>Workouts Done</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>80%</Text>
              <Text style={styles.statSub}>Consistency</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>72.5 kg</Text>
              <Text style={styles.statSub}>Current Weight</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={styles.startButton}
          onPress={() => navigation.navigate('Workout')}
        >
          <Ionicons name="play-circle" size={24} color="#FFFFFF" />
          <Text style={styles.startButtonText}>Start Today's Workout</Text>
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>Workout Categories</Text>
        <View style={styles.grid}>
          {CATEGORIES.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.categoryCard}
              onPress={() => navigation.navigate('Workout')}
            >
              <View style={styles.iconCircle}>
                <Ionicons name={item.icon} size={24} color="#2563EB" />
              </View>
              <Text style={styles.categoryName}>{item.name}</Text>
              <Text style={styles.categoryCount}>{item.exercises}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6F9' },
  scrollContent: { padding: 20 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  greeting: { fontSize: 14, color: '#64748B' },
  userName: { fontSize: 24, fontWeight: '700', color: '#0F172A' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0EA',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  badgeText: { marginLeft: 5, fontWeight: '600', color: '#FF6B35', fontSize: 13 },
  summaryCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  cardLabel: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 14,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statBox: { alignItems: 'center', flex: 1 },
  statNumber: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  statSub: { color: '#CBD5E1', fontSize: 12, marginTop: 4 },
  divider: { width: 1, height: 32, backgroundColor: '#334155' },
  startButton: {
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 12,
    marginBottom: 24,
  },
  startButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  categoryCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  categoryName: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  categoryCount: { fontSize: 13, color: '#64748B', marginTop: 2 },
});