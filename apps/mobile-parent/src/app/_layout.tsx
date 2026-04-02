import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000, retry: 2 } } });

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export default function RootLayout() {
  const router = useRouter();

  useEffect(() => {
    // Handle FCM notification taps — deep link to relevant screen
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, string>;
      if (data.type === 'ATTENDANCE_ALERT') router.push('/attendance');
      else if (data.type === 'HOMEWORK_NEW') router.push('/homework');
      else if (data.type === 'FEE_OVERDUE' || data.type === 'FEE_PAID') router.push('/fees');
      else if (data.type === 'BUS_APPROACHING' || data.type === 'BUS_AT_STOP') router.push('/transport');
      else if (data.type === 'ANNOUNCEMENT') router.push('/more/announcements');
    });
    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="login" />
            <Stack.Screen name="(tabs)" />
          </Stack>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
