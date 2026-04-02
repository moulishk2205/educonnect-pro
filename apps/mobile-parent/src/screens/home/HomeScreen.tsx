import React from 'react';
import {
  View, Text, ScrollView, StyleSheet, SafeAreaView, TouchableOpacity,
  RefreshControl, Image,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useChildStore } from '../../stores/childStore';
import { academicApi } from '../../lib/api';
import { COLORS, FONTS, SPACING, RADIUS, SHADOW } from '../../constants/theme';
import { BookOpen, Bus, DollarSign, Megaphone, Calendar, ClipboardList, ChevronRight } from 'lucide-react-native';
import { formatDistanceToNow } from 'date-fns';

const WIDGETS = [
  { id: 'homework', label: 'Homework', icon: BookOpen, color: '#5E48E8', route: '/homework' },
  { id: 'attendance', label: 'Attendance', icon: ClipboardList, color: '#22B573', route: '/attendance' },
  { id: 'bus', label: 'Bus Tracking', icon: Bus, color: '#1F4E79', route: '/transport' },
  { id: 'fees', label: 'Fees', icon: DollarSign, color: '#E67E22', route: '/fees' },
  { id: 'announcements', label: 'Notices', icon: Megaphone, color: '#E74C3C', route: '/more/announcements' },
  { id: 'calendar', label: 'Calendar', icon: Calendar, color: '#8E44AD', route: '/more/calendar' },
];

export default function HomeScreen() {
  const router = useRouter();
  const { activeChild, children, setActiveChild } = useChildStore();

  const today = new Date();
  const month = today.getMonth() + 1;
  const year = today.getFullYear();

  const { data: attendanceData, isRefetching, refetch } = useQuery({
    queryKey: ['attendance-summary', activeChild?.id, month, year],
    queryFn: () =>
      activeChild
        ? academicApi.attendance(activeChild.id, { month, year }).then((r) => r.data.data)
        : Promise.resolve(null),
    enabled: !!activeChild,
  });

  const { data: homeworkData } = useQuery({
    queryKey: ['homework-list', activeChild?.sectionId],
    queryFn: () =>
      activeChild?.sectionId
        ? academicApi.homework(activeChild.sectionId).then((r) => r.data.data as any[])
        : Promise.resolve([]),
    enabled: !!activeChild?.sectionId,
  });

  const pendingHomework = (homeworkData ?? []).filter(
    (hw: any) => !hw.submissions?.length && new Date(hw.dueDate) >= today
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={COLORS.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Good {today.getHours() < 12 ? 'Morning' : today.getHours() < 17 ? 'Afternoon' : 'Evening'} 👋</Text>
            <Text style={styles.parentName}>Parent</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{activeChild?.firstName?.[0] ?? 'A'}</Text>
          </View>
        </View>

        {/* Multi-child switcher */}
        {children.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childPillRow}>
            {children.map((child) => (
              <TouchableOpacity
                key={child.id}
                style={[styles.childPill, activeChild?.id === child.id && styles.childPillActive]}
                onPress={() => setActiveChild(child.id)}
                activeOpacity={0.7}
              >
                <Text style={[styles.childPillText, activeChild?.id === child.id && styles.childPillTextActive]}>
                  {child.firstName}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Active child card */}
        {activeChild && (
          <View style={styles.childCard}>
            <View style={styles.childCardInitial}>
              <Text style={styles.childCardInitialText}>{activeChild.firstName[0]}{activeChild.lastName[0]}</Text>
            </View>
            <View style={styles.childCardInfo}>
              <Text style={styles.childCardName}>{activeChild.firstName} {activeChild.lastName}</Text>
              <Text style={styles.childCardSub}>Adm: {activeChild.admissionNo} {activeChild.class ? `• ${activeChild.class} ${activeChild.section}` : ''}</Text>
            </View>
            <View style={[styles.attBadge, { backgroundColor: attendanceData?.summary?.percentage >= 75 ? '#E8F8EE' : '#FFF3E0' }]}>
              <Text style={[styles.attBadgeText, { color: attendanceData?.summary?.percentage >= 75 ? COLORS.secondary : COLORS.accent }]}>
                {attendanceData?.summary?.percentage ?? '--'}% Att.
              </Text>
            </View>
          </View>
        )}

        {/* Quick Actions Grid */}
        <Text style={styles.sectionTitle}>Quick Access</Text>
        <View style={styles.widgetGrid}>
          {WIDGETS.map((w) => (
            <TouchableOpacity key={w.id} style={styles.widget} onPress={() => router.push(w.route as any)} activeOpacity={0.8}>
              <View style={[styles.widgetIcon, { backgroundColor: w.color + '18' }]}>
                <w.icon size={24} color={w.color} />
              </View>
              <Text style={styles.widgetLabel}>{w.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Pending Homework */}
        {pendingHomework.length > 0 && (
          <View>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Pending Homework</Text>
              <TouchableOpacity onPress={() => router.push('/homework')}>
                <Text style={styles.seeAll}>See All →</Text>
              </TouchableOpacity>
            </View>
            {pendingHomework.slice(0, 3).map((hw: any) => (
              <TouchableOpacity key={hw.id} style={styles.hwCard} onPress={() => router.push('/homework')} activeOpacity={0.7}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.hwTitle} numberOfLines={1}>{hw.title}</Text>
                  <Text style={styles.hwSub}>{hw.subject?.name} • Due {formatDistanceToNow(new Date(hw.dueDate), { addSuffix: true })}</Text>
                </View>
                <ChevronRight size={16} color={COLORS.text.muted} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={{ height: SPACING.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: SPACING.xl, paddingBottom: SPACING.lg, backgroundColor: COLORS.primary },
  greeting: { fontSize: FONTS.sizes.sm, color: 'rgba(255,255,255,0.7)' },
  parentName: { fontSize: FONTS.sizes.xl, fontWeight: '700', color: '#fff' },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.accent, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontSize: FONTS.sizes.lg, fontWeight: '700' },
  childPillRow: { paddingHorizontal: SPACING.xl, gap: SPACING.sm, paddingVertical: SPACING.md, backgroundColor: COLORS.primary },
  childPill: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, borderRadius: RADIUS.full, backgroundColor: 'rgba(255,255,255,0.15)' },
  childPillActive: { backgroundColor: '#fff' },
  childPillText: { color: 'rgba(255,255,255,0.85)', fontSize: FONTS.sizes.sm, fontWeight: '600' },
  childPillTextActive: { color: COLORS.primary },
  childCard: { flexDirection: 'row', alignItems: 'center', margin: SPACING.xl, marginBottom: SPACING.md, padding: SPACING.lg, backgroundColor: COLORS.card, borderRadius: RADIUS.lg, ...SHADOW.md, gap: SPACING.md },
  childCardInitial: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  childCardInitialText: { color: '#fff', fontWeight: '700', fontSize: FONTS.sizes.lg },
  childCardInfo: { flex: 1 },
  childCardName: { fontSize: FONTS.sizes.md, fontWeight: '700', color: COLORS.text.primary },
  childCardSub: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary, marginTop: 2 },
  attBadge: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs, borderRadius: RADIUS.full },
  attBadgeText: { fontSize: FONTS.sizes.sm, fontWeight: '700' },
  sectionTitle: { fontSize: FONTS.sizes.md, fontWeight: '700', color: COLORS.text.primary, paddingHorizontal: SPACING.xl, marginTop: SPACING.lg, marginBottom: SPACING.sm },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingRight: SPACING.xl },
  seeAll: { fontSize: FONTS.sizes.sm, color: COLORS.primary, fontWeight: '600', marginTop: SPACING.lg },
  widgetGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACING.xl, gap: SPACING.md },
  widget: { width: '30%', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg, ...SHADOW.sm },
  widgetIcon: { width: 48, height: 48, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center', marginBottom: SPACING.sm },
  widgetLabel: { fontSize: FONTS.sizes.xs, fontWeight: '600', color: COLORS.text.primary, textAlign: 'center' },
  hwCard: { flexDirection: 'row', alignItems: 'center', marginHorizontal: SPACING.xl, marginBottom: SPACING.sm, padding: SPACING.md, backgroundColor: COLORS.card, borderRadius: RADIUS.md, ...SHADOW.sm },
  hwTitle: { fontSize: FONTS.sizes.sm, fontWeight: '600', color: COLORS.text.primary },
  hwSub: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary, marginTop: 2 },
});
