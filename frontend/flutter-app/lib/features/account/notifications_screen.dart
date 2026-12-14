import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/widgets/common.dart';
import '../chat/chat_screen.dart';

/// Opens the screen that a notification is about. Returns false when there is nothing to open.
typedef NotificationTarget = void Function(BuildContext context, AppNotification notification);

class NotificationsScreen extends StatefulWidget {
  final NotificationTarget openTarget;
  const NotificationsScreen({super.key, required this.openTarget});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> with LiveReload {
  List<AppNotification>? _items;
  String? _error;

  @override
  bool reactsTo(LiveEvent event) => event.name == 'notification' || event.name == 'connected';

  @override
  Future<void> reload() async {
    try {
      final data = await ApiClient.get('/notifications') as List;
      if (!mounted) return;
      setState(() {
        _items = [for (final n in data) AppNotification.fromJson(Json.from(n as Map))];
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _readAll() async {
    try {
      await ApiClient.patch('/notifications/read-all');
      await reload();
    } catch (e) {
      showMessage('$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final unread = _items?.where((n) => !n.isRead).length ?? 0;
    return Scaffold(
      appBar: AppBar(
        title: Text(tr('Notifications')),
        actions: [if (unread > 0) TextButton(onPressed: _readAll, child: Text(tr('Mark all read')))],
      ),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (_items == null && _error == null) const Skeleton(),
          if (_items != null && _items!.isEmpty) EmptyState(icon: Icons.notifications_none_rounded, title: tr('No notifications yet')),
          for (final n in _items ?? const <AppNotification>[])
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                highlighted: !n.isRead,
                onTap: () async {
                  if (!n.isRead) ApiClient.patch('/notifications/${n.id}/read').then((_) => reload()).catchError((Object _) => null);
                  widget.openTarget(context, n);
                },
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(n.title, style: const TextStyle(fontWeight: FontWeight.w800)),
                  const SizedBox(height: 2),
                  Text(n.body),
                  if (n.at != null) Text(timeAgo(n.at!), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                ]),
              ),
            ),
        ]),
      ),
    );
  }
}

/// A small bell with the number of unread notifications.
class NotificationBell extends StatefulWidget {
  final NotificationTarget openTarget;

  /// White on the blue header.
  final Color? color;
  const NotificationBell({super.key, required this.openTarget, this.color});

  @override
  State<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends State<NotificationBell> with LiveReload {
  int _unread = 0;

  @override
  bool reactsTo(LiveEvent event) => event.name == 'notification' || event.name == 'connected';

  @override
  Future<void> reload() async {
    try {
      final data = await ApiClient.get('/notifications/unread-count');
      if (mounted) setState(() => _unread = (data is Map ? data['count'] : data) as int? ?? 0);
    } catch (_) {
      // The bell is not important enough to show an error
    }
  }

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: tr('Notifications'),
        onPressed: () async {
          await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => NotificationsScreen(openTarget: widget.openTarget)));
          reload();
        },
        color: widget.color,
        icon: Badge(
          isLabelVisible: _unread > 0,
          backgroundColor: AppColors.accent,
          label: Text('$_unread'),
          child: const Icon(Icons.notifications_none_rounded),
        ),
      );
}

/// The chat that a notification leads to, when it has one.
Widget? chatFor(AppNotification n, String title) {
  final id = n.data['conversationId'];
  return id is String ? ChatScreen(conversationId: id, title: title) : null;
}
