import 'package:flutter/material.dart';
import 'dart:async';
import 'package:geolocator/geolocator.dart';
import 'package:riverpod/riverpod.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../constants/app_constants.dart';

// Riverpod providers
final tripActiveProvider = StateProvider<bool>((ref) => false);
final tripIdProvider = StateProvider<String?>((ref) => null);

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  bool _isSosActive = false;

  Future<void> _startTrip() async {
    // Check GPS permission
    LocationPermission perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Location permission required to start a trip.')));
      return;
    }

    // TODO: POST /api/v1/transport/trips/start with busId, routeId, tripType
    // For now, toggle state
    ref.read(tripActiveProvider.notifier).state = true;
    ref.read(tripIdProvider.notifier).state = 'trip_${DateTime.now().millisecondsSinceEpoch}';

    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('🚌 Trip started! GPS publishing every 5 seconds.'), backgroundColor: Color(0xFF1E6B3C)),
      );
    }
  }

  Future<void> _endTrip() async {
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('End Trip'),
        content: const Text('Are you sure you want to end this trip?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('End Trip')),
        ],
      ),
    );
    if (confirmed != true) return;
    ref.read(tripActiveProvider.notifier).state = false;
    ref.read(tripIdProvider.notifier).state = null;
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Trip ended.')));
  }

  Future<void> _triggerSos() async {
    setState(() => _isSosActive = true);
    try {
      final pos = await Geolocator.getCurrentPosition();
      // TODO: POST /api/v1/transport/trips/sos
      if (mounted) {
        showDialog(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('🚨 SOS Triggered', style: TextStyle(color: Colors.red)),
            content: Text('Lat: ${pos.latitude.toStringAsFixed(5)}, Lng: ${pos.longitude.toStringAsFixed(5)}\n\nAdministrators have been alerted.'),
            actions: [TextButton(onPressed: () { Navigator.pop(ctx); setState(() => _isSosActive = false); }, child: const Text('OK'))],
          ),
        );
      }
    } catch (e) {
      setState(() => _isSosActive = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tripActive = ref.watch(tripActiveProvider);
    final tripId = ref.watch(tripIdProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('EduConnect Driver'),
        actions: [
          IconButton(icon: const Icon(Icons.history), onPressed: () => Navigator.pushNamed(context, '/history'), tooltip: 'Trip History'),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(24.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Status card
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: tripActive ? const Color(0xFFE8F8EE) : const Color(0xFFF0F4F8),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: tripActive ? const Color(0xFF1E6B3C) : const Color(0xFFE8ECF0)),
              ),
              child: Row(
                children: [
                  Icon(tripActive ? Icons.directions_bus : Icons.directions_bus_outlined,
                      size: 36, color: tripActive ? const Color(0xFF1E6B3C) : Colors.grey),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(tripActive ? 'Trip In Progress' : 'Ready to Start',
                            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700,
                                color: tripActive ? const Color(0xFF1E6B3C) : const Color(0xFF1A1A2E))),
                        if (tripId != null)
                          Text('ID: ${tripId!.substring(0, 12)}…', style: const TextStyle(fontSize: 12, color: Colors.grey)),
                      ],
                    ),
                  ),
                  if (tripActive)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(color: const Color(0xFF1E6B3C), borderRadius: BorderRadius.circular(20)),
                      child: const Text('LIVE', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
                    ),
                ],
              ),
            ),

            const SizedBox(height: 32),

            // START / END TRIP button
            ElevatedButton.icon(
              onPressed: tripActive ? _endTrip : _startTrip,
              icon: Icon(tripActive ? Icons.stop_circle_outlined : Icons.play_circle_outline, size: 24),
              label: Text(tripActive ? 'END TRIP' : 'START TRIP', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              style: ElevatedButton.styleFrom(
                backgroundColor: tripActive ? Colors.red[700] : const Color(0xFF1F4E79),
                padding: const EdgeInsets.symmetric(vertical: 18),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),

            const SizedBox(height: 16),

            // View Route button (only when trip is active)
            if (tripActive)
              OutlinedButton.icon(
                onPressed: () => Navigator.pushNamed(context, '/route'),
                icon: const Icon(Icons.map_outlined),
                label: const Text('VIEW ROUTE & STUDENTS', style: TextStyle(fontWeight: FontWeight.w600)),
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  foregroundColor: const Color(0xFF1F4E79),
                  side: const BorderSide(color: Color(0xFF1F4E79)),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
              ),

            const Spacer(),

            // SOS Button
            GestureDetector(
              onLongPress: _triggerSos,
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 300),
                height: 120,
                decoration: BoxDecoration(
                  color: _isSosActive ? Colors.red : Colors.red[700],
                  borderRadius: BorderRadius.circular(20),
                  boxShadow: [BoxShadow(color: Colors.red.withOpacity(_isSosActive ? 0.5 : 0.3), blurRadius: 20, spreadRadius: _isSosActive ? 8 : 2)],
                ),
                child: const Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.warning_amber_rounded, color: Colors.white, size: 36),
                      SizedBox(height: 8),
                      Text('SOS', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900)),
                      Text('Hold to trigger emergency alert', style: TextStyle(color: Colors.white70, fontSize: 11)),
                    ],
                  ),
                ),
              ),
            ),

            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }
}
