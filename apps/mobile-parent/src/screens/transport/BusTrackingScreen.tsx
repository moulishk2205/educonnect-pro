import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, TouchableOpacity,
  ScrollView, ActivityIndicator, Animated,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { io, Socket } from 'socket.io-client';
import { useQuery } from '@tanstack/react-query';
import { useChildStore } from '../../stores/childStore';
import { transportApi, academicApi } from '../../lib/api';
import { COLORS, FONTS, SPACING, RADIUS, SHADOW, API_URL } from '../../constants/theme';

const WS_URL = API_URL.replace(/^http/, 'ws').replace('/api/v1', '');
import { MapPin, Navigation, Bus, Users, Phone } from 'lucide-react-native';

interface LocationData {
  busId: string;
  lat: number;
  lng: number;
  speed: number;
  timestamp: string;
}

export default function BusTrackingScreen() {
  const mapRef = useRef<MapView>(null);
  const socketRef = useRef<Socket | null>(null);
  const { activeChild } = useChildStore();
  const [location, setLocation] = useState<LocationData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Get student's bus assignment (via /me endpoint which includes parent → students → bus)
  // We use the busId from the student's bus assignment
  const busId = 'bus_demo_001'; // In production: derived from student bus assignment

  const { data: busInfo, isLoading } = useQuery({
    queryKey: ['bus-info', busId],
    queryFn: () => transportApi.busLocation(busId).then((r) => r.data.data as LocationData),
    refetchInterval: 10_000, // Fallback polling
    enabled: !!busId,
  });

  // Pulse animation for live indicator
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.4, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  // Socket.IO live GPS subscription
  useEffect(() => {
    const socket = io(WS_URL, { transports: ['websocket'], reconnectionAttempts: 5 });
    socketRef.current = socket;

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));

    // Subscribe to bus GPS updates for this bus
    socket.emit('subscribe:bus', { busId });
    socket.on(`bus:location:${busId}`, (data: LocationData) => {
      setLocation(data);
      // Animate map to bus position
      mapRef.current?.animateToRegion({ latitude: data.lat, longitude: data.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 1000);
    });

    return () => { socket.disconnect(); };
  }, [busId]);

  const activeLocation = location ?? (busInfo ? { lat: busInfo.lat, lng: busInfo.lng, speed: busInfo.speed, timestamp: busInfo.timestamp, busId } : null);

  return (
    <SafeAreaView style={styles.safe}>
      {/* Map */}
      <View style={styles.mapContainer}>
        {activeLocation ? (
          <MapView
            ref={mapRef}
            provider={PROVIDER_GOOGLE}
            style={styles.map}
            initialRegion={{ latitude: activeLocation.lat, longitude: activeLocation.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
          >
            {/* Bus marker */}
            <Marker
              coordinate={{ latitude: activeLocation.lat, longitude: activeLocation.lng }}
              title="School Bus"
              description={`Speed: ${Math.round(activeLocation.speed)} km/h`}
            >
              <View style={styles.busMarker}>
                <Bus size={20} color="#fff" />
              </View>
            </Marker>
          </MapView>
        ) : (
          <View style={[styles.map, styles.mapPlaceholder]}>
            {isLoading ? (
              <ActivityIndicator color={COLORS.primary} size="large" />
            ) : (
              <>
                <Bus size={40} color={COLORS.text.muted} />
                <Text style={styles.noLocationText}>No GPS data available</Text>
                <Text style={styles.noLocationSub}>Bus may not be on route right now</Text>
              </>
            )}
          </View>
        )}

        {/* Live indicator overlay */}
        <View style={styles.liveIndicator}>
          <Animated.View style={[styles.liveDot, { transform: [{ scale: pulseAnim }] }]} />
          <Text style={styles.liveText}>{isConnected ? 'LIVE' : 'Polling'}</Text>
        </View>
      </View>

      {/* Info Panel */}
      <ScrollView style={styles.panel} showsVerticalScrollIndicator={false}>
        <Text style={styles.panelTitle}>Bus Tracking</Text>

        {/* Status card */}
        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Navigation size={16} color={COLORS.primary} />
            <Text style={styles.statusLabel}>Current Speed</Text>
            <Text style={styles.statusValue}>{activeLocation ? `${Math.round(activeLocation.speed)} km/h` : '—'}</Text>
          </View>
          <View style={styles.statusDivider} />
          <View style={styles.statusRow}>
            <MapPin size={16} color={COLORS.secondary} />
            <Text style={styles.statusLabel}>Last Updated</Text>
            <Text style={styles.statusValue}>
              {activeLocation ? new Date(activeLocation.timestamp).toLocaleTimeString('en-IN') : '—'}
            </Text>
          </View>
        </View>

        {/* Child info */}
        {activeChild && (
          <View style={styles.childCard}>
            <View style={styles.childInitial}>
              <Text style={styles.childInitialText}>{activeChild.firstName[0]}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.childName}>{activeChild.firstName} {activeChild.lastName}</Text>
              <Text style={styles.childSub}>Adm: {activeChild.admissionNo}</Text>
            </View>
          </View>
        )}

        {/* Stop upcoming */}
        <View style={styles.nextStop}>
          <Text style={styles.nextStopTitle}>🚏 Next Stop</Text>
          <Text style={styles.nextStopName}>Calculating…</Text>
          <Text style={styles.eta}>Notifications will alert you at 500m and 100m</Text>
        </View>

        <View style={{ height: SPACING.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  mapContainer: { height: '50%', position: 'relative' },
  map: { flex: 1 },
  mapPlaceholder: { backgroundColor: '#f0f4f8', justifyContent: 'center', alignItems: 'center', gap: SPACING.md },
  noLocationText: { fontSize: FONTS.sizes.md, fontWeight: '600', color: COLORS.text.secondary },
  noLocationSub: { fontSize: FONTS.sizes.sm, color: COLORS.text.muted },
  busMarker: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#fff' },
  liveIndicator: { position: 'absolute', top: SPACING.md, right: SPACING.md, flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs, borderRadius: RADIUS.full },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22B573' },
  liveText: { color: '#fff', fontSize: FONTS.sizes.xs, fontWeight: '700' },
  panel: { flex: 1, padding: SPACING.xl },
  panelTitle: { fontSize: FONTS.sizes.xl, fontWeight: '700', color: COLORS.text.primary, marginBottom: SPACING.lg },
  statusCard: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg, ...SHADOW.sm, marginBottom: SPACING.lg },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  statusLabel: { flex: 1, fontSize: FONTS.sizes.sm, color: COLORS.text.secondary },
  statusValue: { fontSize: FONTS.sizes.sm, fontWeight: '700', color: COLORS.text.primary },
  statusDivider: { height: 1, backgroundColor: COLORS.border, marginVertical: SPACING.sm },
  childCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: SPACING.lg, ...SHADOW.sm, marginBottom: SPACING.lg },
  childInitial: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  childInitialText: { color: '#fff', fontWeight: '700', fontSize: FONTS.sizes.md },
  childName: { fontSize: FONTS.sizes.sm, fontWeight: '700', color: COLORS.text.primary },
  childSub: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary },
  nextStop: { backgroundColor: '#E8EEF7', borderRadius: RADIUS.lg, padding: SPACING.lg, ...SHADOW.sm },
  nextStopTitle: { fontSize: FONTS.sizes.sm, fontWeight: '700', color: COLORS.primary, marginBottom: SPACING.xs },
  nextStopName: { fontSize: FONTS.sizes.md, fontWeight: '700', color: COLORS.text.primary },
  eta: { fontSize: FONTS.sizes.xs, color: COLORS.text.secondary, marginTop: SPACING.xs },
});
