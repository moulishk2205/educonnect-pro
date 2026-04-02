import React, { useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, SafeAreaView,
  TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useChildStore } from '../../stores/childStore';
import { academicApi } from '../../lib/api';
import { COLORS, FONTS, SPACING, RADIUS, SHADOW } from '../../constants/theme';
import { format, isPast } from 'date-fns';
import { CheckCircle, Clock, AlertCircle, ChevronRight } from 'lucide-react-native';

type Tab = 'pending' | 'submitted' | 'graded';

const TAB_LABELS: Record<Tab, string> = { pending: 'Pending', submitted: 'Submitted', graded: 'Graded' };

function StatusBadge({ status }: { status: string }) {
  const configs: Record<string, { color: string; bg: string; icon: React.ElementType }> = {
    PENDING: { color: COLORS.accent, bg: '#FDF3E4', icon: Clock },
    SUBMITTED: { color: COLORS.secondary, bg: '#E8F8EE', icon: CheckCircle },
    LATE_SUBMITTED: { color: COLORS.warning, bg: '#FFF8E3', icon: AlertCircle },
    GRADED: { color: COLORS.primary, bg: '#E8EEF7', icon: CheckCircle },
  };
  const config = configs[status] ?? configs.PENDING;
  const Icon = config.icon;
  return (
    <View style={[styles.badge, { backgroundColor: config.bg }]}>
      <Icon size={12} color={config.color} />
      <Text style={[styles.badgeText, { color: config.color }]}>{status.replace('_', ' ')}</Text>
    </View>
  );
}

export default function HomeworkScreen() {
  const { activeChild } = useChildStore();
  const [activeTab, setActiveTab] = useState<Tab>('pending');

  const { data: homeworkList = [], isLoading, refetch, isRefetching } = useQuery<any[]>({
    queryKey: ['student-homework', activeChild?.id],
    queryFn: () => activeChild
      ? academicApi.studentHomework(activeChild.id).then((r) => r.data.data)
      : Promise.resolve([]),
    enabled: !!activeChild,
  });

  const filtered = homeworkList.filter((hw) => {
    const sub = hw.submissions?.[0];
    if (activeTab === 'pending') return !sub && !isPast(new Date(hw.dueDate));
    if (activeTab === 'submitted') return sub && !sub.grade;
    if (activeTab === 'graded') return sub?.grade;
    return true;
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Homework</Text>
        {activeChild && <Text style={styles.subtitle}>{activeChild.firstName}'s homework</Text>}
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        {(Object.keys(TAB_LABELS) as Tab[]).map((tab) => (
          <TouchableOpacity key={tab} style={[styles.tab, activeTab === tab && styles.tabActive]} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{TAB_LABELS[tab]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={COLORS.primary} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshing={isRefetching}
          onRefresh={refetch}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>📚</Text>
              <Text style={styles.emptyText}>No {TAB_LABELS[activeTab].toLowerCase()} homework</Text>
            </View>
          }
          renderItem={({ item }) => {
            const sub = item.submissions?.[0];
            const isOverdue = isPast(new Date(item.dueDate)) && !sub;
            return (
              <TouchableOpacity style={styles.card} activeOpacity={0.8}>
                <View style={[styles.subjectBar, { backgroundColor: COLORS.primary }]} />
                <View style={styles.cardContent}>
                  <View style={styles.cardTop}>
                    <Text style={styles.subjectName}>{item.subject?.name}</Text>
                    <StatusBadge status={sub?.status ?? 'PENDING'} />
                  </View>
                  <Text style={styles.hwTitle} numberOfLines={2}>{item.title}</Text>
                  {item.description && <Text style={styles.hwDesc} numberOfLines={2}>{item.description}</Text>}
                  <View style={styles.cardBottom}>
                    <Text style={[styles.dueDate, isOverdue && styles.overdue]}>
                      {isOverdue ? '⚠ Overdue: ' : 'Due: '}{format(new Date(item.dueDate), 'dd MMM yyyy')}
                    </Text>
                    {sub?.grade && <Text style={styles.grade}>Grade: {sub.grade}</Text>}
                  </View>
                </View>
                {!sub && <ChevronRight size={16} color={COLORS.text.muted} style={{ marginRight: SPACING.sm }} />}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { padding: SPACING.xl, paddingBottom: SPACING.lg, backgroundColor: COLORS.primary },
  title: { fontSize: FONTS.sizes.xxl, fontWeight: '700', color: '#fff' },
  subtitle: { fontSize: FONTS.sizes.sm, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  tabRow: { flexDirection: 'row', backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  tab: { flex: 1, paddingVertical: SPACING.md, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: COLORS.primary },
  tabText: { fontSize: FONTS.sizes.sm, color: COLORS.text.secondary, fontWeight: '500' },
  tabTextActive: { color: COLORS.primary, fontWeight: '700' },
  list: { padding: SPACING.xl, gap: SPACING.md },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 44, marginBottom: SPACING.md },
  emptyText: { fontSize: FONTS.sizes.md, color: COLORS.text.secondary },
  card: { flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: RADIUS.lg, overflow: 'hidden', alignItems: 'center', ...SHADOW.sm },
  subjectBar: { width: 4, alignSelf: 'stretch' },
  cardContent: { flex: 1, padding: SPACING.lg },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.xs },
  subjectName: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary, fontWeight: '500' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: SPACING.sm, paddingVertical: 2, borderRadius: RADIUS.full },
  badgeText: { fontSize: 10, fontWeight: '600' },
  hwTitle: { fontSize: FONTS.sizes.md, fontWeight: '700', color: COLORS.text.primary, marginBottom: SPACING.xs },
  hwDesc: { fontSize: FONTS.sizes.sm, color: COLORS.text.secondary, marginBottom: SPACING.sm },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dueDate: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary },
  overdue: { color: COLORS.danger },
  grade: { fontSize: FONTS.sizes.xs, fontWeight: '700', color: COLORS.secondary },
});
