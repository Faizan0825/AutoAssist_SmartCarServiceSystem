import 'package:flutter/foundation.dart';
import 'storage/secure_storage.dart';
import 'urdu.dart';

/// English and Urdu. The English text is the key, so a missing translation falls back to English.
class Lang {
  static final ValueNotifier<String> code = ValueNotifier('en');

  static bool get isUrdu => code.value == 'ur';

  static Future<void> restore() async {
    try {
      final saved = await SecureStorageService.read('autoassist_language');
      if (saved == 'ur' || saved == 'en') code.value = saved!;
    } catch (_) {
      // English stays
    }
  }

  static Future<void> set(String language) async {
    code.value = language;
    try {
      await SecureStorageService.write('autoassist_language', language);
    } catch (_) {
      // The language still applies until the app is closed
    }
  }
}

/// Translates a screen text. Values like "{n}" are filled in from [values].
String tr(String english, [Map<String, Object?> values = const {}]) {
  var text = Lang.isUrdu ? (urduTexts[english] ?? english) : english;
  values.forEach((key, value) => text = text.replaceAll('{$key}', '$value'));
  return text;
}
