import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../constants/api_constants.dart';
import '../session.dart';
import 'api_endpoints.dart';

/// An error with a message that can be shown to the user.
class ApiException implements Exception {
  final String message;
  final int? statusCode;
  ApiException(this.message, [this.statusCode]);

  @override
  String toString() => message;
}

class ApiClient {
  static Future<bool>? _refreshing;

  static Future<dynamic> get(String endpoint) => _request('GET', endpoint);
  static Future<dynamic> post(String endpoint, Map<String, dynamic> body) => _request('POST', endpoint, body);
  static Future<dynamic> patch(String endpoint, [Map<String, dynamic> body = const {}]) =>
      _request('PATCH', endpoint, body);

  static Future<dynamic> _request(String method, String endpoint, [Map<String, dynamic>? body]) async {
    final usedToken = Session.token;
    var response = await _send(method, endpoint, body);

    if (response.statusCode == 401 && usedToken != null) {
      if (await _refreshSession(usedToken)) {
        response = await _send(method, endpoint, body);
      }
    }
    return _read(response);
  }

  static Future<http.Response> _send(String method, String endpoint, Map<String, dynamic>? body) async {
    final request = http.Request(method, Uri.parse('${ApiConstants.baseUrl}$endpoint'));
    request.headers['Content-Type'] = 'application/json';
    if (Session.token != null) request.headers['Authorization'] = 'Bearer ${Session.token}';
    if (body != null) request.body = jsonEncode(body);

    try {
      final streamed = await request.send().timeout(ApiConstants.timeout);
      return await http.Response.fromStream(streamed).timeout(ApiConstants.timeout);
    } on TimeoutException {
      throw ApiException('The server is taking too long to answer. Please try again.');
    } on http.ClientException {
      throw ApiException('Cannot reach the server. Check your internet connection.');
    }
  }

  static dynamic _read(http.Response response) {
    Map<String, dynamic> body;
    try {
      body = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
    } catch (_) {
      throw ApiException('The server sent an unexpected answer (${response.statusCode}).', response.statusCode);
    }
    if (response.statusCode >= 200 && response.statusCode < 300) return body['data'];
    throw ApiException(body['message'] as String? ?? 'Something went wrong.', response.statusCode);
  }

  /// Access tokens last 15 minutes and each refresh token works once,
  /// so requests that fail together share a single renewal.
  static Future<bool> _refreshSession(String rejectedToken) {
    if (Session.token != rejectedToken) return Future.value(Session.token != null);
    return _refreshing ??= _renewTokens().whenComplete(() => _refreshing = null);
  }

  static Future<bool> _renewTokens() async {
    final refreshToken = Session.refreshToken;
    if (refreshToken != null) {
      final response = await _send('POST', ApiEndpoints.refresh, {'refreshToken': refreshToken});
      if (response.statusCode == 200) {
        await Session.start(_read(response) as Map<String, dynamic>);
        return true;
      }
      if (response.statusCode != 401) return false;
    }
    await Session.end();
    throw ApiException('Your session has ended. Please sign in again.', 401);
  }
}
