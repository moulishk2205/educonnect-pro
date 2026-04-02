import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, SafeAreaView,
  TouchableOpacity, FlatList, Alert, Switch, ActivityIndicator,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { apiClient } from '../../lib/api';
import { COLORS, FONTS, SPACING, RADIUS, SHADOW } from '../../constants/theme';
import { CheckCircle, XCircle, Clock, RefreshCw } from 'lucide-react-native';

type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE';

const STATUS_ICONS: Record<AttendanceStatus, { icon: React.ElementType; color: string }> = {
  PRESENT: { icon: CheckCircle, color: COLORS.secondary },
  ABSENT: { icon: XCircle, color: COLORS.danger },
  LATE: { icon: Clock, color: COLORS.warning },
  LEAVE: { icon: RefreshCw, color: '#8E44AD' },
};

interface Student {
  id: string;
  firstName: string;
  lastName: string;
  rollNo: string | null;
  admissionNo: string;
}

interface AttendanceRecord {
  studentId: string;
  status: AttendanceStatus;
  note?: string;
}

// School geo-fence (configurable — ideally from school server)
const SCHOOL_COORDS = { lat: 28.6139, lng: 77.2090 };
const MAX_RADIUS_METERS = 500;

function haversine(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function AttendanceMarkingScreen({ sectionId }: { sectionId: string }) {
  const qc = useQueryClient();
  const [records, setRecords] = useState<Record<string, AttendanceStatus>>({});
  const [markAllPresent, setMarkAllPresent] = useState(false);
  const today = new Date().toISOString().split('T')[0];

  const { data: students = [], isLoading } = useQuery<Student[]>({
    queryKey: ['students', sectionId],
    queryFn: () => apiClient.get(`/admin/students?sectionId=${sectionId}&limit=100`).then((r) => r.data.data),
    onSuccess: (data: Student[]) => {
      if (Object.keys(records).length === 0) {
        const initial: Record<string, AttendanceStatus> = {};
        data.forEach((s) => { initial[s.id] = 'PRESENT'; });
        setRecords(initial);
      }
    },
  } as any);

  const { mutate: submitAttendance, isLoading: submitting } = useMutation({
    mutationFn: async () => {
      // Geolocation check before submission
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        throw new Error('Location permission is required to mark attendance.');
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const dist = haversine(loc.coords.latitude, loc.coords.longitude, SCHOOL_COORDS.lat, SCHOOL_COORDS.lng);
      if (dist > MAX_RADIUS_METERS) {
        throw new Error(`You must be within ${MAX_RADIUS_METERS}m of school to mark attendance. Current distance: ${Math.round(dist)}m`);
      }

      const payload = Object.entries(records).map(([studentId, status]) => ({ studentId, status }));
      await apiClient.post('/academic/attendance', { sectionId, date: today, records: payload });
    },
    onSuccess: () => {
      Alert.alert('✅ Attendance Saved', 'Attendance has been marked successfully.');
      qc.invalidateQueries({ queryKey: ['attendance', sectionId] });
    },
    onError: (err: any) => {
      Alert.alert('❌ Error', err.message ?? 'Failed to save attendance.');
    },
  });

  const handleMarkAll = (present: boolean) => {
    setMarkAllPresent(present);
    const updated: Record<string, AttendanceStatus> = {};
    students.forEach((s) => { updated[s.id] = present ? 'PRESENT' : 'ABSENT'; });
    setRecords(updated);
  };

  const cycleStatus = (studentId: string) => {
    const cycle: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'LATE', 'LEAVE'];
    const current = records[studentId] ?? 'PRESENT';
    const next = cycle[(cycle.indexOf(current) + 1) % cycle.length];
    setRecords((r) => ({ ...r, [studentId]: next }));
  };

  const summary = {
    present: Object.values(records).filter((s) => s === 'PRESENT').length,
    absent: Object.values(records).filter((s) => s === 'ABSENT').length,
    late: Object.values(records).filter((s) => s === 'LATE').length,
    leave: Object.values(records).filter((s) => s === 'LEAVE').length,
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Mark Attendance</Text>
        <Text style={styles.subtitle}>{today}</Text>
      </View>

      {/* Summary */}
      <View style={styles.summaryRow}>
        {Object.entries(summary).map(([key, val]) => (
          <View key={key} style={styles.summaryItem}>
            <Text style={styles.summaryVal}>{val}</Text>
            <Text style={styles.summaryLabel}>{key.charAt(0).toUpperCase() + key.slice(1)}</Text>
          </View>
        ))}
      </View>

      {/* Mark all toggle */}
      <View style={styles.markAllRow}>
        <Text style={styles.markAllLabel}>Mark All Present</Text>
        <Switch value={markAllPresent} onValueChange={handleMarkAll} trackColor={{ true: COLORS.secondary }} />
      </View>

      {isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={COLORS.primary} />
      ) : (
        <FlatList
          data={students}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const status = records[item.id] ?? 'PRESENT';
            const Icon = STATUS_ICONS[status].icon;
            const color = STATUS_ICONS[status].color;
            return (
              <TouchableOpacity style={styles.studentRow} onPress={() => cycleStatus(item.id)} activeOpacity={0.7}>
                <View style={styles.rollBadge}>
                  <Text style={styles.rollText}>{item.rollNo ?? '—'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.studentName}>{item.firstName} {item.lastName}</Text>
                  <Text style={styles.admNo}>{item.admissionNo}</Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: color + '20' }]}>
                  <Icon size={14} color={color} />
                  <Text style={[styles.statusLabel, { color }]}>{status}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Submit */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.submitBtn} onPress={() => submitAttendance()} disabled={submitting} activeOpacity={0.8}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Submit Attendance ({students.length} students)</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { padding: SPACING.xl, paddingBottom: SPACING.lg, backgroundColor: COLORS.primary },
  title: { fontSize: FONTS.sizes.xxl, fontWeight: '700', color: '#fff' },
  subtitle: { fontSize: FONTS.sizes.sm, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  summaryRow: { flexDirection: 'row', backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  summaryItem: { flex: 1, alignItems: 'center', paddingVertical: SPACING.md },
  summaryVal: { fontSize: FONTS.sizes.xl, fontWeight: '700', color: COLORS.text.primary },
  summaryLabel: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary },
  markAllRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: SPACING.xl, paddingVertical: SPACING.md, backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  markAllLabel: { fontSize: FONTS.sizes.sm, fontWeight: '600', color: COLORS.text.primary },
  list: { paddingBottom: SPACING.xxl + 70 },
  studentRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.xl, paddingVertical: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border, gap: SPACING.md, backgroundColor: COLORS.card },
  rollBadge: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.primary + '18', justifyContent: 'center', alignItems: 'center' },
  rollText: { fontSize: FONTS.sizes.xs, fontWeight: '700', color: COLORS.primary },
  studentName: { fontSize: FONTS.sizes.sm, fontWeight: '600', color: COLORS.text.primary },
  admNo: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs, borderRadius: RADIUS.full },
  statusLabel: { fontSize: FONTS.sizes.xs, fontWeight: '700' },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: SPACING.xl, backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border },
  submitBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, padding: SPACING.lg, alignItems: 'center' },
  submitText: { color: '#fff', fontSize: FONTS.sizes.sm, fontWeight: '700' },
});
