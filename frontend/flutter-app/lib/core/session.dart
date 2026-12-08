import 'package:flutter/foundation.dart';
import 'models/models.dart';
import 'storage/secure_storage.dart';

/// The signed-in user and their tokens. The app shows the login screen while [user] is null.
class Session {
  static final ValueNotifier<AppUser?> user = ValueNotifier(null);
  static String? token;
  static String? refreshToken;

  static Future<void> restore() async {
    token = await SecureStorageService.getToken();
    refreshToken = await SecureStorageService.getRefreshToken();
    final saved = await SecureStorageService.getUser();
    if (token != null && saved != null) user.value = AppUser.fromJson(saved);
  }

  /// Saves the `{token, refreshToken, user}` answer of login, register and refresh.
  static Future<void> start(Map<String, dynamic> data) async {
    token = data['token'] as String;
    refreshToken = data['refreshToken'] as String?;
    final userJson = data['user'] as Map<String, dynamic>;
    await SecureStorageService.saveSession(token: token!, refreshToken: refreshToken, user: userJson);
    user.value = AppUser.fromJson(userJson);
  }

  static Future<void> updateUser(Map<String, dynamic> userJson) async {
    await SecureStorageService.saveSession(token: token!, refreshToken: refreshToken, user: userJson);
    user.value = AppUser.fromJson(userJson);
  }

  static Future<void> end() async {
    token = null;
    refreshToken = null;
    await SecureStorageService.clearSession();
    user.value = null;
  }
}
