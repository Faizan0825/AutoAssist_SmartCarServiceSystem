import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/widgets/common.dart';
import 'job_details_screen.dart';

/// The offers of a mechanic, grouped by what happened to them.
class MyOffersScreen extends StatefulWidget {
  const MyOffersScreen({super.key});

  @override
  State<MyOffersScreen> createState() => _MyOffersScreenState();
}

class _MyOffersScreenState extends State<MyOffersScreen> with LiveReload {
  List<Offer>? _offers;
  String? _error;

  static const _tabs = ['Pending', 'Counter-offers', 'Accepted', 'Declined', 'Expired', 'Withdrawn'];

  bool _inTab(Offer o, String tab) => switch (tab) {
        'Pending' => o.isPending && o.counterAmount == null,
        'Counter-offers' => o.isPending && o.counterAmount != null,
        'Accepted' => o.status == 'ACCEPTED',
        'Declined' => o.status == 'REJECTED' || o.status == 'NOT_SELECTED',
        'Expired' => o.status == 'EXPIRED',
        _ => o.status == 'WITHDRAWN',
      };

  @override
  Future<void> reload() async {
    try {
      final data = await ApiClient.get('/bids/my') as List;
      if (!mounted) return;
      setState(() {
        _offers = [for (final o in data) Offer.fromJson(Json.from(o as Map))];
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: _tabs.length,
      child: Scaffold(
        appBar: AppBar(
          title: Text(tr('My offers')),
          bottom: TabBar(
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            tabs: [
              for (final t in _tabs)
                Tab(text: '${tr(t)}${_offers == null ? '' : ' (${_offers!.where((o) => _inTab(o, t)).length})'}'),
            ],
          ),
        ),
        body: TabBarView(children: [
          for (final tab in _tabs)
            RefreshIndicator(
              onRefresh: reload,
              child: ListView(padding: const EdgeInsets.all(16), children: [
                if (_error != null) ErrorBanner(_error!),
                if (_offers == null && _error == null) const Skeleton(),
                if (_offers != null && !_offers!.any((o) => _inTab(o, tab))) EmptyState(icon: Icons.local_offer_outlined, title: tr('Nothing here yet')),
                for (final o in (_offers ?? const <Offer>[]).where((o) => _inTab(o, tab)))
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: AppCard(
                      onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => JobRouter(requestId: o.requestId))).then((_) => reload()),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(categoryIcon(o.request?.category ?? ''), color: AppColors.primary)),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(o.request?.carName ?? tr('Job'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                              Text(categoryName(o.request?.category ?? ''), style: const TextStyle(color: AppColors.textSecondary)),
                            ]),
                          ),
                          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                            Text(rupees(o.total), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                            Pill(offerStatusLabel(o.status)),
                          ]),
                        ]),
                        if (o.counterAmount != null) Padding(padding: const EdgeInsets.only(top: 8), child: Pill.warning(tr('Customer suggests {price}', {'price': rupees(o.counterAmount)}))),
                        if (o.request?.price != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${tr('Customer offers')}: ${rupees(o.request!.price)}', style: const TextStyle(color: AppColors.textSecondary, fontSize: 13))),
                      ]),
                    ),
                  ),
              ]),
            ),
        ]),
      ),
    );
  }
}
