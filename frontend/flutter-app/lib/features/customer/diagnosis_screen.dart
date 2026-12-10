import 'package:material_ui/material_ui.dart';
import '../../core/config.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/widgets/common.dart';
import 'new_request_screen.dart';

const carSymptoms = [
  "Engine won't start",
  'Engine overheating',
  'Engine knocking',
  'Smoke from engine',
  'Rough idle or misfiring',
  'Check engine light on',
  'Brakes squeaking',
  'Brakes not working',
  'Battery draining',
  'AC not cooling',
  'Oil leak',
  'Oil change due',
  'Suspension noise',
  'Car drifts to one side',
  'Steering wheel shakes',
];

/// What the rules found for the chosen symptoms. Booking from here fills in the request.
class DiagnosisResult {
  final String sessionId;
  final String category;
  final String severity;
  final String advice;
  final List<String> causes;

  DiagnosisResult.fromJson(Json json)
      : sessionId = '${json['sessionId'] ?? json['_id'] ?? ''}',
        category = '${json['serviceCategory'] ?? ''}',
        severity = '${json['severity'] ?? 'LOW'}',
        advice = '${json['recommendedAction'] ?? ''}',
        causes = [for (final c in json['possibleCauses'] as List? ?? const []) '$c'];

  bool get isUrgent => severity == 'CRITICAL' || severity == 'HIGH';
}

Widget severityPill(String severity) => switch (severity) {
      'CRITICAL' => Pill.bad(tr('Do not drive')),
      'HIGH' => Pill.warning(tr('Urgent')),
      'MEDIUM' => Pill.warning(tr('Check soon')),
      _ => Pill.good(tr('Not urgent')),
    };

/// Rule-based car check: the customer chooses what is wrong, sees possible causes and can book a mechanic.
class DiagnosisScreen extends StatefulWidget {
  final List<Vehicle> vehicles;
  const DiagnosisScreen({super.key, this.vehicles = const []});

  @override
  State<DiagnosisScreen> createState() => _DiagnosisScreenState();
}

class _DiagnosisScreenState extends State<DiagnosisScreen> {
  final _text = TextEditingController();
  final _chosen = <String>{};
  late String? _vehicleId = (widget.vehicles.where((v) => v.isDefault).firstOrNull ?? widget.vehicles.firstOrNull)?.id;
  DiagnosisResult? _result;
  bool _noMatch = false;
  bool _busy = false;
  String? _error;
  List<Json> _history = [];

  @override
  void initState() {
    super.initState();
    _loadHistory();
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _loadHistory() async {
    try {
      final data = await ApiClient.get('/diagnosis/history') as List;
      if (mounted) setState(() => _history = [for (final item in data) Json.from(item as Map)]);
    } catch (_) {
      // The check itself still works
    }
  }

  Future<void> _check() async {
    final description = _text.text.trim();
    if (_chosen.isEmpty && description.isEmpty) {
      setState(() => _error = tr('Choose a symptom or describe the problem.'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = Json.from(await ApiClient.post('/diagnosis/run', {
        if (_vehicleId != null) 'vehicleId': _vehicleId,
        'symptoms': _chosen.toList(),
        if (description.isNotEmpty) 'description': description,
      }) as Map);
      if (!mounted) return;
      setState(() {
        _noMatch = data['matched'] != true;
        _result = _noMatch ? null : DiagnosisResult.fromJson(data);
        _busy = false;
      });
      _loadHistory();
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = '$e';
          _busy = false;
        });
      }
    }
  }

  void _book(DiagnosisResult? result) {
    final described = [..._chosen, _text.text.trim()].where((s) => s.isNotEmpty).join(' — ');
    Navigator.pushReplacement(
      context,
      MaterialPageRoute<void>(
        builder: (_) => NewRequestScreen(
          category: result?.category,
          vehicles: widget.vehicles,
          vehicleId: _vehicleId,
          details: described,
          diagnosisId: result?.sessionId,
          urgent: result?.isUrgent ?? false,
        ),
      ),
    );
  }

  void _changed(VoidCallback change) => setState(() {
        change();
        _result = null;
        _noMatch = false;
      });

  @override
  Widget build(BuildContext context) {
    final result = _result;
    return Scaffold(
      appBar: AppBar(title: Text(tr('Check my car'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (widget.vehicles.length > 1) ...[
          DropdownButtonFormField<String>(
            initialValue: _vehicleId,
            decoration: InputDecoration(labelText: tr('Car')),
            items: [for (final v in widget.vehicles) DropdownMenuItem(value: v.id, child: Text(v.name))],
            onChanged: (v) => _changed(() => _vehicleId = v),
          ),
          const SizedBox(height: 16),
        ],
        Text(tr('What is happening?'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final symptom in carSymptoms)
            FilterChip(
              label: Text(tr(symptom)),
              selected: _chosen.contains(symptom),
              onSelected: (on) => _changed(() => on ? _chosen.add(symptom) : _chosen.remove(symptom)),
            ),
        ]),
        const SizedBox(height: 16),
        field(_text, tr('Or write it in your own words'), maxLines: 3, maxLength: 1000, hint: 'brake failure', onChanged: (_) => _changed(() {})),
        if (_error != null) ErrorBanner(_error!),
        FilledButton.icon(
          onPressed: _busy ? null : _check,
          icon: const Icon(Icons.fact_check_outlined),
          label: Text(_busy ? tr('Checking…') : tr('Check')),
        ),
        if (_noMatch) ...[
          const SizedBox(height: 16),
          StatusBanner(
            icon: Icons.help_outline_rounded,
            warning: true,
            title: tr('We could not match this'),
            message: tr('A mechanic can look at the car. Your description goes with the request.'),
          ),
          const SizedBox(height: 10),
          OutlinedButton(onPressed: () => _book(null), child: Text(tr('Ask a mechanic'))),
        ],
        if (result != null) ...[
          const SizedBox(height: 16),
          AppCard(
            highlighted: true,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(categoryName(result.category), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
                severityPill(result.severity),
              ]),
              const SizedBox(height: 12),
              Text(tr('Possible causes'), style: const TextStyle(fontWeight: FontWeight.w700)),
              for (final cause in result.causes.take(8))
                Padding(padding: const EdgeInsets.only(top: 4), child: Text('• $cause')),
              const SizedBox(height: 12),
              Text(tr('What to do'), style: const TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text(result.advice),
              const SizedBox(height: 12),
              Text(tr('This is a guide from your symptoms, not an inspection. A mechanic has to confirm the fault.'),
                  style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
              const SizedBox(height: 14),
              FilledButton(
                onPressed: AppConfig.value!.categories.any((c) => c.key == result.category) ? () => _book(result) : null,
                child: Text(tr('Find mechanics')),
              ),
            ]),
          ),
        ],
        if (_history.isNotEmpty) ...[
          const SectionTitle('Earlier checks'),
          for (final item in _history.take(5))
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                onTap: () => setState(() {
                  _noMatch = false;
                  _result = DiagnosisResult.fromJson(item);
                }),
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text((item['symptoms'] as List? ?? const []).map((s) => tr('$s')).join(', '), maxLines: 2, overflow: TextOverflow.ellipsis),
                      if (DateTime.tryParse('${item['createdAt']}') case final at?)
                        Text(dateTime(at.toLocal()), style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
                    ]),
                  ),
                  const SizedBox(width: 8),
                  severityPill('${item['severity']}'),
                ]),
              ),
            ),
        ],
      ]),
    );
  }
}
