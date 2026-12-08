import 'package:material_ui/material_ui.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_endpoints.dart';
import '../../core/network/socket_service.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import 'chat_screen.dart';

class ConversationsScreen extends StatefulWidget {
  const ConversationsScreen({super.key});

  @override
  State<ConversationsScreen> createState() => _ConversationsScreenState();
}

class _ConversationsScreenState extends State<ConversationsScreen> with LiveReload {
  List<ChatMessage>? _latest;
  String? _error;

  @override
  bool reactsTo(LiveEvent event) => const {'connected', 'notification', 'new_message'}.contains(event.name);

  @override
  Future<void> reload() async {
    try {
      final data = await ApiClient.get(ApiEndpoints.conversations);
      if (!mounted) return;
      setState(() {
        _latest = [for (final m in data) ChatMessage.fromJson(m)];
        _error = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final myId = Session.user.value?.id;
    return Scaffold(
      appBar: AppBar(title: const Text('Messages')),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(physics: const AlwaysScrollableScrollPhysics(), children: [
          if (_error != null) Padding(padding: const EdgeInsets.all(20), child: ErrorBanner(_error!)),
          if (_latest?.isEmpty ?? false)
            const EmptyState(
              icon: Icons.chat_bubble_outline_rounded,
              title: 'No messages yet',
              message: 'Start a chat from a request or an offer.',
            ),
          for (final message in _latest ?? <ChatMessage>[])
            () {
              final mine = message.senderId == myId;
              final name = mine ? message.receiverName : message.senderName;
              return ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
                leading: Avatar(name),
                title: Text(name, style: const TextStyle(fontWeight: FontWeight.w800)),
                subtitle: Text('${mine ? 'You: ' : ''}${message.text}', maxLines: 1, overflow: TextOverflow.ellipsis),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => ChatScreen(
                      conversationId: message.conversationId,
                      receiverId: mine ? message.receiverId : message.senderId,
                      receiverName: name,
                    ),
                  ),
                ).then((_) {
                  if (mounted) reload();
                }),
              );
            }(),
        ]),
      ),
    );
  }
}
