import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'core/constants/app_strings.dart';
import 'core/network/socket_service.dart';
import 'core/session.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/common.dart';
import 'features/account/account_screen.dart';
import 'features/auth/presentation/screens/login_screen.dart';
import 'features/chat/chat_screen.dart';
import 'features/customer/customer_shell.dart';
import 'features/mechanic/mechanic_shell.dart';

class AutoAssistApp extends StatefulWidget {
  const AutoAssistApp({super.key});

  @override
  State<AutoAssistApp> createState() => _AutoAssistAppState();
}

class _AutoAssistAppState extends State<AutoAssistApp> {
  final _navigatorKey = GlobalKey<NavigatorState>();
  late final AppLifecycleListener _lifecycle;
  StreamSubscription<LiveEvent>? _notifications;
  String? _userId;
  String? _connectedToken;

  @override
  void initState() {
    super.initState();
    Session.user.addListener(_onSessionChanged);
    _onSessionChanged();

    // Phones cut the connection while the app is in the background
    _lifecycle = AppLifecycleListener(onResume: () {
      if (Session.user.value != null) SocketService.connect();
    });
    _notifications = SocketService.events.where((e) => e.name == 'notification').listen((event) {
      final data = event.data;
      if (data is! Map) return;
      final details = data['data'];
      final isOpenChat = details is Map &&
          details['conversationId'] != null &&
          details['conversationId'] == ChatScreen.openConversationId;
      if (!isOpenChat) showMessage('${data['title']}\n${data['body']}');
    });
  }

  void _onSessionChanged() {
    final userId = Session.user.value?.id;
    if (userId != _userId) {
      _userId = userId;
      _navigatorKey.currentState?.popUntil((route) => route.isFirst);
      SocketService.disconnect();
      _connectedToken = null;
    }
    // Also after a token renewal: with an expired token the server sends no live updates
    if (userId != null && Session.token != _connectedToken) {
      _connectedToken = Session.token;
      SocketService.connect();
    }
  }

  @override
  void dispose() {
    Session.user.removeListener(_onSessionChanged);
    _lifecycle.dispose();
    _notifications?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: AppStrings.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      navigatorKey: _navigatorKey,
      scaffoldMessengerKey: messengerKey,
      home: ValueListenableBuilder(
        valueListenable: Session.user,
        builder: (context, user, _) {
          if (user == null) return const LoginScreen();
          if (user.isMechanic) return MechanicShell(key: ValueKey(user.id));
          if (user.isCustomer) return CustomerShell(key: ValueKey(user.id));
          return const AccountScreen(); // Admins manage the platform in the web portal
        },
      ),
    );
  }
}
