import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../home/home_screen.dart';

/// Stop model for the route screen
class BusStop {
  final String id;
  final String name;
  final int order;
  final List<String> studentNames;
  bool isBoarded;

  BusStop({required this.id, required this.name, required this.order, required this.studentNames, this.isBoarded = false});
}

/// Demo stops — in production these come from API /transport/routes/:routeId/stops
final List<BusStop> _demoStops = [
  BusStop(id: 's1', name: 'Sector 12 Market', order: 1, studentNames: ['Arjun Kumar', 'Priya Sharma']),
  BusStop(id: 's2', name: 'Ram Nagar Colony', order: 2, studentNames: ['Rohit Mehta']),
  BusStop(id: 's3', name: 'Green Park Junction', order: 3, studentNames: ['Ananya Singh', 'Karan Verma']),
  BusStop(id: 's4', name: 'MG Road Crossing', order: 4, studentNames: ['Neha Gupta']),
  BusStop(id: 's5', name: 'School Gate', order: 5, studentNames: []),
];

class RouteScreen extends ConsumerStatefulWidget {
  const RouteScreen({super.key});

  @override
  ConsumerState<RouteScreen> createState() => _RouteScreenState();
}

class _RouteScreenState extends ConsumerState<RouteScreen> {
  final List<BusStop> stops = List.from(_demoStops);
  int currentStopIndex = 0;

  void _markBoarded(BusStop stop) {
    setState(() {
      stop.isBoarded = true;
      if (stops.indexOf(stop) >= currentStopIndex) {
        currentStopIndex = stops.indexOf(stop) + 1;
      }
    });
    // TODO: POST /api/v1/transport/trips/board { tripId, studentId, stopId }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Marked boarded at ${stop.name}'), backgroundColor: const Color(0xFF1E6B3C), duration: const Duration(seconds: 2)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tripId = ref.watch(tripIdProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Route & Students'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Chip(
              label: Text('Trip Active', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
              backgroundColor: const Color(0xFF1E6B3C),
            ),
          ),
        ],
      ),
      body: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: stops.length,
        itemBuilder: (context, i) {
          final stop = stops[i];
          final isPast = i < currentStopIndex;
          final isCurrent = i == currentStopIndex;

          return Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Timeline
              Column(
                children: [
                  Container(
                    width: 28,
                    height: 28,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: isPast ? const Color(0xFF1E6B3C) : isCurrent ? const Color(0xFF1F4E79) : Colors.grey[300],
                    ),
                    child: Center(
                      child: isPast
                          ? const Icon(Icons.check, size: 16, color: Colors.white)
                          : Text('${stop.order}', style: TextStyle(color: isPast || isCurrent ? Colors.white : Colors.grey, fontSize: 12, fontWeight: FontWeight.w700)),
                    ),
                  ),
                  if (i < stops.length - 1)
                    Container(width: 2, height: 60, color: isPast ? const Color(0xFF1E6B3C) : Colors.grey[300]),
                ],
              ),
              const SizedBox(width: 12),

              // Stop card
              Expanded(
                child: Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: isCurrent ? const Color(0xFFE8EEF7) : Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: isCurrent ? const Color(0xFF1F4E79) : const Color(0xFFE8ECF0)),
                    boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.04), blurRadius: 8, offset: const Offset(0, 2))],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(stop.name, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: isCurrent ? const Color(0xFF1F4E79) : const Color(0xFF1A1A2E))),
                          ),
                          if (isCurrent && !stop.isBoarded)
                            ElevatedButton.icon(
                              onPressed: () => _markBoarded(stop),
                              icon: const Icon(Icons.check_circle_outline, size: 16),
                              label: const Text('BOARD', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: const Color(0xFF1E6B3C),
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                minimumSize: Size.zero,
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                              ),
                            )
                          else if (stop.isBoarded)
                            const Row(children: [
                              Icon(Icons.check_circle, color: Color(0xFF1E6B3C), size: 20),
                              SizedBox(width: 4),
                              Text('Boarded', style: TextStyle(color: Color(0xFF1E6B3C), fontSize: 12, fontWeight: FontWeight.w600)),
                            ]),
                        ],
                      ),

                      if (stop.studentNames.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Text('Students (${stop.studentNames.length})', style: const TextStyle(fontSize: 12, color: Colors.grey, fontWeight: FontWeight.w500)),
                        const SizedBox(height: 4),
                        Wrap(
                          spacing: 6,
                          children: stop.studentNames.map((name) => Chip(
                            label: Text(name, style: const TextStyle(fontSize: 11)),
                            padding: EdgeInsets.zero,
                            labelPadding: const EdgeInsets.symmetric(horizontal: 8),
                            backgroundColor: const Color(0xFFF0F4F8),
                          )).toList(),
                        ),
                      ] else
                        const Text('No students at this stop', style: TextStyle(fontSize: 12, color: Colors.grey)),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
