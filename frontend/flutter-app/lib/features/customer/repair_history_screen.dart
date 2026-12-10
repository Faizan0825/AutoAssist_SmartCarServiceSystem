import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/widgets/common.dart';

class RepairRecord {
  final String vehicleId;
  final String car;
  final String category;
  final String description;
  final String fault;
  final String mechanic;
  final DateTime? date;
  final num labour;
  final num total;
  final List<({String name, num cost})> parts;

  RepairRecord.fromJson(Json json)
      : vehicleId = _vehicle(json)['_id'] as String? ?? '',
        car = [_vehicle(json)['year'], _vehicle(json)['make'], _vehicle(json)['model'], _vehicle(json)['licensePlate']]
            .where((v) => v != null)
            .join(' '),
        category = '${json['serviceCategory'] ?? ''}',
        description = '${json['description'] ?? ''}',
        fault = '${json['confirmedFault'] ?? ''}',
        mechanic = json['mechanicId'] is Map ? '${(json['mechanicId'] as Map)['name'] ?? ''}' : '',
        date = DateTime.tryParse('${json['serviceDate']}')?.toLocal(),
        labour = json['laborCost'] as num? ?? 0,
        total = json['totalCost'] as num? ?? 0,
        parts = [
          for (final part in json['partsUsed'] as List? ?? const [])
            (name: '${(part as Map)['name']}', cost: part['cost'] as num? ?? 0),
        ];

  static Json _vehicle(Json json) => json['vehicleId'] is Map ? Json.from(json['vehicleId'] as Map) : <String, dynamic>{};

  num get partsCost => parts.fold(0, (sum, part) => sum + part.cost);
}

/// Every finished repair, grouped by car, with what was spent.
class RepairHistoryScreen extends StatefulWidget {
  const RepairHistoryScreen({super.key});

  @override
  State<RepairHistoryScreen> createState() => _RepairHistoryScreenState();
}

class _RepairHistoryScreenState extends State<RepairHistoryScreen> {
  List<RepairRecord>? _records;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = await ApiClient.get('/repair-history') as List;
      if (!mounted) return;
      setState(() {
        _records = [for (final item in data) RepairRecord.fromJson(Json.from(item as Map))];
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final cars = <String, List<RepairRecord>>{};
    for (final record in _records ?? const <RepairRecord>[]) {
      cars.putIfAbsent(record.vehicleId, () => []).add(record);
    }
    return Scaffold(
      appBar: AppBar(title: Text(tr('Repair history'))),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (_records == null && _error == null) const Skeleton(),
          if (_records != null && _records!.isEmpty)
            EmptyState(icon: Icons.history_rounded, title: tr('No repairs yet'), message: tr('Finished jobs appear here with their costs.')),
          for (final records in cars.values) ...[
            _CarTotals(records),
            for (final record in records) Padding(padding: const EdgeInsets.only(bottom: 10), child: _RecordCard(record)),
            const SizedBox(height: 14),
          ],
        ]),
      ),
    );
  }
}

Widget _amount(String label, num value, {bool strong = false}) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(children: [
        Expanded(child: Text(label, style: TextStyle(fontWeight: strong ? FontWeight.w800 : FontWeight.w500))),
        Text(rupees(value), style: TextStyle(fontWeight: strong ? FontWeight.w800 : FontWeight.w600)),
      ]),
    );

class _CarTotals extends StatelessWidget {
  final List<RepairRecord> records;
  const _CarTotals(this.records);

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: AppColors.primarySoft, borderRadius: BorderRadius.circular(18)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(records.first.car, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          Text(tr(records.length == 1 ? '1 repair' : '{n} repairs', {'n': records.length}), style: const TextStyle(color: AppColors.textSecondary)),
          const SizedBox(height: 8),
          _amount(tr('Labour'), records.fold(0, (sum, r) => sum + r.labour)),
          _amount(tr('Parts'), records.fold(0, (sum, r) => sum + r.partsCost)),
          _amount(tr('Total spent'), records.fold(0, (sum, r) => sum + r.total), strong: true),
        ]),
      );
}

class _RecordCard extends StatelessWidget {
  final RepairRecord record;
  const _RecordCard(this.record);

  @override
  Widget build(BuildContext context) => AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Icon(categoryIcon(record.category), color: AppColors.primary),
            const SizedBox(width: 8),
            Expanded(child: Text(categoryName(record.category), style: const TextStyle(fontWeight: FontWeight.w800))),
            if (record.date != null) Text(dateTime(record.date!), style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
          ]),
          const SizedBox(height: 8),
          Text(record.description),
          if (record.fault.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(tr('Fault found: {fault}', {'fault': record.fault}), style: const TextStyle(fontWeight: FontWeight.w700)),
            ),
          if (record.mechanic.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(tr('Mechanic: {name}', {'name': record.mechanic}), style: const TextStyle(color: AppColors.textSecondary, fontSize: 13)),
            ),
          const Divider(height: 20),
          _amount(tr('Labour'), record.labour),
          for (final part in record.parts) _amount(part.name == 'Parts' ? tr('Parts') : part.name, part.cost),
          _amount(tr('Total'), record.total, strong: true),
        ]),
      );
}
