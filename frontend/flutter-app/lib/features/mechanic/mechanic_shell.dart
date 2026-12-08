import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/constants/repair_options.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_endpoints.dart';
import '../../core/network/socket_service.dart';
import '../../core/widgets/common.dart';
import '../account/account_screen.dart';
import '../chat/conversations_screen.dart';
import 'job_screen.dart';

/// The mechanic's side of the app.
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
        _JobsTab(),
        _OffersTab(),
        ConversationsScreen(),
        AccountScreen(),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (index) => setState(() => _tab = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.search_rounded), label: 'Find jobs'),
          NavigationDestination(icon: Icon(Icons.local_offer_outlined), label: 'My offers'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline_rounded), label: 'Messages'),
          NavigationDestination(icon: Icon(Icons.person_outline_rounded), label: 'Account'),
        ],
      ),
    );
  }
}

void _openJob(BuildContext context, String requestId) =>
    Navigator.push(context, MaterialPageRoute(builder: (_) => JobScreen(requestId: requestId)));

class _JobsTab extends StatefulWidget {
  const _JobsTab();

  @override
  State<_JobsTab> createState() => _JobsTabState();
}

class _JobsTabState extends State<_JobsTab> with LiveReload {
  List<RepairRequest>? _requests;
  Set<String> _offered = {};
  String? _error;
  bool _waitingForApproval = false;
  String? _category;
  bool _highestPrice = false;
  Timer? _expiryCheck;

  @override
  void initState() {
    super.initState();
    // Hides jobs whose time for offers has run out
    _expiryCheck = Timer.periodic(const Duration(seconds: 20), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _expiryCheck?.cancel();
    super.dispose();
  }

  @override
  Future<void> reload() async {
    try {
      final list = await ApiClient.get('${ApiEndpoints.requests}?limit=50');
      final bids = await ApiClient.get(ApiEndpoints.myBids);
      if (!mounted) return;
      setState(() {
        _requests = [for (final r in list['requests']) RepairRequest.fromJson(r)];
        _offered = {
          for (final o in [for (final b in bids) Offer.fromJson(b)])
            if (o.status != 'REJECTED') o.requestId
        };
        _error = null;
        _waitingForApproval = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _waitingForApproval = e.statusCode == 403;
        _error = _waitingForApproval ? null : e.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final open = (_requests ?? []).where((r) => r.isOpen && !r.isExpired).toList();
    final mine = (_requests ?? []).where((r) => r.isActive && !r.isOpen).toList();
    final jobs = open.where((r) => _category == null || r.category == _category).toList();
    if (_highestPrice) jobs.sort((a, b) => (b.price ?? 0).compareTo(a.price ?? 0));

    return Scaffold(
      appBar: AppBar(
        title: const Text('Find jobs'),
        actions: [
          TextButton.icon(
            onPressed: () => setState(() => _highestPrice = !_highestPrice),
            icon: const Icon(Icons.swap_vert_rounded, size: 18),
            label: Text(_highestPrice ? 'Highest price first' : 'Newest first'),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: Column(children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
          child: Row(children: [
            for (final (value, label) in [
              (null, 'All'),
              for (final c in repairCategories) (c.value, c.label),
            ])
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text(label),
                  selected: _category == value,
                  onSelected: (_) => setState(() => _category = value),
                ),
              ),
          ]),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              children: [
                if (_error != null) ErrorBanner(_error!),
                if (_waitingForApproval)
                  const EmptyState(
                    icon: Icons.verified_user_outlined,
                    title: 'Your account is being checked',
                    message: 'You will see jobs here after an admin approves you. '
                        'Complete your profile under Account while you wait.',
                  )
                else if (_requests == null && _error == null)
                  const LinearProgressIndicator(),
                if (mine.isNotEmpty) ...[
                  const Text('Your current jobs', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 10),
                  for (final job in mine) _card(job, requestStatusPill(job)),
                  const SectionTitle('New jobs'),
                ],
                if (_requests != null && jobs.isEmpty)
                  EmptyState(
                    icon: Icons.search_off_rounded,
                    title: open.isEmpty ? 'No open jobs right now' : 'No jobs of this type',
                    message: open.isEmpty ? 'New jobs appear here by themselves.' : 'Tap "All" to see the other jobs.',
                  ),
                for (final job in jobs)
                  _card(job, _offered.contains(job.id) ? const Pill('Offer sent') : const SizedBox.shrink()),
              ],
            ),
          ),
        ),
      ]),
    );
  }

  Widget _card(RepairRequest job, Widget badge) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: RequestCard(
            request: job, showCustomer: true, badges: [badge], onTap: () => _openJob(context, job.id)),
      );
}

class _OffersTab extends StatefulWidget {
  const _OffersTab();

  @override
  State<_OffersTab> createState() => _OffersTabState();
}

class _OffersTabState extends State<_OffersTab> with LiveReload {
  List<Offer>? _offers;
  String? _error;

  @override
  Future<void> reload() async {
    try {
      final bids = await ApiClient.get(ApiEndpoints.myBids);
      if (!mounted) return;
      setState(() {
        _offers = [for (final b in bids) Offer.fromJson(b)];
        _error = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My offers')),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
          children: [
            if (_error != null) ErrorBanner(_error!),
            if (_offers == null && _error == null) const LinearProgressIndicator(),
            if (_offers?.isEmpty ?? false)
              const EmptyState(
                icon: Icons.local_offer_outlined,
                title: 'No offers yet',
                message: 'Open a job and send your price.',
              ),
            for (final offer in _offers ?? <Offer>[])
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: AppCard(
                  onTap: offer.requestId.isEmpty ? null : () => _openJob(context, offer.requestId),
                  child: Row(children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(offer.request?.carName ?? 'Car', style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text('${categoryLabel(offer.request?.category ?? '')}: ${offer.request?.description ?? ''}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: AppColors.textSecondary)),
                        const SizedBox(height: 4),
                        Text('Your offer: ${rupees(offer.total)}',
                            style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primary)),
                      ]),
                    ),
                    const SizedBox(width: 10),
                    switch (offer.status) {
                      'ACCEPTED' when offer.request?.status == 'COMPLETED' => const Pill('Finished'),
                      'ACCEPTED' => const Pill.good('You got the job'),
                      'REJECTED' => const Pill('Not chosen'),
                      _ when offer.request?.status == 'CANCELLED' => const Pill('Cancelled'),
                      _ => const Pill.warning('Waiting for customer'),
                    },
                  ]),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
