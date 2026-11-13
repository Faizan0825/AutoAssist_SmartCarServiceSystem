import 'package:flutter/material.dart';
import '../../../../core/constants/app_colors.dart';

class MyVehiclesScreen extends StatelessWidget {
  const MyVehiclesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Garage')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          _VehicleCard(
            title: 'Toyota RAV4 Hybrid',
            year: '2023',
            plate: 'ABC-4589',
            vin: '4T3BWRFV0PU129845',
            mileage: '24,500 km',
            fuel: 'Hybrid',
          ),
          const SizedBox(height: 16),
          _VehicleCard(
            title: 'Honda Civic Sedan',
            year: '2020',
            plate: 'KML-8812',
            vin: '2HGFC2F60MH543210',
            mileage: '62,100 km',
            fuel: 'Petrol',
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () {
          // Open add vehicle modal
        },
        backgroundColor: AppColors.primary,
        icon: const Icon(Icons.add, color: Colors.white),
        label: const Text('Add Vehicle', style: TextStyle(color: Colors.white)),
      ),
    );
  }
}

class _VehicleCard extends StatelessWidget {
  final String title;
  final String year;
  final String plate;
  final String vin;
  final String mileage;
  final String fuel;

  const _VehicleCard({
    required this.title,
    required this.year,
    required this.plate,
    required this.vin,
    required this.mileage,
    required this.fuel,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.primary.withOpacity(0.1),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(year, style: const TextStyle(color: AppColors.primary, fontSize: 12, fontWeight: FontWeight.bold)),
              )
            ],
          ),
          const SizedBox(height: 10),
          Text('Plate: $plate • Fuel: $fuel', style: const TextStyle(color: AppColors.textSecondary, fontSize: 13)),
          Text('VIN: $vin', style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
          const Divider(height: 24),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Odometer: $mileage', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
              const Text('Service due in 5,500 km', style: TextStyle(color: AppColors.accent, fontSize: 12, fontWeight: FontWeight.w600)),
            ],
          )
        ],
      ),
    );
  }
}
