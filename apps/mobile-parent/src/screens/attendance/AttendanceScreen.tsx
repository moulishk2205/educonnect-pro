import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, SafeAreaView,
  TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useChildStore } from '../../stores/childStore';
import { academicApi } from '../../lib/api';
import { COLORS, FONTS, SPACING, RADIUS, SHADOW } from '../../constants/theme';
import { format, startOfMonth, getDaysInMonth, getDay } from 'date-fns';

const STATUS_COLORS: Record<string, string> = {
  PRESENT: '#22B573',
  ABSENT: '#E74C3C',
  LATE: '#F39C12',
  LEAVE: '#8E44AD',
  HOLIDAY: '#BDC3C7',
};

export default function AttendanceScreen() {
  const { activeChild } = useChildStore();
  const today = new Date();
  const [displayDate, setDisplayDate] = useState(today);
  const month = displayDate.getMonth() + 1;
  const year = displayDate.getFullYear();

  const { data, isLoading } = useQuery({
    queryKey: ['attendance', activeChild?.id, month, year],
    queryFn: () => activeChild
      ? academicApi.attendance(activeChild.id, { month, year }).then((r) => r.data.data)
      : null,
    enabled: !!activeChild,
  });

  const records: any[] = data?.records ?? [];
  const summary = data?.summary;

  // Build a map of date → status
  const statusMap: Record<string, string> = {};
  records.forEach((r: any) => { statusMap[r.date.split('T')[0]] = r.status; });

  // Calendar grid
  const firstDay = startOfMonth(displayDate);
  const totalDays = getDaysInMonth(displayDate);
  const startOffset = getDay(firstDay); // 0=Sun
  const cells: (string | null)[] = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => format(new Date(year, month - 1, i + 1), 'yyyy-MM-dd')),
  ];

  const goMonth = (dir: -1 | 1) => {
    setDisplayDate((d) => new Date(d.getFullYear(), d.getMonth() + dir, 1));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Attendance</Text>
          {activeChild && <Text style={styles.headerSub}>{activeChild.firstName} {activeChild.lastName}</Text>}
        </View>

        {/* Summary Pills */}
        {summary && (
          <View style={styles.summaryRow}>
            {[
              { label: 'Present', val: summary.present, color: STATUS_COLORS.PRESENT },
              { label: 'Absent', val: summary.absent, color: STATUS_COLORS.ABSENT },
              { label: 'Late', val: summary.late, color: STATUS_COLORS.LATE },
              { label: 'Att %', val: `${summary.percentage}%`, color: COLORS.primary },
            ].map((s) => (
              <View key={s.label} style={[styles.summaryPill, { borderColor: s.color + '44' }]}>
                <Text style={[styles.summaryVal, { color: s.color }]}>{s.val}</Text>
                <Text style={styles.summaryLabel}>{s.label}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Month Navigator */}
        <View style={styles.monthNav}>
          <TouchableOpacity onPress={() => goMonth(-1)} style={styles.monthBtn}>
            <Text style={styles.monthBtnText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.monthTitle}>{format(displayDate, 'MMMM yyyy')}</Text>
          <TouchableOpacity onPress={() => goMonth(1)} style={styles.monthBtn} disabled={month === today.getMonth() + 1 && year === today.getFullYear()}>
            <Text style={styles.monthBtnText}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Calendar Heatmap */}
        {isLoading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={COLORS.primary} />
        ) : (
          <View style={styles.calendarCard}>
            {/* Day headers */}
            <View style={styles.dayHeaders}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <Text key={d} style={styles.dayHeader}>{d}</Text>
              ))}
            </View>
            {/* Cells */}
            <View style={styles.calGrid}>
              {cells.map((dateStr, i) => {
                const status = dateStr ? statusMap[dateStr] : null;
                const dayNum = dateStr ? parseInt(dateStr.split('-')[2]) : null;
                const isToday = dateStr === format(today, 'yyyy-MM-dd');
                return (
                  <View
                    key={i}
                    style={[
                      styles.calCell,
                      status ? { backgroundColor: STATUS_COLORS[status] } : {},
                      isToday && styles.todayCell,
                    ]}
                  >
                    <Text style={[styles.calCellText, status ? { color: '#fff' } : {}, isToday && !status && styles.todayCellText]}>
                      {dayNum ?? ''}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Legend */}
        <View style={styles.legend}>
          {Object.entries(STATUS_COLORS).map(([status, color]) => (
            <View key={status} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: color }]} />
              <Text style={styles.legendText}>{status.charAt(0) + status.slice(1).toLowerCase()}</Text>
            </View>
          ))}
        </View>

        <View style={{ height: SPACING.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { padding: SPACING.xl, paddingBottom: SPACING.lg, backgroundColor: COLORS.primary },
  headerTitle: { fontSize: FONTS.sizes.xxl, fontWeight: '700', color: '#fff' },
  headerSub: { fontSize: FONTS.sizes.sm, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  summaryRow: { flexDirection: 'row', gap: SPACING.sm, paddingHorizontal: SPACING.xl, marginTop: SPACING.lg },
  summaryPill: { flex: 1, alignItems: 'center', borderWidth: 1.5, borderRadius: RADIUS.md, paddingVertical: SPACING.sm, backgroundColor: COLORS.card },
  summaryVal: { fontSize: FONTS.sizes.lg, fontWeight: '700' },
  summaryLabel: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary, marginTop: 2 },
  monthNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: SPACING.xl, marginTop: SPACING.lg },
  monthBtn: { padding: SPACING.sm },
  monthBtnText: { fontSize: 28, color: COLORS.primary, fontWeight: '300' },
  monthTitle: { fontSize: FONTS.sizes.md, fontWeight: '700', color: COLORS.text.primary },
  calendarCard: { margin: SPACING.xl, marginTop: SPACING.md, backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg, ...SHADOW.sm },
  dayHeaders: { flexDirection: 'row' },
  dayHeader: { flex: 1, textAlign: 'center', fontSize: FONTS.sizes.xs, fontWeight: '600', color: COLORS.text.secondary, paddingBottom: SPACING.sm },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: `${100 / 7}%`, aspectRatio: 1, justifyContent: 'center', alignItems: 'center', borderRadius: RADIUS.sm },
  calCellText: { fontSize: FONTS.sizes.xs, color: COLORS.text.primary },
  todayCell: { borderWidth: 2, borderColor: COLORS.primary },
  todayCellText: { color: COLORS.primary, fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md, paddingHorizontal: SPACING.xl },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary },
});
