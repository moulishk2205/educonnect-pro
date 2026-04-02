import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../lib/screens/home/home_screen.dart';
import '../../lib/screens/route/route_screen.dart';

Widget wrapWithProviders(Widget child) {
  return ProviderScope(child: MaterialApp(home: child));
}

void main() {
  group('HomeScreen', () {
    testWidgets('renders START TRIP button when trip is inactive', (tester) async {
      await tester.pumpWidget(wrapWithProviders(const HomeScreen()));
      expect(find.text('START TRIP'), findsOneWidget);
    });

    testWidgets('renders SOS button', (tester) async {
      await tester.pumpWidget(wrapWithProviders(const HomeScreen()));
      expect(find.text('SOS'), findsOneWidget);
    });

    testWidgets('SOS button shows hold instruction', (tester) async {
      await tester.pumpWidget(wrapWithProviders(const HomeScreen()));
      expect(find.text('Hold to trigger emergency alert'), findsOneWidget);
    });

    testWidgets('shows trip status card', (tester) async {
      await tester.pumpWidget(wrapWithProviders(const HomeScreen()));
      expect(find.text('Ready to Start'), findsOneWidget);
    });
  });

  group('RouteScreen', () {
    testWidgets('renders all demo stops', (tester) async {
      await tester.pumpWidget(wrapWithProviders(const RouteScreen()));
      expect(find.text('Sector 12 Market'), findsOneWidget);
      expect(find.text('Ram Nagar Colony'), findsOneWidget);
      expect(find.text('Green Park Junction'), findsOneWidget);
      expect(find.text('School Gate'), findsOneWidget);
    });

    testWidgets('renders BOARD button for first stop', (tester) async {
      await tester.pumpWidget(wrapWithProviders(const RouteScreen()));
      expect(find.text('BOARD'), findsOneWidget);
    });

    testWidgets('shows student names as chips', (tester) async {
      await tester.pumpWidget(wrapWithProviders(const RouteScreen()));
      expect(find.text('Arjun Kumar'), findsOneWidget);
      expect(find.text('Priya Sharma'), findsOneWidget);
    });

    testWidgets('tapping BOARD marks stop as boarded', (tester) async {
      await tester.pumpWidget(wrapWithProviders(const RouteScreen()));
      await tester.tap(find.text('BOARD'));
      await tester.pump();
      expect(find.text('Boarded'), findsOneWidget);
    });
  });
}
