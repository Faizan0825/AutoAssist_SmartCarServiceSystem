import 'package:material_ui/material_ui.dart';
import 'config.dart';
import 'l10n.dart';

String rupees(num? amount) {
  final digits = (amount ?? 0).round().toString();
  return 'Rs. ${digits.replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',')}';
}

/// +923001234567 becomes 0300 1234567.
String formatPhone(String phone) {
  final match = RegExp(r'^\+92(3\d{2})(\d{7})$').firstMatch(phone);
  return match == null ? phone : '0${match[1]} ${match[2]}';
}

String duration(int minutes) {
  if (minutes < 60) return tr('{n} min', {'n': minutes});
  final hours = minutes ~/ 60;
  final rest = minutes % 60;
  final text = tr(hours == 1 ? '{n} hour' : '{n} hours', {'n': hours});
  return rest == 0 ? text : '$text ${tr('{n} min', {'n': rest})}';
}

String timeAgo(DateTime time) {
  final minutes = DateTime.now().difference(time).inMinutes;
  if (minutes < 1) return tr('just now');
  if (minutes < 60) return tr('{n} min ago', {'n': minutes});
  if (minutes < 24 * 60) return tr('{n} ago', {'n': duration(minutes ~/ 60 * 60)});
  return date(time);
}

String date(DateTime time) => '${time.day}/${time.month}/${time.year}';

String dateTime(DateTime time) {
  final hour = time.hour % 12 == 0 ? 12 : time.hour % 12;
  return '${date(time)}, $hour:${time.minute.toString().padLeft(2, '0')} ${time.hour < 12 ? 'am' : 'pm'}';
}

String categoryName(String key) {
  final category = AppConfig.value?.category(key);
  if (category == null) return key.isEmpty ? tr('Repair') : key.replaceAll('_', ' ').toLowerCase();
  return Lang.isUrdu && category.nameUr.isNotEmpty ? category.nameUr : tr(category.name);
}

/// When the customer first noticed the problem.
const problemStartedLabels = {
  'JUST_NOW': 'Just now',
  'MINUTES_30': '30 minutes ago',
  'HOUR_1': '1 hour ago',
  'DAY_1': 'A day ago',
  'WEEK_1': 'A week or more ago',
};

String startedText(String value) => tr('Started: {when}', {'when': tr(problemStartedLabels[value] ?? value)});

IconData categoryIcon(String key) => switch (key) {
      'ENGINE_DIAGNOSTIC' => Icons.settings_rounded,
      'BRAKE_SERVICE' => Icons.album_rounded,
      'BATTERY_REPLACEMENT' => Icons.battery_charging_full_rounded,
      'AC_SERVICE' => Icons.ac_unit_rounded,
      'ROUTINE_MAINTENANCE' => Icons.water_drop_rounded,
      'WHEEL_ALIGNMENT' => Icons.tire_repair_rounded,
      'ELECTRICAL' => Icons.bolt_rounded,
      'TRANSMISSION' => Icons.settings_suggest_rounded,
      'DIAGNOSTICS' => Icons.document_scanner_rounded,
      'TOWING' => Icons.local_shipping_rounded,
      'SUSPENSION' => Icons.height_rounded,
      'BODY_WORK' => Icons.format_paint_rounded,
      'EMERGENCY_ROADSIDE_ASSISTANCE' => Icons.emergency_rounded,
      'OTHER' => Icons.help_outline_rounded,
      _ => Icons.build_rounded,
    };

String statusLabel(String status) => tr(switch (status) {
      'OPEN' => 'Waiting for offers',
      'BIDDING' => 'Offers received',
      'ASSIGNED' => 'Mechanic booked',
      'CONFIRMED' => 'Confirmed',
      'EN_ROUTE' => 'On the way',
      'ARRIVED' => 'Arrived',
      'INSPECTION' => 'Inspection',
      'IN_PROGRESS' => 'Repair in progress',
      'COMPLETED' => 'Repair done',
      'CLOSED' => 'Paid and closed',
      'CANCELLED' => 'Cancelled',
      'EXPIRED' => 'Time ran out',
      'DISPUTED' => 'Support is checking',
      'REFUNDED' => 'Refunded',
      _ => status,
    });

String offerStatusLabel(String status) => tr(switch (status) {
      'PENDING' => 'Waiting',
      'ACCEPTED' => 'Accepted',
      'REJECTED' => 'Declined',
      'NOT_SELECTED' => 'Another mechanic was chosen',
      'WITHDRAWN' => 'Withdrawn',
      'EXPIRED' => 'Expired',
      _ => status,
    });
