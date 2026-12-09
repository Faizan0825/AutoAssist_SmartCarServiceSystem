import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/widgets/common.dart';
import '../shared/booking_panel.dart';
import 'job_details_screen.dart';

class EarningsScreen extends StatefulWidget {
  const EarningsScreen({super.key});

  @override
  State<EarningsScreen> createState() => _EarningsScreenState();
}

class _EarningsScreenState extends State<EarningsScreen> {
  Earnings? _earnings;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = Earnings.fromJson(Json.from(await ApiClient.get('/payments/earnings') as Map));
      if (mounted) setState(() => _earnings = data);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final e = _earnings;
    return Scaffold(
      appBar: AppBar(title: Text(tr('My earnings'))),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (e == null && _error == null) const Skeleton(),
          if (e != null) ...[
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              childAspectRatio: 1.9,
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              children: [
                for (final (key, label) in [('today', 'Today'), ('week', 'This week'), ('month', 'This month'), ('all', 'All time')])
                  AppCard(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                      Text(tr(label), style: const TextStyle(color: AppColors.textSecondary)),
                      Text(rupees(e.periods[key]!['net'] as num? ?? 0), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                      Text(tr((e.periods[key]!['jobs'] ?? 0) == 1 ? '{n} paid job' : '{n} paid jobs', {'n': e.periods[key]!['jobs'] ?? 0}), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                    ]),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            AppCard(child: Row(children: [Expanded(child: Text(tr('Customers still have to pay'))), Text(rupees(e.pending), style: const TextStyle(fontWeight: FontWeight.w800))])),
            const SizedBox(height: 10),
            AppCard(child: Row(children: [Expanded(child: Text(tr('Commission you owe AutoAssist'))), Text(rupees(e.commissionDue), style: const TextStyle(fontWeight: FontWeight.w800))])),
            const SectionTitle('Payments'),
            if (e.transactions.isEmpty) Text(tr('Your finished jobs appear here.'), style: const TextStyle(color: AppColors.textSecondary)),
            for (final p in e.transactions)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AppCard(
                  onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => JobScreen(requestId: p.requestId))),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(p.carName.isEmpty ? p.invoiceNumber : p.carName, style: const TextStyle(fontWeight: FontWeight.w800))),
                      Text(rupees(p.mechanicNet), style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primary)),
                    ]),
                    Text('${p.invoiceNumber} · ${p.createdAt == null ? '' : date(p.createdAt!)} · ${InvoiceView.paymentStatus(p.status)}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                  ]),
                ),
              ),
          ],
        ]),
      ),
    );
  }
}
