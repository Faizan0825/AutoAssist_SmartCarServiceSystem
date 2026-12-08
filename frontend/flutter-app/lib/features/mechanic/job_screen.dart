import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import '../../core/constants/app_colors.dart';
import '../../core/constants/repair_options.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_endpoints.dart';
import '../../core/network/socket_service.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import '../chat/chat_screen.dart';

/// One job from the mechanic's side: send an offer, then do the repair.
class JobScreen extends StatefulWidget {
  final String requestId;
  const JobScreen({super.key, required this.requestId});

  @override
  State<JobScreen> createState() => _JobScreenState();
}

class _JobScreenState extends State<JobScreen> with LiveReload {
  final _formKey = GlobalKey<FormState>();
  final _arrival = TextEditingController(text: '25');
  final _repairTime = TextEditingController(text: '60');
  final _labour = TextEditingController();
  final _parts = TextEditingController();
  final _inspection = TextEditingController();
  final _note = TextEditingController();

  RepairRequest? _job;
  Offer? _myOffer;
  String? _error;
  bool _busy = false;
  bool _ownPrice = false;

  @override
  void initState() {
    super.initState();
    SocketService.joinRequest(widget.requestId);
  }

  @override
  void dispose() {
    for (final c in [_arrival, _repairTime, _labour, _parts, _inspection, _note]) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Future<void> reload() async {
    try {
      final job = await ApiClient.get('${ApiEndpoints.requests}/${widget.requestId}');
      final bids = await ApiClient.get(ApiEndpoints.myBids);
      if (!mounted) return;
      setState(() {
        _job = RepairRequest.fromJson(job);
        _myOffer = [for (final b in bids) Offer.fromJson(b)]
            .where((o) => o.requestId == widget.requestId && o.status != 'REJECTED')
            .firstOrNull;
        _error = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  int _number(TextEditingController c) => int.tryParse(c.text) ?? 0;
  int get _total => _number(_labour) + _number(_parts) + _number(_inspection);

  Future<void> _run(Future<void> Function() action, [String? success]) async {
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    try {
      await action();
      if (success != null) showMessage(success);
      await reload();
    } on ApiException catch (e) {
      showMessage(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sendOffer(Map<String, dynamic> price) => _run(
        () => ApiClient.post(ApiEndpoints.bids, {
          'requestId': widget.requestId,
          'estimatedArrivalMinutes': _number(_arrival) > 0 ? _number(_arrival) : 25,
          'estimatedCompletionMinutes': _number(_repairTime) > 0 ? _number(_repairTime) : 60,
          if (_note.text.trim().isNotEmpty) 'note': _note.text.trim(),
          ...price,
        }),
        'Offer sent to the customer',
      );

  void _sendOwnPrice() {
    if (!_formKey.currentState!.validate()) return;
    _sendOffer({
      'laborCost': _number(_labour),
      'partsCost': _number(_parts),
      'inspectionFee': _number(_inspection),
      'totalCost': _total,
    });
  }

  Future<void> _setStatus(String status) async {
    if (status == 'COMPLETED') {
      final confirmed = await confirmAction(
        context,
        title: 'Is the repair finished?',
        message: 'The customer will be asked to review you.',
        action: 'Yes, finished',
      );
      if (!confirmed) return;
    }
    await _run(() => ApiClient.patch('${ApiEndpoints.requests}/${widget.requestId}/status', {'status': status}));
  }

  @override
  Widget build(BuildContext context) {
    final job = _job;
    return Scaffold(
      appBar: AppBar(title: Text(job?.carName ?? 'Job')),
      body: ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 32), children: [
        if (_error != null) ErrorBanner(_error!),
        if (job == null && _error == null) const LinearProgressIndicator(),
        if (job != null) ...[
          ..._action(job),
          const SizedBox(height: 14),
          _details(job),
          const SizedBox(height: 14),
          _contact(job),
          if (_canOffer(job)) ...[const SizedBox(height: 14), _offerForm(job)],
        ],
      ]),
    );
  }

  Widget _details(RepairRequest job) => AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(
              child: Text(categoryLabel(job.category),
                  style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
            ),
            if ((job.agreedPrice ?? job.price) != null)
              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(rupees(job.agreedPrice ?? job.price),
                    style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: AppColors.primary)),
                Text(job.agreedPrice != null ? 'Agreed price' : 'Customer offers',
                    style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
              ]),
          ]),
          const SizedBox(height: 8),
          Text(job.description),
          const SizedBox(height: 10),
          Wrap(spacing: 6, runSpacing: 6, children: [
            carStartsPill(job.carStarts),
            if (job.isEmergency) const Pill.bad('Emergency'),
            if (job.vehicle != null) ...[
              Pill(job.vehicle!.plate),
              if (job.vehicle!.fuel.isNotEmpty) Pill(job.vehicle!.fuel),
              if (job.vehicle!.mileage > 0) Pill('${job.vehicle!.mileage} km'),
            ],
          ]),
          if (job.photos.isNotEmpty) ...[
            const SizedBox(height: 14),
            SizedBox(
              height: 110,
              child: ListView(scrollDirection: Axis.horizontal, children: [
                for (final photo in job.photos)
                  Padding(
                    padding: const EdgeInsets.only(right: 10),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: _photo(photo),
                    ),
                  ),
              ]),
            ),
          ],
        ]),
      );

  Widget _photo(String url) {
    Widget broken(BuildContext _, Object __, StackTrace? ___) =>
        const SizedBox(width: 110, child: Icon(Icons.broken_image_outlined));
    final data = Uri.tryParse(url)?.data;
    return data != null
        ? Image.memory(data.contentAsBytes(), width: 110, fit: BoxFit.cover, gaplessPlayback: true, errorBuilder: broken)
        : Image.network(url, width: 110, fit: BoxFit.cover, errorBuilder: broken);
  }

  Widget _contact(RepairRequest job) {
    final customer = job.customer;
    final phone = job.contactPhone ?? customer?.phone ?? '';
    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Avatar(customer?.name ?? ''),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(customer?.name ?? 'Customer', style: const TextStyle(fontWeight: FontWeight.w800)),
              if (job.address.isNotEmpty)
                Text(job.address, style: const TextStyle(color: AppColors.textSecondary)),
            ]),
          ),
        ]),
        const SizedBox(height: 12),
        OverflowBar(alignment: MainAxisAlignment.spaceEvenly, children: [
          if (phone.isNotEmpty)
            TextButton.icon(
                onPressed: () => callPhone(phone), icon: const Icon(Icons.call_rounded), label: const Text('Call')),
          if (customer != null)
            TextButton.icon(
              onPressed: () => ChatScreen.open(context,
                  requestId: job.id, mechanicId: Session.user.value!.id, other: customer),
              icon: const Icon(Icons.chat_bubble_outline_rounded),
              label: const Text('Message'),
            ),
          if (job.mapQuery.isNotEmpty)
            TextButton.icon(
              onPressed: () => openDirections(job.mapQuery),
              icon: const Icon(Icons.directions_rounded),
              label: const Text('Map'),
            ),
        ]),
      ]),
    );
  }

  bool _canOffer(RepairRequest job) => job.isOpen && !job.isExpired && _myOffer == null;

  /// What is happening with this job, and the button for the next step.
  List<Widget> _action(RepairRequest job) {
    final isMine = !job.isOpen && job.mechanic?.id == Session.user.value?.id;
    final (icon, title, message) = switch (job.status) {
      'CANCELLED' => (Icons.cancel_rounded, 'Job cancelled', 'The customer cancelled this request.'),
      'ASSIGNED' when isMine => (
          Icons.check_circle_rounded,
          'You got this job',
          'Go to the customer. Tap "Start repair" when you begin.'
        ),
      'IN_PROGRESS' when isMine => (
          Icons.build_circle_rounded,
          'Repair started',
          'Tap "Repair finished" when the car is ready.'
        ),
      'COMPLETED' when isMine => (Icons.verified_rounded, 'Job finished', 'You completed this job.'),
      _ when !job.isOpen => (Icons.info_rounded, 'Job taken', 'The customer chose another mechanic.'),
      _ when _myOffer != null => (
          Icons.hourglass_top_rounded,
          'You offered ${rupees(_myOffer!.total)}',
          'Waiting for the customer to choose. We will tell you here.'
        ),
      _ when job.isExpired => (Icons.timer_off_rounded, 'Too late', 'The time for offers is over.'),
      _ => (Icons.local_offer_rounded, 'Open for offers', "Check the problem, then accept the price or send yours."),
    };
    return [
      StatusBanner(icon: icon, title: title, message: message),
      if (isMine && job.status == 'ASSIGNED') ...[
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: _busy ? null : () => _setStatus('IN_PROGRESS'),
          icon: const Icon(Icons.play_arrow_rounded),
          label: const Text('Start repair'),
        ),
      ],
      if (isMine && job.status == 'IN_PROGRESS') ...[
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: _busy ? null : () => _setStatus('COMPLETED'),
          icon: const Icon(Icons.check_rounded),
          label: const Text('Repair finished'),
        ),
      ],
    ];
  }

  Widget _offerForm(RepairRequest job) {
    final ownPrice = _ownPrice || job.price == null;
    Widget number(TextEditingController controller, String label, {bool required = false}) => Expanded(
          child: TextFormField(
            controller: controller,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            onChanged: (_) => setState(() {}),
            validator: required ? (_) => _number(controller) <= 0 ? 'Required' : null : null,
            decoration: InputDecoration(labelText: label),
          ),
        );

    return Form(
      key: _formKey,
      autovalidateMode: AutovalidateMode.onUserInteractionIfError,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const SectionTitle('How many minutes do you need?'),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          number(_arrival, 'To arrive', required: true),
          const SizedBox(width: 12),
          number(_repairTime, 'To repair', required: true),
        ]),
        const SizedBox(height: 14),
        TextField(
          controller: _note,
          maxLength: 500,
          textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(labelText: 'Note to the customer (optional)', counterText: ''),
        ),
        const SectionTitle('Your price'),
        if (!ownPrice) ...[
          FilledButton(
            onPressed: _busy
                ? null
                : () {
                    if (_formKey.currentState!.validate()) {
                      _sendOffer({'laborCost': job.price, 'acceptCustomerBudget': true});
                    }
                  },
            child: Text('Accept ${rupees(job.price)}'),
          ),
          const SizedBox(height: 10),
          OutlinedButton(
            onPressed: _busy ? null : () => setState(() => _ownPrice = true),
            child: const Text('Send a different price'),
          ),
        ] else ...[
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            number(_labour, 'Labour', required: true),
            const SizedBox(width: 10),
            number(_parts, 'Parts'),
            const SizedBox(width: 10),
            number(_inspection, 'Visit fee'),
          ]),
          const SizedBox(height: 10),
          Row(children: [
            const Expanded(child: Text('Customer pays in total')),
            Text(rupees(_total), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
          ]),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: _busy ? null : _sendOwnPrice,
            child: Text(_total > 0 ? 'Send offer of ${rupees(_total)}' : 'Send offer'),
          ),
          if (job.price != null)
            TextButton(
              onPressed: () => setState(() => _ownPrice = false),
              child: Text('Go back to ${rupees(job.price)}'),
            ),
        ],
      ]),
    );
  }
}
