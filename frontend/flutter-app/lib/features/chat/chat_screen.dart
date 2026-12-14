import 'dart:async';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';

class ChatScreen extends StatefulWidget {
  final String conversationId;
  final String title;
  const ChatScreen({super.key, required this.conversationId, required this.title});

  /// The conversation on screen, so that its messages don't also pop up as notifications.
  static String? openConversationId;

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final _text = TextEditingController();
  final _scroll = ScrollController();
  StreamSubscription<LiveEvent>? _live;
  List<ChatMessage> _messages = [];
  Json? _info;
  String? _error;
  bool _loaded = false;
  bool _sending = false;

  String get _me => Session.id;
  bool get _canWrite => _info?['canWrite'] == true;
  bool get _isBooked => _info?['isBooked'] == true;
  bool get _blocked => _info?['isBlockedByMe'] == true;

  @override
  void initState() {
    super.initState();
    ChatScreen.openConversationId = widget.conversationId;
    SocketService.joinChat(widget.conversationId);
    _load();
    _live = SocketService.events.where((e) => const {'new_message', 'messages_read', 'connected'}.contains(e.name)).listen((event) {
      final data = event.data;
      if (event.name == 'connected' || (data is Map && data['conversationId'] == widget.conversationId)) _load();
    });
  }

  @override
  void dispose() {
    if (ChatScreen.openConversationId == widget.conversationId) ChatScreen.openConversationId = null;
    _live?.cancel();
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  // Loading the messages also marks them as read
  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ApiClient.get('/chat/${widget.conversationId}'),
        ApiClient.get('/chat/${widget.conversationId}/info'),
      ]);
      final list = [for (final m in results[0] as List) ChatMessage.fromJson(Json.from(m as Map))];
      if (!mounted) return;
      final grew = list.length != _messages.length;
      setState(() {
        _messages = list;
        _info = Json.from(results[1] as Map);
        _error = null;
        _loaded = true;
      });
      if (grew) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = '$e';
          _loaded = true;
        });
      }
    }
  }

  Future<void> _send({Map<String, dynamic> extra = const {}}) async {
    final text = _text.text.trim();
    if (text.isEmpty && extra.isEmpty) return;
    setState(() => _sending = true);
    try {
      await ApiClient.post('/chat', {'conversationId': widget.conversationId, 'text': text, ...extra});
      _text.clear();
      await _load();
    } catch (e) {
      if (mounted) showMessage('$e');
    }
    if (mounted) setState(() => _sending = false);
  }

  Future<void> _sendPhoto() async {
    final photos = await pickPhotos(context, max: 1);
    if (photos.isEmpty) return;
    setState(() => _sending = true);
    try {
      await _send(extra: {'fileId': await ApiClient.upload('CHAT', photos.first)});
    } catch (e) {
      if (mounted) showMessage('$e');
    }
    if (mounted) setState(() => _sending = false);
  }

  Future<void> _report() async {
    final other = _info?['other'];
    final request = _info?['request'];
    if (other is! Map || request is! Map) return;
    final text = await askText(context, title: tr('Report this person'), label: tr('What is wrong?'), action: tr('Send to support'), minLength: 5, maxLength: 2000);
    if (text == null) return;
    try {
      await ApiClient.post('/complaints', {
        'subject': tr('Report about a chat'),
        'category': 'BEHAVIOR',
        'description': text,
        'requestId': idOf(request),
        'aboutUserId': idOf(other),
      });
      showMessage(tr('Thank you. Our support team will look at this.'));
    } catch (e) {
      showMessage('$e');
    }
  }

  Future<void> _block() async {
    final other = _info?['other'];
    if (other is! Map) return;
    if (!_blocked) {
      final yes = await confirmAction(context,
          title: tr('Block {name}?', {'name': '${other['name']}'}),
          message: tr('You will no longer get messages or offers from each other.'),
          action: tr('Block'));
      if (!yes) return;
    }
    try {
      await (_blocked ? ApiClient.delete('/auth/blocks/${idOf(other)}') : ApiClient.put('/auth/blocks/${idOf(other)}'));
      await _load();
    } catch (e) {
      showMessage('$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final request = _info?['request'];
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(widget.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          if (request is Map) Text('${request['carModelName'] ?? ''}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
        ]),
        actions: [
          if (_info != null)
            PopupMenuButton<String>(
              onSelected: (value) => value == 'report' ? _report() : _block(),
              itemBuilder: (_) => [
                PopupMenuItem(value: 'report', child: Text(tr('Report'))),
                PopupMenuItem(value: 'block', child: Text(_blocked ? tr('Unblock') : tr('Block'))),
              ],
            ),
        ],
      ),
      body: Column(children: [
        if (_error != null) Padding(padding: const EdgeInsets.all(12), child: ErrorBanner(_error!)),
        Expanded(
          child: !_loaded
              ? const Padding(padding: EdgeInsets.all(16), child: Skeleton(count: 4, height: 52))
              : _messages.isEmpty
                  ? EmptyState(icon: Icons.chat_bubble_outline_rounded, title: tr('No messages yet'), message: tr('Phone numbers and email addresses are hidden until the booking.'))
                  : ListView.builder(
                      controller: _scroll,
                      padding: const EdgeInsets.all(16),
                      itemCount: _messages.length,
                      itemBuilder: (context, i) => _Bubble(message: _messages[i], mine: _messages[i].senderId == _me),
                    ),
        ),
        if (_info != null && !_canWrite)
          Padding(padding: const EdgeInsets.all(16), child: Text(tr('You can no longer write in this conversation.'), style: const TextStyle(color: AppColors.textSecondary)))
        else if (_info != null)
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
              child: Row(children: [
                if (_isBooked) IconButton(tooltip: tr('Send a photo'), onPressed: _sending ? null : _sendPhoto, icon: const Icon(Icons.photo_camera_rounded)),
                Expanded(
                  child: TextField(
                    controller: _text,
                    minLines: 1,
                    maxLines: 4,
                    maxLength: 2000,
                    textInputAction: TextInputAction.send,
                    onSubmitted: (_) => _send(),
                    decoration: InputDecoration(hintText: tr('Write a message'), counterText: ''),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filled(tooltip: tr('Send'), onPressed: _sending ? null : _send, icon: const Icon(Icons.send_rounded)),
              ]),
            ),
          ),
      ]),
    );
  }
}

class _Bubble extends StatelessWidget {
  final ChatMessage message;
  final bool mine;
  const _Bubble({required this.message, required this.mine});

  @override
  Widget build(BuildContext context) {
    final position = message.position;
    return Align(
      alignment: mine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
      child: Container(
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.78),
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          gradient: mine ? AppColors.brandGradient : null,
          color: mine ? null : Colors.white,
          // A small corner on the sender's side, like most chat apps
          borderRadius: BorderRadiusDirectional.only(
            topStart: const Radius.circular(18),
            topEnd: const Radius.circular(18),
            bottomStart: Radius.circular(mine ? 18 : 4),
            bottomEnd: Radius.circular(mine ? 4 : 18),
          ),
          boxShadow: mine ? null : AppColors.cardShadow,
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (message.fileId != null) ...[PrivateImage(message.fileId!, size: 180), const SizedBox(height: 6)],
          if (position != null)
            GestureDetector(
              onTap: () => openDirections('${position.$1},${position.$2}'),
              child: Text(tr('Open the shared position'), style: TextStyle(decoration: TextDecoration.underline, color: mine ? Colors.white : AppColors.primary)),
            ),
          if (message.text.isNotEmpty) Text(message.text, style: TextStyle(color: mine ? Colors.white : AppColors.textPrimary)),
          const SizedBox(height: 2),
          Row(mainAxisSize: MainAxisSize.min, children: [
            Text(message.sentAt == null ? '' : dateTime(message.sentAt!), style: TextStyle(fontSize: 11, color: mine ? const Color(0xFFDBEAFE) : AppColors.textSecondary)),
            if (mine) ...[
              const SizedBox(width: 4),
              Icon(message.isRead ? Icons.done_all_rounded : Icons.done_rounded, size: 15, color: message.isRead ? AppColors.accent : const Color(0xFFDBEAFE)),
            ],
          ]),
        ]),
      ),
    );
  }
}

class ConversationsScreen extends StatefulWidget {
  const ConversationsScreen({super.key});

  @override
  State<ConversationsScreen> createState() => _ConversationsScreenState();
}

class _ConversationsScreenState extends State<ConversationsScreen> with LiveReload {
  List<ChatMessage>? _items;
  String? _error;

  @override
  bool reactsTo(LiveEvent event) => const {'new_message', 'messages_read', 'connected'}.contains(event.name);

  @override
  Future<void> reload() async {
    try {
      final data = await ApiClient.get('/chat/conversations') as List;
      if (!mounted) return;
      setState(() {
        _items = [for (final m in data) ChatMessage.fromJson(Json.from(m as Map))];
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('Messages'))),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (_items == null && _error == null) const Skeleton(),
          if (_items != null && _items!.isEmpty)
            EmptyState(icon: Icons.chat_bubble_outline_rounded, title: tr('No messages yet'), message: tr('A chat opens when a mechanic sends an offer.')),
          for (final c in _items ?? const <ChatMessage>[])
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                onTap: () async {
                  final name = c.senderId == Session.id ? c.receiverName : c.senderName;
                  await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => ChatScreen(conversationId: c.conversationId, title: name)));
                  reload();
                },
                child: Row(children: [
                  Avatar(c.senderId == Session.id ? c.receiverName : c.senderName),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text(c.senderId == Session.id ? c.receiverName : c.senderName, style: const TextStyle(fontWeight: FontWeight.w800))),
                        if (c.sentAt != null) Text(timeAgo(c.sentAt!), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                      ]),
                      Text('${c.request?['carModelName'] ?? ''}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                      Text(c.text.isEmpty ? tr('Attachment') : c.text, maxLines: 1, overflow: TextOverflow.ellipsis),
                    ]),
                  ),
                  if (c.unread > 0)
                    Container(
                      margin: const EdgeInsetsDirectional.only(start: 8),
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(color: AppColors.primary, borderRadius: BorderRadius.circular(12)),
                      child: Text('${c.unread}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 12)),
                    ),
                ]),
              ),
            ),
        ]),
      ),
    );
  }
}

/// Used by the maps: kept here so that chat positions and job positions share one type.
LatLng toLatLng((double, double) position) => LatLng(position.$2, position.$1);
