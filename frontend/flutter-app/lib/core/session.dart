import 'package:flutter/foundation.dart';
import 'l10n.dart';
import 'models/models.dart';
import 'network/api_client.dart';
import 'storage/secure_storage.dart';

/// The signed-in user and their tokens. The app shows the welcome screen while [user] is null.
class Session {
  static final ValueNotifier<AppUser?> user = ValueNotifier(null);
  static String? token;
  static String? refreshToken;
  static String get id => user.value?.id ?? '';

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

  /// Loads the profile again, for example after staff approved a mechanic.
  static Future<AppUser> refreshProfile() async {
    await updateUser(Map<String, dynamic>.from(await ApiClient.get('/auth/profile') as Map));
    return user.value!;
  }

  /// Ends the session on the server too, so that a copied token stops working.
  static Future<void> end() async {
    final (oldToken, oldRefresh) = (token, refreshToken);
    token = null;
    refreshToken = null;
    if (oldToken != null && oldRefresh != null) await ApiClient.signOutRemotely(oldToken, oldRefresh);
    await SecureStorageService.clearSession();
    user.value = null;
  }

  /// A person's own language wins over the phone's.
  static void applyLanguage() {
    final language = user.value?.language;
    if (language != null && language != Lang.code.value) Lang.set(language);
  }
}
