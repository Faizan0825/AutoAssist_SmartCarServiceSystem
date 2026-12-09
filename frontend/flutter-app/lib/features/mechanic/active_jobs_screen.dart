import 'package:material_ui/material_ui.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import 'job_details_screen.dart';

class ActiveJobsScreen extends StatefulWidget {
  const ActiveJobsScreen({super.key});

  @override
  State<ActiveJobsScreen> createState() => _ActiveJobsScreenState();
}

class _ActiveJobsScreenState extends State<ActiveJobsScreen> with LiveReload {
  List<RepairRequest>? _jobs;
  String? _error;
  bool _past = false;

  @override
  bool reactsTo(LiveEvent event) => event.name != 'new_message' && event.name != 'mechanic_location' && event.name != 'messages_read';

  @override
  Future<void> reload() async {
    try {
      final data = Json.from(await ApiClient.get('/requests?limit=100') as Map);
      if (!mounted) return;
      setState(() {
        _jobs = [for (final r in data['requests'] as List) RepairRequest.fromJson(Json.from(r as Map))].where((r) => r.mechanic?.id == Session.id).toList();
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final shown = (_jobs ?? const <RepairRequest>[]).where((r) => (r.isWorking || r.status == 'COMPLETED' || r.status == 'DISPUTED') != _past).toList();
    return Scaffold(
      appBar: AppBar(title: Text(tr('Active jobs'))),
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
          if (_jobs == null && _error == null) const Skeleton(),
          if (_jobs != null && shown.isEmpty) EmptyState(icon: Icons.build_outlined, title: tr(_past ? 'Nothing here yet' : 'You have no active job'), message: _past ? '' : tr('Jobs appear here when a customer books you.')),
          for (final r in shown)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: RequestCard(
                request: r,
                showCustomer: true,
                badges: [requestStatusPill(r)],
                onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => JobScreen(requestId: r.id))).then((_) => reload()),
              ),
            ),
        ]),
      ),
    );
  }
}
