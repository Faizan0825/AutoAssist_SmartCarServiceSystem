import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_endpoints.dart';
import '../../core/network/socket_service.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';

class ChatScreen extends StatefulWidget {
  final String conversationId;
  final String receiverId;
  final String receiverName;

  const ChatScreen({super.key, required this.conversationId, required this.receiverId, required this.receiverName});

  /// The chat on screen right now, so that its messages don't also pop up as notifications.
  static String? openConversationId;

  /// Each customer and mechanic pair has its own chat for a request, as in the web portal.
  static void open(BuildContext context,
          {required String requestId, required String mechanicId, required AppUser other}) =>
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => ChatScreen(
            conversationId: 'req_${requestId}_$mechanicId',
            receiverId: other.id,
            receiverName: other.name,
          ),
        ),
      );

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> with LiveReload {
  final _text = TextEditingController();
  List<ChatMessage> _messages = [];
  String? _error;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    ChatScreen.openConversationId = widget.conversationId;
    SocketService.joinChat(widget.conversationId);
  }

  @override
  void dispose() {
    ChatScreen.openConversationId = null;
    _text.dispose();
    super.dispose();
  }

  @override
  bool reactsTo(LiveEvent event) => const {'connected', 'notification', 'new_message'}.contains(event.name);

  @override
  Future<void> reload() async {
    try {
      final data = await ApiClient.get('${ApiEndpoints.chat}/${widget.conversationId}');
      if (!mounted) return;
      setState(() {
        _messages = [for (final m in data) ChatMessage.fromJson(m)];
        _error = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _send() async {
    final text = _text.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      final sent = await ApiClient.post(ApiEndpoints.chat, {
        'conversationId': widget.conversationId,
        'receiverId': widget.receiverId,
        'text': text,
      });
      SocketService.sendMessage(widget.conversationId, sent as Map<String, dynamic>);
      _text.clear();
      await reload();
    } on ApiException catch (e) {
      showMessage(e.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final myId = Session.user.value?.id;
    return Scaffold(
      appBar: AppBar(title: Text(widget.receiverName)),
      body: SafeArea(
        child: Column(children: [
          if (_error != null) Padding(padding: const EdgeInsets.all(16), child: ErrorBanner(_error!)),
          Expanded(
            child: ListView.builder(
              reverse: true, // keeps the newest message in view
              padding: const EdgeInsets.all(16),
              itemCount: _messages.length,
              itemBuilder: (context, index) {
                final message = _messages[_messages.length - 1 - index];
                final mine = message.senderId == myId;
                return Align(
                  alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                  child: Container(
                    constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.75),
                    margin: const EdgeInsets.only(top: 8),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: mine ? AppColors.primary : Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: mine ? null : Border.all(color: AppColors.border),
                    ),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                      Text(message.text, style: TextStyle(color: mine ? Colors.white : AppColors.textPrimary)),
                      if (message.sentAt != null)
                        Text(
                          TimeOfDay.fromDateTime(message.sentAt!).format(context),
                          style: TextStyle(fontSize: 11, color: mine ? Colors.white70 : AppColors.textSecondary),
                        ),
                    ]),
                  ),
                );
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _text,
                  minLines: 1,
                  maxLines: 4,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(hintText: 'Message'),
                ),
              ),
              const SizedBox(width: 10),
              IconButton.filled(
                tooltip: 'Send',
                padding: const EdgeInsets.all(14),
                onPressed: _sending ? null : _send,
                icon: const Icon(Icons.send_rounded),
              ),
            ]),
          ),
        ]),
      ),
    );
  }
}
