import React from 'react';
import {
  View, Text, FlatList, StyleSheet, SafeAreaView,
  TouchableOpacity, Alert, ActivityIndicator,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import RazorpayCheckout from 'react-native-razorpay';
import { useChildStore } from '../../stores/childStore';
import { useAuthStore } from '../../stores/authStore';
import { financeApi } from '../../lib/api';
import { COLORS, FONTS, SPACING, RADIUS, SHADOW } from '../../constants/theme';
import { DollarSign, AlertCircle, CheckCircle, Clock } from 'lucide-react-native';
import { format } from 'date-fns';

const STATUS_CONFIG: Record<string, { icon: React.ElementType; color: string; bg: string }> = {
  PAID: { icon: CheckCircle, color: COLORS.secondary, bg: '#E8F8EE' },
  PENDING: { icon: Clock, color: COLORS.accent, bg: '#FDF3E4' },
  OVERDUE: { icon: AlertCircle, color: COLORS.danger, bg: '#FEE8E8' },
};

interface Fee {
  id: string;
  title: string;
  amount: number;
  paidAmount: number;
  waivedAmount: number;
  status: string;
  dueDate: string;
  month?: number;
  year?: number;
}

export default function FeeScreen() {
  const { activeChild } = useChildStore();
  const { user } = useAuthStore();

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['fees', activeChild?.id],
    queryFn: () => activeChild
      ? financeApi.studentFees(activeChild.id).then((r) => r.data.data)
      : null,
    enabled: !!activeChild,
  });

  const fees: Fee[] = data?.fees ?? [];
  const totalDue: number = data?.totalDue ?? 0;

  const handlePay = async (fee: Fee) => {
    if (fee.status === 'PAID') return;
    const outstanding = fee.amount - fee.paidAmount - fee.waivedAmount;

    try {
      // Create Razorpay order via backend
      const res = await financeApi.initiatePayment(fee.id);
      const { orderId, keyId } = res.data.data;

      const options = {
        description: fee.title,
        image: 'https://your-school.edu.in/logo.png',
        currency: 'INR',
        key: keyId,
        amount: String(outstanding * 100),
        name: 'EduConnect Pro',
        order_id: orderId,
        prefill: {
          contact: user?.phone ?? '',
          email: user?.email ?? '',
        },
        theme: { color: COLORS.primary },
      };

      const paymentData = await RazorpayCheckout.open(options);
      Alert.alert('✅ Payment Successful', `Transaction ID: ${paymentData.razorpay_payment_id}`, [
        { text: 'OK', onPress: () => refetch() },
      ]);
    } catch (err: any) {
      if (err?.code === 2) {
        // User cancelled
        Alert.alert('Payment Cancelled', 'Your payment was not completed.');
      } else {
        Alert.alert('Payment Failed', err?.description ?? 'Something went wrong. Please try again.');
      }
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Fees</Text>
        {activeChild && <Text style={styles.subtitle}>{activeChild.firstName}'s fee ledger</Text>}
      </View>

      {/* Total due banner */}
      {totalDue > 0 && (
        <View style={styles.dueBanner}>
          <AlertCircle size={16} color={COLORS.danger} />
          <Text style={styles.dueBannerText}>Total Outstanding: ₹{totalDue.toLocaleString('en-IN')}</Text>
        </View>
      )}

      {isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={COLORS.primary} />
      ) : (
        <FlatList
          data={fees}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshing={isRefetching}
          onRefresh={refetch}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>💰</Text>
              <Text style={styles.emptyText}>No fee records found</Text>
            </View>
          }
          renderItem={({ item }) => {
            const cfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.PENDING;
            const Icon = cfg.icon;
            const outstanding = item.amount - item.paidAmount - item.waivedAmount;
            const canPay = item.status !== 'PAID' && outstanding > 0;

            return (
              <View style={styles.feeCard}>
                <View style={styles.feeTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.feeName}>{item.title}</Text>
                    <Text style={styles.feeDue}>Due: {format(new Date(item.dueDate), 'dd MMMM yyyy')}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
                    <Icon size={12} color={cfg.color} />
                    <Text style={[styles.statusText, { color: cfg.color }]}>{item.status}</Text>
                  </View>
                </View>

                <View style={styles.amtRow}>
                  <View style={styles.amtCol}>
                    <Text style={styles.amtLabel}>Total</Text>
                    <Text style={styles.amtVal}>₹{item.amount.toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={styles.amtCol}>
                    <Text style={styles.amtLabel}>Paid</Text>
                    <Text style={[styles.amtVal, { color: COLORS.secondary }]}>₹{item.paidAmount.toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={styles.amtCol}>
                    <Text style={styles.amtLabel}>Due</Text>
                    <Text style={[styles.amtVal, outstanding > 0 ? { color: COLORS.danger } : {}]}>₹{outstanding.toLocaleString('en-IN')}</Text>
                  </View>
                </View>

                {canPay && (
                  <TouchableOpacity style={styles.payBtn} onPress={() => handlePay(item)} activeOpacity={0.8}>
                    <DollarSign size={16} color="#fff" />
                    <Text style={styles.payBtnText}>Pay ₹{outstanding.toLocaleString('en-IN')}</Text>
                  </TouchableOpacity>
                )}
              </View>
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
  dueBanner: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center', backgroundColor: '#FEE8E8', padding: SPACING.lg, margin: SPACING.xl, marginBottom: 0, borderRadius: RADIUS.md },
  dueBannerText: { fontSize: FONTS.sizes.sm, fontWeight: '700', color: COLORS.danger },
  list: { padding: SPACING.xl, gap: SPACING.md },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 44, marginBottom: SPACING.md },
  emptyText: { fontSize: FONTS.sizes.md, color: COLORS.text.secondary },
  feeCard: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg, ...SHADOW.sm },
  feeTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: SPACING.md },
  feeName: { fontSize: FONTS.sizes.md, fontWeight: '700', color: COLORS.text.primary },
  feeDue: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary, marginTop: 2 },
  statusBadge: { flexDirection: 'row', gap: 4, alignItems: 'center', paddingHorizontal: SPACING.sm, paddingVertical: 3, borderRadius: RADIUS.full },
  statusText: { fontSize: 10, fontWeight: '700' },
  amtRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: SPACING.md },
  amtCol: { flex: 1, alignItems: 'center' },
  amtLabel: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary, marginBottom: 2 },
  amtVal: { fontSize: FONTS.sizes.sm, fontWeight: '700', color: COLORS.text.primary },
  payBtn: { flexDirection: 'row', gap: SPACING.sm, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, padding: SPACING.md, justifyContent: 'center', alignItems: 'center', marginTop: SPACING.md },
  payBtnText: { color: '#fff', fontSize: FONTS.sizes.sm, fontWeight: '700' },
});
