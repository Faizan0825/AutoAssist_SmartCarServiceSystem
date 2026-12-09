import 'dart:async';
import 'package:flutter/widgets.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../constants/api_constants.dart';
import '../session.dart';

class LiveEvent {
  final String name;
  final dynamic data;
  const LiveEvent(this.name, [this.data]);
}

/// One live connection for the whole app: new jobs, offers, job progress, position and chat.
class SocketService {
  static const _eventNames = [
    'notification',
    'new_bidding_request',
    'request_updated',
    'bid_received',
    'bid_updated',
    'bid_accepted',
    'mechanic_location',
    'new_message',
    'messages_read',
  ];

  static final _events = StreamController<LiveEvent>.broadcast();
  static final _rooms = <(String, String)>{};
  static io.Socket? _socket;

  static Stream<LiveEvent> get events => _events.stream;

  static void connect() {
    _socket?.dispose();
    final socket = io.io(
      ApiConstants.serverUrl,
      io.OptionBuilder()
          .setTransports(['websocket'])
          .enableForceNew()
          .disableAutoConnect()
          .setAuth({'token': Session.token})
          .build(),
    );
    _socket = socket;

    socket.onConnect((_) {
      for (final (event, id) in _rooms) {
        socket.emit(event, id);
      }
      // Screens reload, which also picks up anything missed while offline
      _events.add(const LiveEvent('connected'));
    });
    socket.onReconnectAttempt((_) => socket.auth = {'token': Session.token});
    for (final name in _eventNames) {
      socket.on(name, (data) => _events.add(LiveEvent(name, data)));
    }
    socket.connect();
  }

  static void disconnect() {
    _socket?.dispose();
    _socket = null;
    _rooms.clear();
  }

  static void joinRequest(String requestId) => _join('join_request', requestId);
  static void joinChat(String conversationId) => _join('join_chat', conversationId);

  static void _join(String event, String id) {
    if (_rooms.add((event, id)) && (_socket?.connected ?? false)) _socket!.emit(event, id);
  }
}

/// Loads a screen's data when it opens and again whenever something changes on the server.
mixin LiveReload<T extends StatefulWidget> on State<T> {
  StreamSubscription<LiveEvent>? _subscription;
  Timer? _delay;

  Future<void> reload();

  /// Chat messages and positions are handled by the screens that show them.
  bool reactsTo(LiveEvent event) => event.name != 'new_message' && event.name != 'mechanic_location';

  @override
  void initState() {
    super.initState();
    reload();
    _subscription = SocketService.events.where(reactsTo).listen((_) {
      // One change can arrive as several events
      _delay?.cancel();
      _delay = Timer(const Duration(milliseconds: 250), () {
        if (mounted) reload();
      });
    });
  }

  @override
  void dispose() {
    _subscription?.cancel();
    _delay?.cancel();
    super.dispose();
  }
}
