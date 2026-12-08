import 'package:material_ui/material_ui.dart';

class RepairCategory {
  final String value;
  final String label;
  final IconData icon;
  final int minPrice;
  final int maxPrice;
  final int suggestedPrice;
  final List<String> symptoms;

  bool get hasPriceGuide => maxPrice > 0;

  const RepairCategory(
      this.value, this.label, this.icon, this.minPrice, this.maxPrice, this.suggestedPrice, this.symptoms);
}

const repairCategories = [
  RepairCategory('ENGINE_DIAGNOSTIC', 'Engine', Icons.settings_rounded, 3000, 6000, 4000,
      ['Overheating', 'Loss of power', 'Check engine light', 'Strange noise', 'Smoke', 'Oil leak']),
  RepairCategory('BRAKE_SERVICE', 'Brakes', Icons.album_rounded, 7500, 11500, 9000,
      ['Squeaking', 'Grinding noise', 'Soft pedal', 'Car pulls to one side', 'Brake warning light']),
  RepairCategory('BATTERY_REPLACEMENT', 'Battery', Icons.battery_charging_full_rounded, 12000, 18000, 14500,
      ['Clicking sound', 'Dim lights', 'Battery drains overnight', 'Battery warning light']),
  RepairCategory('AC_SERVICE', 'AC & cooling', Icons.ac_unit_rounded, 5500, 9500, 6500,
      ['Blowing hot air', 'Weak airflow', 'Bad smell', 'Noise when AC is on']),
  RepairCategory('ROUTINE_MAINTENANCE', 'Oil & service', Icons.water_drop_rounded, 6500, 10000, 8000,
      ['Oil change due', 'Filter change', 'Poor mileage', 'Rough idle']),
  RepairCategory('WHEEL_ALIGNMENT', 'Tyres & wheels', Icons.tire_repair_rounded, 2500, 4500, 3200,
      ['Flat tyre', 'Steering vibration', 'Car pulls to one side', 'Uneven tyre wear']),
  otherProblem,
];

/// For customers who don't know what is wrong, so there is no price guide either.
const otherProblem = RepairCategory('OTHER', 'Other problem', Icons.help_outline_rounded, 0, 0, 0,
    ['Strange noise', 'Smoke', 'Bad smell', 'Warning light', 'Leak under the car', 'Car stopped on the road']);

String categoryLabel(String value) {
  for (final c in repairCategories) {
    if (c.value == value) return c.label;
  }
  return value.isEmpty ? 'Repair' : value.replaceAll('_', ' ').toLowerCase();
}

IconData categoryIcon(String value) {
  for (final c in repairCategories) {
    if (c.value == value) return c.icon;
  }
  return Icons.build_rounded;
}

/// Rough price guide by problem type and car size; mechanics set the real price.
({int min, int max, int suggested}) estimatePrice(RepairCategory category, String car) {
  final name = car.toLowerCase();
  var factor = 1.0;
  if (['sportage', 'tucson', 'civic', 'fortuner', 'prado'].any(name.contains)) {
    factor = 1.25;
  } else if (['alto', 'cultus', 'mehran', 'wagon'].any(name.contains)) {
    factor = 0.8;
  }
  int round(int price) => (price * factor / 500).round() * 500;
  return (
    min: round(category.minPrice),
    max: round(category.maxPrice),
    suggested: round(category.suggestedPrice),
  );
}

String duration(int minutes) {
  if (minutes < 60) return '$minutes min';
  final hours = minutes ~/ 60;
  final rest = minutes % 60;
  return '$hours hour${hours == 1 ? '' : 's'}${rest == 0 ? '' : ' $rest min'}';
}

String timeAgo(DateTime time) {
  final minutes = DateTime.now().difference(time).inMinutes;
  if (minutes < 1) return 'just now';
  if (minutes < 60) return '$minutes min ago';
  if (minutes < 24 * 60) return '${duration(minutes ~/ 60 * 60)} ago';
  return '${time.day}/${time.month}/${time.year}';
}

String rupees(num? amount) {
  final digits = (amount ?? 0).round().toString();
  return 'Rs. ${digits.replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',')}';
}
