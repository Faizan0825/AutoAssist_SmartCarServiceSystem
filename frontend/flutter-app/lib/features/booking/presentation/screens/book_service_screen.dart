import 'package:flutter/material.dart';
import '../../../../core/constants/app_colors.dart';

class BookServiceScreen extends StatefulWidget {
  const BookServiceScreen({super.key});

  @override
  State<BookServiceScreen> createState() => _BookServiceScreenState();
}

class _BookServiceScreenState extends State<BookServiceScreen> {
  String _selectedService = 'ROUTINE_MAINTENANCE';
  DateTime _selectedDate = DateTime.now().add(const Duration(days: 1));

  final List<Map<String, dynamic>> _serviceOptions = [
    {
      'id': 'ROUTINE_MAINTENANCE',
      'title': 'Routine Maintenance',
      'price': '\$180',
      'desc': 'Full multi-point inspection, fluid top-up, filter check',
      'icon': Icons.car_repair_rounded,
    },
    {
      'id': 'OIL_CHANGE',
      'title': 'Synthetic Oil & Filter',
      'price': '\$75',
      'desc': 'Full synthetic oil drain, premium OEM filter swap',
      'icon': Icons.oil_barrel_rounded,
    },
    {
      'id': 'BRAKE_SERVICE',
      'title': 'Brake System Inspection',
      'price': '\$140',
      'desc': 'Brake pads, rotors check, fluid flush & calibration',
      'icon': Icons.speed_rounded,
    },
    {
      'id': 'ENGINE_DIAGNOSTIC',
      'title': 'Complete OBD2 Diagnostics',
      'price': '\$95',
      'desc': 'Check engine light scan, fault codes analysis',
      'icon': Icons.computer_rounded,
    },
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Book Service Appointment')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Select Service Package',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppColors.secondary),
            ),
            const SizedBox(height: 12),
            ..._serviceOptions.map((opt) {
              final isSelected = _selectedService == opt['id'];
              return GestureDetector(
                onTap: () => setState(() => _selectedService = opt['id']),
                child: Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: isSelected ? AppColors.primary : AppColors.border,
                      width: isSelected ? 2 : 1,
                    ),
                  ),
                  child: Row(
                    children: [
                      CircleAvatar(
                        backgroundColor: isSelected ? AppColors.primary.withOpacity(0.1) : Colors.grey.shade100,
                        child: Icon(opt['icon'], color: isSelected ? AppColors.primary : Colors.grey.shade600),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(opt['title'], style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                            const SizedBox(height: 2),
                            Text(opt['desc'], style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
                          ],
                        ),
                      ),
                      Text(opt['price'], style: const TextStyle(fontWeight: FontWeight.bold, color: AppColors.primary)),
                    ],
                  ),
                ),
              );
            }),
            const SizedBox(height: 24),
            ElevatedButton(
              onPressed: () {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Appointment Booked! Workshop notified via Express API.')),
                );
                Navigator.of(context).pop();
              },
              child: const Text('Confirm Booking'),
            ),
          ],
        ),
      ),
    );
  }
}
