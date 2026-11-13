class ApiConstants {
  // Use 10.0.2.2 for Android Emulator, localhost for iOS simulator/macOS
  static const String baseUrl = 'http://10.0.2.2:5000/api/v1';
  static const String socketUrl = 'http://10.0.2.2:5000';
  
  static const Duration timeout = Duration(seconds: 15);
}
