import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'core/config.dart';
import 'core/constants/app_colors.dart';
import 'core/l10n.dart';
import 'core/network/socket_service.dart';
import 'core/session.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/common.dart';
import 'features/account/account_screen.dart';
import 'features/auth/auth_screens.dart';
import 'features/auth/mechanic_onboarding.dart';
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
    Lang.code.addListener(_onLanguageChanged);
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

  /// Screens read their texts when they build, so a new language needs every screen to build again.
  void _onLanguageChanged() {
    setState(() {});
    WidgetsBinding.instance.addPostFrameCallback((_) {
      void rebuild(Element element) {
        element.markNeedsBuild();
        element.visitChildren(rebuild);
      }

      if (mounted) (context as Element).visitChildren(rebuild);
    });
  }

  void _onSessionChanged() {
    final userId = Session.user.value?.id;
    if (userId != _userId) {
      _userId = userId;
      _navigatorKey.currentState?.popUntil((route) => route.isFirst);
      SocketService.disconnect();
      _connectedToken = null;
      Session.applyLanguage();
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
    Lang.code.removeListener(_onLanguageChanged);
    _lifecycle.dispose();
    _notifications?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final language = Lang.code.value;
    return MaterialApp(
      title: 'AutoAssist',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      navigatorKey: _navigatorKey,
      scaffoldMessengerKey: messengerKey,
      // Urdu is written from right to left
      builder: (context, child) => Directionality(
        textDirection: language == 'ur' ? TextDirection.rtl : TextDirection.ltr,
        child: child!,
      ),
      home: const _Root(),
    );
  }
}

/// Loads the settings, then shows the screens that fit the signed-in person.
class _Root extends StatefulWidget {
  const _Root();

  @override
  State<_Root> createState() => _RootState();
}

class _RootState extends State<_Root> {
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      await AppConfig.load();
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder(
      valueListenable: AppConfig.current,
      builder: (context, config, _) {
        if (config == null) {
          return _error == null
              ? const SplashScreen()
              : Scaffold(
                  body: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                      const Icon(Icons.cloud_off_rounded, size: 48, color: AppColors.textSecondary),
                      const SizedBox(height: 12),
                      Text(_error!, textAlign: TextAlign.center),
                      const SizedBox(height: 16),
                      FilledButton(onPressed: _load, child: Text(tr('Try again'))),
                    ]),
                  ),
                );
        }
        return ValueListenableBuilder(
          valueListenable: Session.user,
          builder: (context, user, _) {
            if (config.maintenanceMode && user?.role != 'ADMIN') {
              return Scaffold(
                body: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    const Icon(Icons.construction_rounded, size: 48, color: AppColors.warningText),
                    const SizedBox(height: 12),
                    Text(config.maintenanceMessage, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17)),
                    const SizedBox(height: 16),
                    FilledButton(onPressed: _load, child: Text(tr('Try again'))),
                  ]),
                ),
              );
            }
            if (user == null) return const WelcomeScreen();
            if (user.isMechanic) {
              return user.isApproved ? MechanicShell(key: ValueKey(user.id)) : MechanicOnboardingScreen(key: ValueKey(user.id));
            }
            if (user.isCustomer) return CustomerShell(key: ValueKey(user.id));
            return const AccountScreen(); // Staff work in the web portal
          },
        );
      },
    );
  }
}
