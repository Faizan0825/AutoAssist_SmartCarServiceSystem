import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/constants/repair_options.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_endpoints.dart';
import '../../core/network/socket_service.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import '../account/account_screen.dart';
import '../chat/conversations_screen.dart';
import 'new_request_screen.dart';
import 'request_screen.dart';

/// The customer's side of the app.
class CustomerShell extends StatefulWidget {
  const CustomerShell({super.key});

  @override
  State<CustomerShell> createState() => _CustomerShellState();
}

class _CustomerShellState extends State<CustomerShell> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _tab, children: const [
        _HomeTab(),
        _HistoryTab(),
        ConversationsScreen(),
        AccountScreen(),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (index) => setState(() => _tab = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_rounded), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.receipt_long_rounded), label: 'My requests'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline_rounded), label: 'Messages'),
          NavigationDestination(icon: Icon(Icons.person_outline_rounded), label: 'Account'),
        ],
      ),
    );
  }
}

/// Loads the customer's requests for both tabs.
mixin _RequestList<T extends StatefulWidget> on State<T>, LiveReload<T> {
  List<RepairRequest>? requests;
  String? error;

  @override
  Future<void> reload() async {
    try {
      final data = await ApiClient.get('${ApiEndpoints.requests}?limit=50');
      if (!mounted) return;
      setState(() {
        requests = [for (final r in data['requests']) RepairRequest.fromJson(r)];
        error = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => error = e.message);
    }
  }

  void openRequest(String id) =>
      Navigator.push(context, MaterialPageRoute(builder: (_) => RequestScreen(requestId: id))).then((_) {
        if (mounted) reload();
      });

  Widget requestCard(RepairRequest request) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: RequestCard(
          request: request,
          badges: [requestStatusPill(request)],
          onTap: () => openRequest(request.id),
        ),
      );
}

class _HomeTab extends StatefulWidget {
  const _HomeTab();

  @override
  State<_HomeTab> createState() => _HomeTabState();
}

class _HomeTabState extends State<_HomeTab> with LiveReload, _RequestList {
  Future<void> _start(RepairCategory category) async {
    final created = await Navigator.push<String>(
      context,
      MaterialPageRoute(fullscreenDialog: true, builder: (_) => NewRequestScreen(category: category)),
    );
    if (created != null && mounted) openRequest(created);
  }

  @override
  Widget build(BuildContext context) {
    final active = (requests ?? []).where((r) => r.isActive).toList();
    final firstName = (Session.user.value?.name ?? '').split(' ').first;

    return SafeArea(
      child: RefreshIndicator(
        onRefresh: reload,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(20),
          children: [
            Text('Hello $firstName', style: const TextStyle(fontSize: 15, color: AppColors.textSecondary)),
            if (active.isNotEmpty) ...[
              const SizedBox(height: 4),
              const Text('Your current repairs', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
              const SizedBox(height: 10),
              for (final request in active) requestCard(request),
              const SizedBox(height: 12),
            ],
            const Text("What's wrong with your car?", style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
            const SizedBox(height: 4),
            const Text('Tap the problem to get help.', style: TextStyle(color: AppColors.textSecondary)),
            const SizedBox(height: 16),
            if (error != null) ErrorBanner(error!),
            for (var i = 0; i < repairCategories.length - 1; i += 2)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: IntrinsicHeight(
                  child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Expanded(child: _tile(repairCategories[i])),
                    const SizedBox(width: 12),
                    Expanded(child: _tile(repairCategories[i + 1])),
                  ]),
                ),
              ),
            AppCard(
              onTap: () => _start(otherProblem),
              child: Row(children: [
                Icon(otherProblem.icon, size: 30, color: AppColors.primary),
                const SizedBox(width: 14),
                const Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text("I'm not sure / other problem", style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                    Text('Describe it and mechanics will help',
                        style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                  ]),
                ),
              ]),
            ),
            if (requests != null && active.isEmpty) ...[
              const SectionTitle('How it works'),
              const _HowItWorks(),
            ],
          ],
        ),
      ),
    );
  }

  Widget _tile(RepairCategory category) => AppCard(
        onTap: () => _start(category),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(category.icon, size: 30, color: AppColors.primary),
          const SizedBox(height: 10),
          Text(category.label, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          const SizedBox(height: 2),
          Text(category.symptoms.take(2).join(', '),
              style: const TextStyle(fontSize: 13, color: AppColors.textSecondary)),
        ]),
      );
}

class _HowItWorks extends StatelessWidget {
  const _HowItWorks();

  @override
  Widget build(BuildContext context) {
    const steps = [
      'Tell us the problem and the price you want to pay',
      'Mechanics send you their offers',
      'Choose one and the mechanic comes to you',
    ];
    return Column(children: [
      for (final (index, text) in steps.indexed)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(children: [
            CircleAvatar(
              radius: 15,
              backgroundColor: AppColors.primarySoft,
              child: Text('${index + 1}',
                  style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primaryText)),
            ),
            const SizedBox(width: 12),
            Expanded(child: Text(text)),
          ]),
        ),
    ]);
  }
}

class _HistoryTab extends StatefulWidget {
  const _HistoryTab();

  @override
  State<_HistoryTab> createState() => _HistoryTabState();
}

class _HistoryTabState extends State<_HistoryTab> with LiveReload, _RequestList {
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My requests')),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
          children: [
            if (error != null) ErrorBanner(error!),
            if (requests == null && error == null) const LinearProgressIndicator(),
            if (requests?.isEmpty ?? false)
              const EmptyState(
                icon: Icons.receipt_long_rounded,
                title: 'No requests yet',
                message: 'Your repair requests will be listed here.',
              ),
            for (final request in requests ?? <RepairRequest>[]) requestCard(request),
          ],
        ),
      ),
    );
  }
}
