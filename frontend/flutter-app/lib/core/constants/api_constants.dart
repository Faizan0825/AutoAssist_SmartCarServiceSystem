class ApiConstants {
  /// Address of the Express API. The default reaches the computer from an Android emulator.
  /// For a real phone: flutter run --dart-define=API_URL=http://YOUR-COMPUTER-IP:5000
  static const String serverUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:5000');

  static const String baseUrl = '$serverUrl/api/v1';
  static const Duration timeout = Duration(seconds: 20);
}
