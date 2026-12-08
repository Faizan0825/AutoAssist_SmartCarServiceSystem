class ApiEndpoints {
  // Auth
  static const String login = '/auth/login';
  static const String register = '/auth/register';
  static const String refresh = '/auth/refresh';
  static const String logout = '/auth/logout';
  static const String forgotPassword = '/auth/forgot-password';
  static const String resetPassword = '/auth/reset-password';
  static const String fcmToken = '/auth/fcm-token';
  static const String profile = '/auth/profile';

  // Core Modules
  static const String vehicles = '/vehicles';
  static const String services = '/services';
  static const String serviceAvailability = '/services/availability';
  static const String diagnosis = '/diagnosis';
  static const String diagnosisRun = '/diagnosis/run';
  static const String diagnosisHistory = '/diagnosis/history';
  static const String requests = '/requests';
  static const String nearbyMechanics = '/requests/nearby';
  static const String bids = '/bids';
  static const String acceptBid = '/bids/accept';
  static const String myBids = '/bids/my';
  static const String repairHistory = '/repair-history';
  static const String parts = '/parts';
  static const String reviews = '/reviews';
  static const String chat = '/chat';
  static const String conversations = '/chat/conversations';
  static const String notifications = '/notifications';
}
