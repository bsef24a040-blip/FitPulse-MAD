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

const WEIGHT_HISTORY = [
  { id: '1', date: 'Dec 06, 2026', weight: '72.5 kg', change: '-0.4 kg' },
  { id: '2', date: 'Dec 02, 2026', weight: '72.9 kg', change: '-0.3 kg' },
  { id: '3', date: 'Nov 28, 2026', weight: '73.2 kg', change: '-0.5 kg' },
  { id: '4', date: 'Nov 24, 2026', weight: '73.7 kg', change: '-0.3 kg' },
  { id: '5', date: 'Nov 20, 2026', weight: '74.0 kg', change: 'Start' },
];

export default function ProgressScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.screenTitle}>Weight & Progress</Text>

        <View style={styles.inputCard}>
          <Text style={styles.cardTitle}>Log Today's Body Weight</Text>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.weightInput}
              placeholder="Enter weight (e.g. 72.5)"
              keyboardType="numeric"
            />
            <TouchableOpacity style={styles.saveBtn}>
              <Text style={styles.saveBtnText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.overviewBox}>
          <View>
            <Text style={styles.overviewLabel}>Total Change</Text>
            <Text style={styles.overviewValue}>-1.5 kg</Text>
          </View>
          <Ionicons name="trending-down" size={30} color="#16A34A" />
        </View>

        <Text style={styles.sectionTitle}>Recorded Weight History</Text>
        {WEIGHT_HISTORY.map((entry) => (
          <View key={entry.id} style={styles.historyCard}>
            <View>
              <Text style={styles.historyWeight}>{entry.weight}</Text>
              <Text style={styles.historyDate}>{entry.date}</Text>
            </View>
            <View style={styles.changeBadge}>
              <Text style={styles.changeText}>{entry.change}</Text>
            </View>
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
    marginBottom: 16,
  },
  inputCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center' },
  weightInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    marginRight: 10,
  },
  saveBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 10,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  overviewBox: {
    backgroundColor: '#DCFCE7',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  overviewLabel: { fontSize: 13, color: '#166534', fontWeight: '600' },
  overviewValue: { fontSize: 22, fontWeight: '700', color: '#14532D' },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  historyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 1,
  },
  historyWeight: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  historyDate: { fontSize: 13, color: '#64748B', marginTop: 2 },
  changeBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  changeText: { fontSize: 13, fontWeight: '700', color: '#16A34A' },
});