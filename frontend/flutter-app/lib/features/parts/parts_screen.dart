import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import 'part_screen.dart';
import 'sell_part_screen.dart';

const partCategories = ['Engine', 'Brakes', 'Electrical', 'Body', 'Suspension', 'Exhaust', 'Cooling', 'Other'];

String conditionLabel(String condition) => tr(switch (condition) {
      'NEW' => 'New part',
      'USED' => 'Used',
      _ => 'Refurbished',
    });

class Part {
  final String id;
  final String sellerId;
  final String seller;
  final String title;
  final String description;
  final String category;
  final String condition;
  final String partNumber;
  final num price;
  final bool available;
  final List<String> makes;
  final List<String> models;
  final List<String> photos;

  Part.fromJson(Json json)
      : id = '${json['_id']}',
        sellerId = json['sellerId'] is Map ? '${(json['sellerId'] as Map)['_id']}' : '${json['sellerId']}',
        seller = json['sellerId'] is Map ? '${(json['sellerId'] as Map)['name'] ?? ''}' : '',
        title = '${json['title'] ?? ''}',
        description = '${json['description'] ?? ''}',
        category = '${json['category'] ?? ''}',
        condition = '${json['condition'] ?? 'USED'}',
        partNumber = '${json['partNumber'] ?? ''}',
        price = json['price'] as num? ?? 0,
        available = json['isAvailable'] != false,
        makes = [for (final m in json['compatibleMakes'] as List? ?? const []) '$m'],
        models = [for (final m in json['compatibleModels'] as List? ?? const []) '$m'],
        photos = [for (final p in json['photos'] as List? ?? const []) '$p'];

  static List<Part> list(dynamic data) => [for (final item in data as List) Part.fromJson(Json.from(item as Map))];
}

/// One part in a list.
class PartCard extends StatelessWidget {
  final Part part;
  final VoidCallback onTap;
  const PartCard(this.part, {super.key, required this.onTap});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: AppCard(
          onTap: onTap,
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (part.photos.isNotEmpty)
              PrivateImage(part.photos.first, size: 72)
            else
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(color: AppColors.muted, borderRadius: BorderRadius.circular(12)),
                child: const Icon(Icons.settings_rounded, color: AppColors.textSecondary),
              ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(part.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800)),
                const SizedBox(height: 4),
                Text(rupees(part.price), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primary)),
                const SizedBox(height: 4),
                Wrap(spacing: 6, runSpacing: 4, children: [
                  Pill(conditionLabel(part.condition)),
                  if (!part.available) Pill.warning(tr('Not available')),
                  if (part.makes.isNotEmpty) Pill.good([...part.makes, ...part.models].take(3).join(', ')),
                ]),
              ]),
            ),
          ]),
        ),
      );
}

class PartsScreen extends StatelessWidget {
  const PartsScreen({super.key});

  @override
  Widget build(BuildContext context) => DefaultTabController(
        length: 3,
        child: Scaffold(
          appBar: AppBar(
            title: Text(tr('Spare parts')),
            bottom: TabBar(tabs: [Tab(text: tr('Buy')), Tab(text: tr('My listings')), Tab(text: tr('Orders'))]),
          ),
          body: const TabBarView(children: [_Browse(), _MyListings(), _Orders()]),
        ),
      );
}

class _Browse extends StatefulWidget {
  const _Browse();

  @override
  State<_Browse> createState() => _BrowseState();
}

class _BrowseState extends State<_Browse> {
  final _search = TextEditingController();
  List<Vehicle> _vehicles = [];
  List<Part>? _parts;
  String? _error;
  String _condition = '';
  String _category = '';
  String _sort = 'newest';
  Vehicle? _car;
  int _query = 0;

  @override
  void initState() {
    super.initState();
    _load();
    if (Session.user.value!.isCustomer) _loadVehicles();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _loadVehicles() async {
    try {
      final data = await ApiClient.get('/vehicles') as List;
      if (mounted) setState(() => _vehicles = [for (final v in data) Vehicle.fromJson(Json.from(v as Map))]);
    } catch (_) {
      // Browsing works without the car filter
    }
  }

  Future<void> _load() async {
    final query = ++_query;
    final params = {
      'limit': '50',
      'sort': _sort,
      if (_search.text.trim().isNotEmpty) 'search': _search.text.trim(),
      if (_condition.isNotEmpty) 'condition': _condition,
      if (_category.isNotEmpty) 'category': _category,
      if (_car != null) 'make': _car!.make,
      if (_car != null) 'model': _car!.model,
    };
    try {
      final data = Json.from(await ApiClient.get('/parts?${Uri(queryParameters: params).query}') as Map);
      // A slower answer to an earlier filter is ignored
      if (!mounted || query != _query) return;
      setState(() {
        _parts = Part.list(data['parts']);
        _error = null;
      });
    } catch (e) {
      if (mounted && query == _query) setState(() => _error = '$e');
    }
  }

  void _filter(VoidCallback change) {
    setState(change);
    _load();
  }

  @override
  Widget build(BuildContext context) => RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          TextField(
            controller: _search,
            textInputAction: TextInputAction.search,
            onSubmitted: (_) => _load(),
            decoration: InputDecoration(
              labelText: tr('Search parts'),
              suffixIcon: IconButton(onPressed: _load, icon: const Icon(Icons.search_rounded)),
            ),
          ),
          const SizedBox(height: 10),
          if (_vehicles.isNotEmpty) ...[
            Wrap(spacing: 8, children: [
              for (final v in _vehicles)
                FilterChip(
                  label: Text(tr('Fits {car}', {'car': '${v.make} ${v.model}'})),
                  selected: _car?.id == v.id,
                  onSelected: (on) => _filter(() => _car = on ? v : null),
                ),
            ]),
            const SizedBox(height: 6),
          ],
          Wrap(spacing: 8, children: [
            for (final c in ['NEW', 'USED', 'REFURBISHED'])
              ChoiceChip(label: Text(conditionLabel(c)), selected: _condition == c, onSelected: (on) => _filter(() => _condition = on ? c : '')),
          ]),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _category,
                isExpanded: true,
                decoration: InputDecoration(labelText: tr('Category')),
                items: [
                  DropdownMenuItem(value: '', child: Text(tr('All'))),
                  for (final c in partCategories) DropdownMenuItem(value: c, child: Text(tr(c))),
                ],
                onChanged: (v) => _filter(() => _category = v ?? ''),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _sort,
                isExpanded: true,
                decoration: InputDecoration(labelText: tr('Sort by')),
                items: [
                  DropdownMenuItem(value: 'newest', child: Text(tr('Newest'))),
                  DropdownMenuItem(value: 'price_asc', child: Text(tr('Lowest price'))),
                  DropdownMenuItem(value: 'price_desc', child: Text(tr('Highest price'))),
                ],
                onChanged: (v) => _filter(() => _sort = v ?? 'newest'),
              ),
            ),
          ]),
          const SizedBox(height: 14),
          if (_error != null) ErrorBanner(_error!),
          if (_parts == null && _error == null) const Skeleton(),
          if (_parts != null && _parts!.isEmpty) EmptyState(icon: Icons.settings_rounded, title: tr('No parts found')),
          for (final part in _parts ?? const <Part>[])
            PartCard(part, onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => PartScreen(part: part))).then((_) => _load())),
        ]),
      );
}

class _MyListings extends StatefulWidget {
  const _MyListings();

  @override
  State<_MyListings> createState() => _MyListingsState();
}

class _MyListingsState extends State<_MyListings> {
  List<Part>? _parts;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = await ApiClient.get('/parts/my/listings');
      if (!mounted) return;
      setState(() {
        _parts = Part.list(data);
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) => RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          FilledButton.icon(
            onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const SellPartScreen())).then((_) => _load()),
            icon: const Icon(Icons.add_rounded),
            label: Text(tr('Sell a part')),
          ),
          const SizedBox(height: 14),
          if (_error != null) ErrorBanner(_error!),
          if (_parts == null && _error == null) const Skeleton(),
          if (_parts != null && _parts!.isEmpty) EmptyState(icon: Icons.sell_outlined, title: tr('You are not selling anything')),
          for (final part in _parts ?? const <Part>[])
            PartCard(part, onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => PartScreen(part: part))).then((_) => _load())),
        ]),
      );
}

class _Orders extends StatefulWidget {
  const _Orders();

  @override
  State<_Orders> createState() => _OrdersState();
}

class _OrdersState extends State<_Orders> with LiveReload {
  List<Json>? _orders;
  String? _error;
  bool _busy = false;

  @override
  Future<void> reload() async {
    try {
      final data = await ApiClient.get('/parts/orders/my') as List;
      if (!mounted) return;
      setState(() {
        _orders = [for (final o in data) Json.from(o as Map)];
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _move(String id, String status) async {
    setState(() => _busy = true);
    try {
      await ApiClient.patch('/parts/orders/$id/status', {'status': status});
    } catch (e) {
      showMessage('$e');
    }
    await reload();
    if (mounted) setState(() => _busy = false);
  }

  /// The steps this person may take from the status the order is in.
  List<(String, String)> _actions(bool selling, String status) => switch ((selling, status)) {
        (true, 'REQUESTED') => [('CONFIRMED', 'Accept'), ('DECLINED', 'Decline')],
        (true, 'CONFIRMED') => [('SHIPPED', 'Mark as sent'), ('DELIVERED', 'Mark as delivered'), ('CANCELLED', 'Cancel order')],
        (true, 'SHIPPED') => [('DELIVERED', 'Mark as delivered'), ('CANCELLED', 'Cancel order')],
        (false, 'REQUESTED' || 'CONFIRMED') => [('CANCELLED', 'Cancel order')],
        _ => const [],
      };

  static String _statusText(String status) => tr(switch (status) {
        'REQUESTED' => 'Waiting for the seller',
        'CONFIRMED' => 'Accepted',
        'SHIPPED' => 'Sent',
        'DELIVERED' => 'Delivered',
        'DECLINED' => 'Declined',
        _ => 'Cancelled',
      });

  Widget _card(Json order) {
    final selling = '${(order['sellerId'] as Map?)?['_id']}' == Session.id;
    final other = (selling ? order['buyerId'] : order['sellerId']) as Map?;
    final phone = '${(selling ? order['buyerPhone'] : other?['phone']) ?? ''}';
    final status = '${order['status']}';
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${(order['partId'] as Map?)?['title'] ?? tr('Removed listing')}', style: const TextStyle(fontWeight: FontWeight.w800))),
            Text(rupees(order['price'] as num?), style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primary)),
          ]),
          const SizedBox(height: 6),
          Wrap(spacing: 6, children: [Pill(selling ? tr('You are selling') : tr('You are buying')), Pill.good(_statusText(status))]),
          const SizedBox(height: 6),
          Text('${other?['name'] ?? ''}'),
          Text('${order['deliveryAddress'] ?? ''}', style: const TextStyle(color: AppColors.textSecondary)),
          if (phone.isNotEmpty)
            TextButton.icon(onPressed: () => callPhone(phone), icon: const Icon(Icons.call_rounded, size: 18), label: Text(formatPhone(phone))),
          Wrap(spacing: 8, children: [
            for (final (next, label) in _actions(selling, status))
              OutlinedButton(
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
                onPressed: _busy ? null : () => _move('${order['_id']}', next),
                child: Text(tr(label)),
              ),
          ]),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (_orders == null && _error == null) const Skeleton(),
          if (_orders != null && _orders!.isEmpty) EmptyState(icon: Icons.local_shipping_outlined, title: tr('No orders yet')),
          for (final order in _orders ?? const <Json>[]) _card(order),
        ]),
      );
}
