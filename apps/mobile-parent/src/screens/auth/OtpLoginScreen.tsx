import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator, SafeAreaView,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { authApi, notificationsApi } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { useChildStore } from '../../stores/childStore';
import { COLORS, FONTS, SPACING, RADIUS } from '../../constants/theme';

type Step = 'phone' | 'otp';

export default function OtpLoginScreen() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const setChildren = useChildStore((s) => s.setChildren);

  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSendOtp = async () => {
    if (phone.length !== 10) { setError('Enter a valid 10-digit mobile number.'); return; }
    if (!schoolCode.trim()) { setError('School code is required.'); return; }
    setError('');
    setLoading(true);
    try {
      await authApi.sendOtp({ phone, schoolCode });
      setStep('otp');
    } catch (e: any) {
      setError(e?.response?.data?.error?.message ?? 'Failed to send OTP. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.length !== 6) { setError('Enter the 6-digit OTP.'); return; }
    setError('');
    setLoading(true);
    try {
      const res = await authApi.verifyOtp({ phone, otp, schoolCode });
      const { accessToken, user } = res.data.data;
      setAuth(accessToken, user, schoolCode);

      // Load children linked to this parent
      const meRes = await authApi.me();
      const meData = meRes.data.data;
      if (meData?.parent?.students) {
        setChildren(meData.parent.students.map((link: any) => ({
          id: link.student.id,
          firstName: link.student.firstName,
          lastName: link.student.lastName,
          admissionNo: link.student.admissionNo,
          rollNo: link.student.rollNo,
          sectionId: link.student.sectionId,
        })));
      }

      // Register FCM token
      const { status } = await Notifications.requestPermissionsAsync();
      if (status === 'granted') {
        const { data: fcmToken } = await Notifications.getExpoPushTokenAsync();
        await notificationsApi.registerToken(fcmToken);
      }

      router.replace('/home');
    } catch (e: any) {
      setError(e?.response?.data?.error?.message ?? 'Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.logo}>🎓</Text>
          <Text style={styles.title}>EduConnect Pro</Text>
          <Text style={styles.subtitle}>{step === 'phone' ? 'Sign in with your mobile number' : `Enter the OTP sent to +91 ${phone}`}</Text>
        </View>

        {/* Form */}
        <View style={styles.card}>
          {step === 'phone' ? (
            <>
              <Text style={styles.label}>School Code</Text>
              <TextInput
                style={styles.input}
                value={schoolCode}
                onChangeText={setSchoolCode}
                placeholder="e.g. DEMO_SCH_001"
                autoCapitalize="characters"
                placeholderTextColor={COLORS.text.muted}
              />
              <Text style={styles.label}>Mobile Number</Text>
              <View style={styles.phoneRow}>
                <View style={styles.countryCode}><Text style={styles.countryCodeText}>+91</Text></View>
                <TextInput
                  style={[styles.input, styles.phoneInput]}
                  value={phone}
                  onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                  keyboardType="phone-pad"
                  maxLength={10}
                  placeholderTextColor={COLORS.text.muted}
                />
              </View>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <TouchableOpacity style={styles.button} onPress={handleSendOtp} disabled={loading} activeOpacity={0.8}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Send OTP</Text>}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.label}>6-Digit OTP</Text>
              <TextInput
                style={[styles.input, styles.otpInput]}
                value={otp}
                onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                placeholder="_ _ _ _ _ _"
                keyboardType="number-pad"
                maxLength={6}
                placeholderTextColor={COLORS.text.muted}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <TouchableOpacity style={styles.button} onPress={handleVerifyOtp} disabled={loading} activeOpacity={0.8}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Verify OTP</Text>}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setStep('phone'); setOtp(''); setError(''); }} style={styles.back}>
                <Text style={styles.backText}>← Change number</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.primary },
  container: { flex: 1, justifyContent: 'center', padding: SPACING.xl },
  header: { alignItems: 'center', marginBottom: SPACING.xl },
  logo: { fontSize: 52, marginBottom: SPACING.sm },
  title: { fontSize: FONTS.sizes.xxl, fontWeight: '700', color: '#fff' },
  subtitle: { fontSize: FONTS.sizes.sm, color: 'rgba(255,255,255,0.7)', marginTop: SPACING.xs, textAlign: 'center' },
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.xl, padding: SPACING.xl },
  label: { fontSize: FONTS.sizes.sm, fontWeight: '600', color: COLORS.text.secondary, marginBottom: SPACING.xs, marginTop: SPACING.md },
  input: { borderWidth: 1.5, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.md, fontSize: FONTS.sizes.md, color: COLORS.text.primary },
  phoneRow: { flexDirection: 'row', gap: SPACING.sm },
  countryCode: { borderWidth: 1.5, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, justifyContent: 'center' },
  countryCodeText: { fontSize: FONTS.sizes.md, color: COLORS.text.primary, fontWeight: '500' },
  phoneInput: { flex: 1 },
  otpInput: { textAlign: 'center', letterSpacing: 8, fontSize: FONTS.sizes.xl, fontWeight: '700' },
  error: { color: COLORS.danger, fontSize: FONTS.sizes.sm, marginTop: SPACING.sm },
  button: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, padding: SPACING.lg, alignItems: 'center', marginTop: SPACING.xl },
  buttonText: { color: '#fff', fontSize: FONTS.sizes.md, fontWeight: '700' },
  back: { alignItems: 'center', marginTop: SPACING.lg },
  backText: { color: COLORS.primary, fontSize: FONTS.sizes.sm, fontWeight: '500' },
});
