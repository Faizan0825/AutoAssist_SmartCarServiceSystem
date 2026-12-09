import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import '../constants/api_constants.dart';
import '../session.dart';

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
  static Future<dynamic> post(String endpoint, [Map<String, dynamic> body = const {}]) =>
      _request('POST', endpoint, body: body);
  static Future<dynamic> patch(String endpoint, [Map<String, dynamic> body = const {}]) =>
      _request('PATCH', endpoint, body: body);
  static Future<dynamic> put(String endpoint, [Map<String, dynamic> body = const {}]) =>
      _request('PUT', endpoint, body: body);
  static Future<dynamic> delete(String endpoint) => _request('DELETE', endpoint);

  /// Stores a photo or document and returns its ID. [purpose] is AVATAR, VEHICLE, REQUEST, JOB, CHAT, COMPLAINT or IDENTITY.
  static Future<String> upload(String purpose, Uint8List bytes) async {
    final data = await _request('POST', '/files?purpose=$purpose', bytes: bytes);
    return (data as Map)['id'] as String;
  }

  /// Ends the session on the server. One attempt only, so that an expired token cannot start a renewal.
  static Future<void> signOutRemotely(String token, String refreshToken) async {
    try {
      await http
          .post(Uri.parse('${ApiConstants.baseUrl}/auth/logout'),
              headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
              body: jsonEncode({'refreshToken': refreshToken}))
          .timeout(const Duration(seconds: 5));
    } catch (_) {
      // Offline: the local session still ends
    }
  }

  /// Files are private: they are loaded with the session instead of a plain link.
  static Future<Uint8List> download(String fileId) async {
    final usedToken = Session.token;
    var response = await _send('GET', '/files/$fileId');
    if (response.statusCode == 401 && usedToken != null && await _refreshSession(usedToken)) {
      response = await _send('GET', '/files/$fileId');
    }
    if (response.statusCode != 200) throw ApiException('The file could not be loaded.', response.statusCode);
    return response.bodyBytes;
  }

  static Future<dynamic> _request(String method, String endpoint, {Map<String, dynamic>? body, Uint8List? bytes}) async {
    final usedToken = Session.token;
    var response = await _send(method, endpoint, body: body, bytes: bytes);

    if (response.statusCode == 401 && usedToken != null && !endpoint.startsWith('/auth/login')) {
      if (await _refreshSession(usedToken)) response = await _send(method, endpoint, body: body, bytes: bytes);
    }
    return _read(response);
  }

  static Future<http.Response> _send(String method, String endpoint, {Map<String, dynamic>? body, Uint8List? bytes}) async {
    final request = http.Request(method, Uri.parse('${ApiConstants.baseUrl}$endpoint'));
    request.headers['Content-Type'] = bytes != null ? 'application/octet-stream' : 'application/json';
    if (Session.token != null) request.headers['Authorization'] = 'Bearer ${Session.token}';
    if (bytes != null) {
      request.bodyBytes = bytes;
    } else if (body != null) {
      request.body = jsonEncode(body);
    }

    try {
      final streamed = await request.send().timeout(bytes != null ? const Duration(minutes: 2) : ApiConstants.timeout);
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
      final response = await _send('POST', '/auth/refresh', body: {'refreshToken': refreshToken});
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
