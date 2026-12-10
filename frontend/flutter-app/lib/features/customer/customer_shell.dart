import 'package:latlong2/latlong.dart';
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
import '../parts/parts_screen.dart';
import 'diagnosis_screen.dart';
import 'garage_screen.dart';
import 'new_request_screen.dart';
import 'repair_history_screen.dart';
import 'request_screen.dart';

/// Where a notification leads for a customer.
void openCustomerTarget(BuildContext context, AppNotification n) {
  final requestId = n.data['requestId'];
  final conversation = n.data['conversationId'];
  Widget? page;
  if (conversation is String) {
    page = ChatScreen(conversationId: conversation, title: n.title);
  } else if (requestId is String) {
    page = RequestScreen(requestId: requestId);
  }
  if (page != null) Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page!));
}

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
      body: IndexedStack(index: _tab, children: [
        CustomerHome(onShowRequests: () => setState(() => _tab = 1)),
        const MyRequestsScreen(),
        const ConversationsScreen(),
        const AccountScreen(),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.home_outlined), selectedIcon: const Icon(Icons.home_rounded), label: tr('Home')),
          NavigationDestination(icon: const Icon(Icons.assignment_outlined), selectedIcon: const Icon(Icons.assignment_rounded), label: tr('My requests')),
          NavigationDestination(icon: const Icon(Icons.chat_bubble_outline_rounded), selectedIcon: const Icon(Icons.chat_bubble_rounded), label: tr('Messages')),
          NavigationDestination(icon: const Icon(Icons.person_outline_rounded), selectedIcon: const Icon(Icons.person_rounded), label: tr('Account')),
        ],
      ),
    );
  }
}

class CustomerHome extends StatefulWidget {
  final VoidCallback onShowRequests;
  const CustomerHome({super.key, required this.onShowRequests});

  @override
  State<CustomerHome> createState() => _CustomerHomeState();
}

class _CustomerHomeState extends State<CustomerHome> with LiveReload {
  List<Vehicle> _vehicles = [];
  List<RepairRequest> _active = [];
  String? _error;
  bool _loaded = false;

  @override
  Future<void> reload() async {
    try {
      final results = await Future.wait([ApiClient.get('/vehicles'), ApiClient.get('/requests?limit=50')]);
      if (!mounted) return;
      setState(() {
        _vehicles = [for (final v in results[0] as List) Vehicle.fromJson(Json.from(v as Map))];
        _active = [
          for (final r in (Json.from(results[1] as Map)['requests'] as List)) RepairRequest.fromJson(Json.from(r as Map)),
        ].where((r) => r.isActive).toList();
        _error = null;
        _loaded = true;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _changePlace() async {
    final areas = AppConfig.value!.areas.where((a) => a.zone.isEmpty).toList();
    final chosen = await showModalBottomSheet<({String label, LatLng point})?>(
      context: context,
      builder: (context) => SafeArea(
        child: ListView(shrinkWrap: true, children: [
          ListTile(
            leading: const Icon(Icons.my_location_rounded),
            title: Text(tr('Use my GPS')),
            onTap: () async {
              final point = await currentPosition();
              if (context.mounted) Navigator.pop(context, point == null ? null : (label: tr('My position'), point: point));
            },
          ),
          for (final area in areas) ListTile(leading: const Icon(Icons.location_city_rounded), title: Text(area.label), onTap: () => Navigator.pop(context, (label: area.label, point: LatLng(area.lat, area.lng)))),
        ]),
      ),
    );
    if (chosen != null) PlaceChoice.current.value = chosen;
  }

  void _start({String? category, bool emergency = false}) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => NewRequestScreen(category: category, emergency: emergency, vehicles: _vehicles)));
    reload();
  }

  @override
  Widget build(BuildContext context) {
    final user = Session.user.value!;
    final config = AppConfig.value!;
    final car = _vehicles.where((v) => v.isDefault).firstOrNull ?? _vehicles.firstOrNull;
    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 72,
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(tr('Hello, {name}', {'name': user.name.split(' ').first}), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          ValueListenableBuilder(
            valueListenable: PlaceChoice.current,
            builder: (context, place, _) => InkWell(
              onTap: _changePlace,
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.place_outlined, size: 16, color: AppColors.primary),
                const SizedBox(width: 2),
                Flexible(child: Text(place?.label ?? tr('Choose your location'), style: const TextStyle(fontSize: 13, color: AppColors.primary, fontWeight: FontWeight.w700))),
                const Icon(Icons.expand_more_rounded, size: 18, color: AppColors.primary),
              ]),
            ),
          ),
        ]),
        actions: [const NotificationBell(openTarget: openCustomerTarget)],
      ),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (!_loaded && _error == null) const Skeleton(count: 2),
          if (_loaded) ...[
            AppCard(
              onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const GarageScreen())).then((_) => reload()),
              child: Row(children: [
                const CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(Icons.directions_car_rounded, color: AppColors.primary)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(car?.name ?? tr('Add your car'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                    Text(car == null ? tr('Ask for repairs faster') : '${car.plate} · ${tr('My garage')}', style: const TextStyle(color: AppColors.textSecondary)),
                  ]),
                ),
                const Icon(Icons.chevron_right_rounded),
              ]),
            ),
            if (_active.isNotEmpty) ...[
              SectionTitle(_active.length == 1 ? 'Active request' : 'Active requests'),
              for (final r in _active.take(3))
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: RequestCard(
                    request: r,
                    badges: [requestStatusPill(r), if (r.isOpen && r.offersCount > 0) Pill.good(tr(r.offersCount == 1 ? '{n} offer' : '{n} offers', {'n': r.offersCount}))],
                    onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => RequestScreen(requestId: r.id))).then((_) => reload()),
                  ),
                ),
              if (_active.length > 3) TextButton(onPressed: widget.onShowRequests, child: Text(tr('Show all requests'))),
            ],
            const SizedBox(height: 16),
            InkWell(
              borderRadius: BorderRadius.circular(18),
              onTap: () => _start(emergency: true),
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: AppColors.dangerSoft, borderRadius: BorderRadius.circular(18), border: Border.all(color: AppColors.danger.withValues(alpha: 0.3))),
                child: Row(children: [
                  const Icon(Icons.emergency_rounded, color: AppColors.danger, size: 30),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(tr('Roadside emergency'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: AppColors.danger)),
                      Text(tr('Breakdown, flat tyre, dead battery or towing'), style: const TextStyle(color: AppColors.textSecondary)),
                    ]),
                  ),
                  const Icon(Icons.chevron_right_rounded, color: AppColors.danger),
                ]),
              ),
            ),
            const SizedBox(height: 10),
            AppCard(
              onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => DiagnosisScreen(vehicles: _vehicles))).then((_) => reload()),
              child: Row(children: [
                const CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(Icons.fact_check_outlined, color: AppColors.primary)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(tr('Check my car'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                    Text(tr('Find the likely problem before you book'), style: const TextStyle(color: AppColors.textSecondary)),
                  ]),
                ),
                const Icon(Icons.chevron_right_rounded),
              ]),
            ),
            const SizedBox(height: 10),
            AppCard(
              onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const RepairHistoryScreen())),
              child: Row(children: [
                const CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(Icons.history_rounded, color: AppColors.primary)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(tr('Repair history'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                    Text(tr('Past repairs and what they cost'), style: const TextStyle(color: AppColors.textSecondary)),
                  ]),
                ),
                const Icon(Icons.chevron_right_rounded),
              ]),
            ),
            const SizedBox(height: 10),
            AppCard(
              onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const PartsScreen())),
              child: Row(children: [
                const CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(Icons.settings_rounded, color: AppColors.primary)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(tr('Spare parts'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                    Text(tr('Buy and sell new and used parts'), style: const TextStyle(color: AppColors.textSecondary)),
                  ]),
                ),
                const Icon(Icons.chevron_right_rounded),
              ]),
            ),
            const SectionTitle('What needs repair?'),
            GridView.count(
              crossAxisCount: 3,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 1.05,
              children: [
                for (final c in config.categories.where((c) => !c.isEmergency))
                  InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => _start(category: c.key),
                    child: Container(
                      padding: const EdgeInsets.all(6),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppColors.border)),
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Icon(categoryIcon(c.key), color: AppColors.primary, size: 28),
                        const SizedBox(height: 6),
                        Text(categoryName(c.key), textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                      ]),
                    ),
                  ),
              ],
            ),
          ],
        ]),
      ),
      floatingActionButton: FloatingActionButton.extended(onPressed: () => _start(), icon: const Icon(Icons.add_rounded), label: Text(tr('New request'))),
    );
  }
}

class MyRequestsScreen extends StatefulWidget {
  const MyRequestsScreen({super.key});

  @override
  State<MyRequestsScreen> createState() => _MyRequestsScreenState();
}

class _MyRequestsScreenState extends State<MyRequestsScreen> with LiveReload {
  List<RepairRequest>? _requests;
  String? _error;
  bool _past = false;

  @override
  Future<void> reload() async {
    try {
      final data = Json.from(await ApiClient.get('/requests?limit=100') as Map);
      if (!mounted) return;
      setState(() {
        _requests = [for (final r in data['requests'] as List) RepairRequest.fromJson(Json.from(r as Map))];
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final shown = (_requests ?? const <RepairRequest>[]).where((r) => r.isActive != _past).toList();
    return Scaffold(
      appBar: AppBar(title: Text(tr('My requests'))),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          SegmentedButton<bool>(
            segments: [ButtonSegment(value: false, label: Text(tr('Active'))), ButtonSegment(value: true, label: Text(tr('Past')))],
            selected: {_past},
            onSelectionChanged: (s) => setState(() => _past = s.first),
          ),
          const SizedBox(height: 14),
          if (_error != null) ErrorBanner(_error!),
          if (_requests == null && _error == null) const Skeleton(),
          if (_requests != null && shown.isEmpty)
            EmptyState(icon: Icons.assignment_outlined, title: tr(_past ? 'Nothing here yet' : 'You have no active request'), message: _past ? '' : tr('Tap "New request" on the home screen.')),
          for (final r in shown)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: RequestCard(
                request: r,
                badges: [requestStatusPill(r), if (r.isOpen && !r.isExpired) Pill(tr(r.offersCount == 1 ? '{n} offer' : '{n} offers', {'n': r.offersCount}))],
                onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => RequestScreen(requestId: r.id))).then((_) => reload()),
              ),
            ),
        ]),
      ),
    );
  }
}
