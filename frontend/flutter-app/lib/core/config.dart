import 'package:flutter/foundation.dart';
import 'models/models.dart';
import 'network/api_client.dart';

class Category {
  final String key;
  final String name;
  final String nameUr;
  final String icon;
  final bool isEmergency;
  final List<({String en, String ur})> symptoms;

  Category.fromJson(Json json)
      : key = json['key'] ?? '',
        name = json['name'] ?? '',
        nameUr = json['nameUr'] ?? '',
        icon = json['icon'] ?? '',
        isEmergency = json['isEmergency'] ?? false,
        symptoms = [
          for (final s in json['symptoms'] as List? ?? const []) (en: '${s['en']}', ur: '${s['ur'] ?? ''}'),
        ];
}

class Area {
  final String city;
  final String zone;
  final double lat;
  final double lng;
  final bool emergencyEnabled;

  Area.fromJson(Json json)
      : city = json['city'] ?? '',
        zone = json['zone'] ?? '',
        lng = ((json['center'] as List?)?.first as num? ?? 0).toDouble(),
        lat = ((json['center'] as List?)?.last as num? ?? 0).toDouble(),
        emergencyEnabled = json['emergencyEnabled'] ?? true;

  String get label => zone.isEmpty ? city : '$zone, $city';
}

/// Settings that staff change in the admin portal: types of repair, areas, fees, contact details.
class AppConfig {
  final List<Category> categories;
  final List<Area> areas;
  final num serviceFee;
  final num commissionPercent;
  final int minOfferMinutes;
  final int maxOfferMinutes;
  final String customerCancelUntil;
  final bool requireCertificate;
  final bool maintenanceMode;
  final String maintenanceMessage;
  final String supportPhone;
  final String supportEmail;
  final String? googleClientId;
  final bool emailCodes;
  final bool smsCodes;
  final bool cashAvailable;
  final List<String> languages;

  AppConfig.fromJson(Json json)
      : categories = [for (final c in json['categories'] as List? ?? const []) Category.fromJson(c)],
        areas = [for (final a in json['areas'] as List? ?? const []) Area.fromJson(a)],
        serviceFee = json['serviceFee'] ?? 0,
        commissionPercent = json['commissionPercent'] ?? 0,
        minOfferMinutes = (json['minOfferMinutes'] as num? ?? 5).toInt(),
        maxOfferMinutes = (json['maxOfferMinutes'] as num? ?? 120).toInt(),
        customerCancelUntil = json['customerCancelUntil'] ?? 'EN_ROUTE',
        requireCertificate = json['requireCertificate'] ?? false,
        maintenanceMode = json['maintenanceMode'] ?? false,
        maintenanceMessage = json['maintenanceMessage'] ?? '',
        supportPhone = json['supportPhone'] ?? '',
        supportEmail = json['supportEmail'] ?? '',
        googleClientId = json['googleClientId'],
        emailCodes = json['emailCodes'] ?? false,
        smsCodes = json['smsCodes'] ?? false,
        cashAvailable = [
          for (final m in json['paymentMethods'] as List? ?? const [])
            if (m['key'] == 'CASH') m['available'] == true,
        ].contains(true),
        languages = [for (final l in json['languages'] as List? ?? const ['en']) '$l'];

  static final ValueNotifier<AppConfig?> current = ValueNotifier(null);

  static AppConfig? get value => current.value;

  /// Loads the settings once. Without them the app can still show its screens, but without the repair types.
  static Future<void> load() async {
    current.value = AppConfig.fromJson(Json.from(await ApiClient.get('/config') as Map));
  }

  Category? category(String key) => categories.where((c) => c.key == key).firstOrNull;
}
