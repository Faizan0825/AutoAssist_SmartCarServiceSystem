import 'package:material_ui/material_ui.dart';
import '../../core/config.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/location.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import '../account/account_screen.dart';
import '../account/notifications_screen.dart';
import '../chat/chat_screen.dart';
import 'active_jobs_screen.dart';
import 'earnings_screen.dart';
import 'job_details_screen.dart';
import 'my_offers_screen.dart';

/// Where a notification leads for a mechanic: a booked job, a job with an offer, or a chat.
void openMechanicTarget(BuildContext context, AppNotification n) {
  final requestId = n.data['requestId'];
  final conversation = n.data['conversationId'];
  Widget? page;
  if (conversation is String) {
    page = ChatScreen(conversationId: conversation, title: n.title);
  } else if (requestId is String) {
    page = JobRouter(requestId: requestId);
  }
  if (page != null) Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page!));
}

class MechanicShell extends StatefulWidget {
  const MechanicShell({super.key});

  @override
  State<MechanicShell> createState() => _MechanicShellState();
}

class _MechanicShellState extends State<MechanicShell> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _tab, children: const [
        FindJobsScreen(),
        MyOffersScreen(),
        ActiveJobsScreen(),
        ConversationsScreen(),
        _MechanicAccount(),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.search_rounded), selectedIcon: const Icon(Icons.search_rounded), label: tr('Find jobs')),
          NavigationDestination(icon: const Icon(Icons.local_offer_outlined), selectedIcon: const Icon(Icons.local_offer_rounded), label: tr('My offers')),
          NavigationDestination(icon: const Icon(Icons.build_outlined), selectedIcon: const Icon(Icons.build_rounded), label: tr('Active jobs')),
          NavigationDestination(icon: const Icon(Icons.chat_bubble_outline_rounded), selectedIcon: const Icon(Icons.chat_bubble_rounded), label: tr('Messages')),
          NavigationDestination(icon: const Icon(Icons.person_outline_rounded), selectedIcon: const Icon(Icons.person_rounded), label: tr('Account')),
        ],
      ),
    );
  }
}

/// The account tab of a mechanic also holds the earnings.
class _MechanicAccount extends StatelessWidget {
  const _MechanicAccount();

  @override
  Widget build(BuildContext context) => Column(children: [
        const Expanded(child: AccountScreen()),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            child: OutlinedButton.icon(
              onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const EarningsScreen())),
              icon: const Icon(Icons.payments_outlined),
              label: Text(tr('My earnings')),
            ),
          ),
        ),
      ]);
}

class FindJobsScreen extends StatefulWidget {
  const FindJobsScreen({super.key});

  @override
  State<FindJobsScreen> createState() => _FindJobsScreenState();
}

class _FindJobsScreenState extends State<FindJobsScreen> with LiveReload {
  List<RepairRequest>? _jobs;
  List<Offer> _offers = [];
  String? _error;
  String _category = '';
  String _sort = 'newest';
  bool _toggling = false;

  @override
  bool reactsTo(LiveEvent event) => event.name != 'new_message' && event.name != 'mechanic_location' && event.name != 'messages_read';

  @override
  Future<void> reload() async {
    try {
      final results = await Future.wait([ApiClient.get('/requests?limit=50'), ApiClient.get('/bids/my'), Session.refreshProfile()]);
      if (!mounted) return;
      setState(() {
        _jobs = [for (final r in Json.from(results[0] as Map)['requests'] as List) RepairRequest.fromJson(Json.from(r as Map))];
        _offers = [for (final o in results[1] as List) Offer.fromJson(Json.from(o as Map))];
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _toggle(bool online) async {
    setState(() => _toggling = true);
    try {
      final point = online ? await currentPosition() : null;
      await ApiClient.patch('/auth/availability', {
        'isAvailable': online,
        if (point != null) 'coordinates': [point.longitude, point.latitude],
      });
      showMessage(online ? tr('You are online. New jobs appear here.') : tr('You are offline. Customers do not see you.'));
      await reload();
    } catch (e) {
      showMessage('$e');
    }
    if (mounted) setState(() => _toggling = false);
  }

  @override
  Widget build(BuildContext context) {
    final user = Session.user.value!;
    final config = AppConfig.value!;
    final open = (_jobs ?? const <RepairRequest>[]).where((r) => r.isOpen && !r.isExpired && r.mechanic == null).where((r) => _category.isEmpty || r.category == _category).toList()
      ..sort((a, b) => switch (_sort) {
            'price' => (b.price ?? 0).compareTo(a.price ?? 0),
            'nearest' => (a.distanceKm ?? 1e9).compareTo(b.distanceKm ?? 1e9),
            _ => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)),
          });
    final myOffer = {for (final o in _offers.where((o) => o.isPending)) o.requestId: o};
    return Scaffold(
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: EdgeInsets.zero, children: [
          GradientHeader(
            padding: const EdgeInsets.fromLTRB(20, 12, 12, 22),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(
                  child: Text(tr('Find jobs'), style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: -0.4)),
                ),
                const NotificationBell(openTarget: openMechanicTarget, color: Colors.white),
              ]),
              const SizedBox(height: 12),
              Row(children: [
                // Online switch on a glass pill
                Container(
                  padding: const EdgeInsetsDirectional.fromSTEB(12, 2, 4, 2),
                  decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(30)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    if (user.isAvailable) const LiveDot(color: Color(0xFF4ADE80)) else const Icon(Icons.circle, size: 10, color: AppColors.onDarkMuted),
                    const SizedBox(width: 4),
                    Text(user.isAvailable ? tr('Online') : tr('Offline'), style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white)),
                    Switch(
                      value: user.isAvailable,
                      activeThumbColor: Colors.white,
                      activeTrackColor: AppColors.accent,
                      onChanged: _toggling ? null : _toggle,
                    ),
                  ]),
                ),
                const SizedBox(width: 10),
                if (_jobs != null && user.isAvailable)
                  Flexible(
                    child: AnimatedSwitcher(
                      duration: const Duration(milliseconds: 300),
                      transitionBuilder: (child, animation) => ScaleTransition(scale: animation, child: child),
                      child: Text(
                        tr(open.length == 1 ? '{n} open job' : '{n} open jobs', {'n': open.length}),
                        key: ValueKey(open.length),
                        style: TextStyle(color: Colors.white.withValues(alpha: 0.9), fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
              ]),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_error != null) ErrorBanner(_error!, onRetry: reload),
          if (!user.isAvailable)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: StatusBanner(icon: Icons.wifi_off_rounded, title: tr('You are offline'), message: tr('Go online to see new jobs and send offers.'), warning: true),
            ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(children: [
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 8),
                child: ChoiceChip(label: Text(tr('All problems')), selected: _category.isEmpty, onSelected: (_) => setState(() => _category = '')),
              ),
              for (final c in config.categories)
                Padding(
                  padding: const EdgeInsetsDirectional.only(end: 8),
                  child: ChoiceChip(label: Text(categoryName(c.key)), selected: _category == c.key, onSelected: (_) => setState(() => _category = c.key)),
                ),
            ]),
          ),
          const SizedBox(height: 10),
          Row(children: [
            Text('${tr('Sort')}: ', style: const TextStyle(color: AppColors.textSecondary)),
            for (final (value, label) in [('newest', 'Newest'), ('nearest', 'Nearest'), ('price', 'Highest price')])
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 8),
                child: ChoiceChip(label: Text(tr(label)), selected: _sort == value, onSelected: (_) => setState(() => _sort = value)),
              ),
          ]),
          const SizedBox(height: 12),
          if (_jobs == null && _error == null) const Skeleton(),
          if (_jobs != null && open.isEmpty)
            EmptyState(
              icon: Icons.search_off_rounded,
              title: tr(user.isAvailable ? 'No open jobs right now' : 'You are offline'),
              message: tr('New jobs appear here automatically.'),
            ),
          for (final r in open)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: RequestCard(
                request: r,
                showCustomer: true,
                badges: [
                  if (r.isEmergency) Pill.bad(tr('Emergency')),
                  if (myOffer.containsKey(r.id)) Pill.good(tr('Offer sent')) else Pill.live(tr('New')),
                ],
                onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => JobDetailsScreen(requestId: r.id))).then((_) => reload()),
              ),
            ),
            ]),
          ),
        ]),
      ),
    );
  }
}
