import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:mqtt_client/mqtt_client.dart';
import 'package:mqtt_client/mqtt_server_client.dart';

/// MQTT GPS Publisher Service
///
/// Publishes GPS packets to `transport/gps/<busId>` every 5 seconds while a trip is active.
/// Designed to be started/stopped by the HomeScreen on trip start/end.
/// In production, this would run in a background isolate via flutter_background_service.
class MqttGpsPublisher {
  final String brokerUrl;
  final int port;
  final String? username;
  final String? password;
  final String busId;
  final String tripId;

  MqttServerClient? _client;
  StreamSubscription<Position>? _locationSub;
  Timer? _publishTimer;
  Position? _lastPosition;
  bool _isPublishing = false;

  MqttGpsPublisher({
    required this.brokerUrl,
    required this.port,
    required this.busId,
    required this.tripId,
    this.username,
    this.password,
  });

  Future<void> start() async {
    if (_isPublishing) return;

    // 1. Connect to MQTT broker
    _client = MqttServerClient(brokerUrl, 'driver_$busId')
      ..port = port
      ..logging(on: false)
      ..setProtocolV311()
      ..keepAlivePeriod = 30
      ..connectionMessage = MqttConnectMessage()
          .withClientIdentifier('driver_$busId')
          .authenticateAs(username ?? '', password ?? '')
          .withWillQos(MqttQos.atLeastOnce);

    try {
      await _client!.connect();
      debugPrint('[MQTT] Connected to $brokerUrl:$port');
    } catch (e) {
      debugPrint('[MQTT] Connection failed: $e');
      _client!.disconnect();
      return;
    }

    // 2. Request GPS permissions and start location stream
    LocationPermission perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied) {
      debugPrint('[GPS] Location permission denied');
      return;
    }

    _locationSub = Geolocator.getPositionStream(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 5),
    ).listen((pos) {
      _lastPosition = pos;
      debugPrint('[GPS] Position: ${pos.latitude}, ${pos.longitude}, speed: ${pos.speed}');
    });

    // 3. Publish every 5 seconds
    _isPublishing = true;
    _publishTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (_lastPosition != null) _publishPacket(_lastPosition!);
    });

    debugPrint('[MQTT] GPS publisher started for bus $busId, trip $tripId');
  }

  void _publishPacket(Position position) {
    if (_client?.connectionStatus?.state != MqttConnectionState.connected) return;

    final packet = jsonEncode({
      'busId': busId,
      'tripId': tripId,
      'lat': position.latitude,
      'lng': position.longitude,
      'speed': (position.speed * 3.6).clamp(0, 120), // Convert m/s to km/h
      'timestamp': DateTime.now().toIso8601String(),
    });

    final builder = MqttClientPayloadBuilder();
    builder.addString(packet);

    _client!.publishMessage(
      'transport/gps/$busId',
      MqttQos.atLeastOnce,
      builder.payload!,
    );

    debugPrint('[MQTT] Published GPS: $packet');
  }

  Future<void> stop() async {
    _isPublishing = false;
    _publishTimer?.cancel();
    await _locationSub?.cancel();
    _client?.disconnect();
    debugPrint('[MQTT] GPS publisher stopped');
  }

  bool get isPublishing => _isPublishing;
}
