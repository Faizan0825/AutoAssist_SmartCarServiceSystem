import 'package:flutter/material.dart';
import '../../../../core/constants/app_colors.dart';

class LiveTrackingScreen extends StatelessWidget {
  const LiveTrackingScreen({super.key});

  final List<Map<String, dynamic>> _stages = const [
    {'title': 'Vehicle Checked In', 'time': '10:15 AM', 'done': true},
    {'title': 'Multi-Point Inspection', 'time': '10:35 AM', 'done': true},
    {'title': 'Service & Repairs in Bay 3', 'time': 'In Progress', 'done': false, 'active': true},
    {'title': 'Quality Assurance Road Test', 'time': 'Estimated 11:45 AM', 'done': false},
    {'title': 'Ready for Pickup', 'time': 'Estimated 12:15 PM', 'done': false},
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Live Service Status')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                children: [
                  const Icon(Icons.build_circle_rounded, color: AppColors.primary, size: 40),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: const [
                        Text('Order #BK-101', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                        SizedBox(height: 2),
                        Text('Assigned Tech: Alex Ramirez', style: TextStyle(color: AppColors.textSecondary, fontSize: 13)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            const Text(
              'Repair Pipeline',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppColors.secondary),
            ),
            const SizedBox(height: 16),
            ..._stages.map((stage) {
              final done = stage['done'] as bool;
              final active = stage['active'] == true;

              return Padding(
                padding: const EdgeInsets.only(bottom: 20),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Column(
                      children: [
                        CircleAvatar(
                          radius: 12,
                          backgroundColor: done
                              ? AppColors.accent
                              : (active ? AppColors.primary : Colors.grey.shade300),
                          child: Icon(
                            done ? Icons.check : (active ? Icons.sync : Icons.circle),
                            size: 14,
                            color: Colors.white,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            stage['title'],
                            style: TextStyle(
                              fontWeight: active ? FontWeight.bold : FontWeight.w600,
                              color: active ? AppColors.primary : AppColors.secondary,
                              fontSize: 14,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            stage['time'],
                            style: const TextStyle(color: AppColors.textSecondary, fontSize: 12),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            }),
          ],
        ),
      ),
    );
  }
}
