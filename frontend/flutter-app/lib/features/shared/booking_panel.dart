import 'dart:async';
import 'dart:typed_data';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';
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
import '../chat/chat_screen.dart';

/// The booking's steps from top to bottom: done steps with their time, the current one highlighted, the rest grey.
class StepTimeline extends StatelessWidget {
  final RepairRequest request;
  const StepTimeline({super.key, required this.request});

  static const _icons = {
    'ASSIGNED': Icons.handshake_rounded,
    'CONFIRMED': Icons.event_available_rounded,
    'EN_ROUTE': Icons.directions_car_rounded,
    'ARRIVED': Icons.place_rounded,
    'INSPECTION': Icons.search_rounded,
    'IN_PROGRESS': Icons.build_rounded,
    'COMPLETED': Icons.task_alt_rounded,
    'CLOSED': Icons.payments_rounded,
  };

  @override
  Widget build(BuildContext context) {
    const steps = RepairRequest.steps;
    final current = steps.indexOf(request.status);
    DateTime? reached(String status) {
      for (final entry in request.history.reversed) {
        if (entry['status'] == status && entry['at'] is String) return DateTime.tryParse(entry['at'] as String)?.toLocal();
      }
      return null;
    }

    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(tr('Progress'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        const SizedBox(height: 12),
        for (var i = 0; i < steps.length; i++)
          _row(
            icon: _icons[steps[i]] ?? Icons.circle,
            label: statusLabel(steps[i]),
            time: reached(steps[i]),
            done: i < current || (i == current && steps[i] == 'CLOSED'),
            now: i == current && steps[i] != 'CLOSED',
            last: i == steps.length - 1,
          ),
      ]),
    );
  }

  Widget _row({required IconData icon, required String label, DateTime? time, required bool done, required bool now, required bool last}) {
    final reachedStep = done || now;
    final dotColor = now ? AppColors.accent : (done ? AppColors.primary : AppColors.muted);
    return IntrinsicHeight(
      child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SizedBox(
          width: 32,
          child: Column(children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 400),
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                color: dotColor,
                shape: BoxShape.circle,
                boxShadow: now ? [BoxShadow(color: AppColors.accent.withValues(alpha: 0.35), blurRadius: 10)] : null,
              ),
              child: Icon(done ? Icons.check_rounded : icon, size: 17, color: reachedStep ? Colors.white : AppColors.textSecondary),
            ),
            if (!last)
              Expanded(
                child: Container(
                  width: 2,
                  margin: const EdgeInsets.symmetric(vertical: 2),
                  color: done ? AppColors.primary : AppColors.border,
                ),
              ),
          ]),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(top: 6, bottom: last ? 0 : 14),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(
                child: Text(label,
                    style: TextStyle(
                      fontWeight: now ? FontWeight.w800 : FontWeight.w600,
                      color: reachedStep ? AppColors.textPrimary : AppColors.textSecondary,
                    )),
              ),
              if (now && time == null) const LiveDot(),
              if (time != null && reachedStep)
                Text(_clock(time), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
            ]),
          ),
        ),
      ]),
    );
  }

  /// Today only the time, otherwise also the date.
  static String _clock(DateTime time) {
    final now = DateTime.now();
    final full = dateTime(time);
    return time.year == now.year && time.month == now.month && time.day == now.day ? full.split(', ').last : full;
  }
}

/// Everything about a booked job, for the customer and the mechanic: progress, price, code, photos, payment, review.
class BookingPanel extends StatefulWidget {
  final RepairRequest request;
  final bool asMechanic;

  /// Loads the request again after something changed.
  final Future<void> Function() onChanged;

  const BookingPanel({super.key, required this.request, required this.asMechanic, required this.onChanged});

  @override
  State<BookingPanel> createState() => _BookingPanelState();
}

class _BookingPanelState extends State<BookingPanel> {
  final _code = TextEditingController();
  Timer? _tracking;
  StreamSubscription<LiveEvent>? _positions;
  LatLng? _mechanic;
  bool _busy = false;
  String? _error;
  int _stars = 0;
  final _comment = TextEditingController();

  RepairRequest get r => widget.request;
  bool get mechanic => widget.asMechanic;

  @override
  void initState() {
    super.initState();
    _mechanic = r.mechanicLat == null ? null : LatLng(r.mechanicLat!, r.mechanicLng!);
    SocketService.joinRequest(r.id);
    _positions = SocketService.events.where((e) => e.name == 'mechanic_location').listen((event) {
      final data = event.data;
      if (data is Map && data['requestId'] == r.id && data['coordinates'] is List) {
        final c = data['coordinates'] as List;
        if (mounted) setState(() => _mechanic = LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble()));
      }
    });
    _updateTracking();
  }

  @override
  void didUpdateWidget(BookingPanel old) {
    super.didUpdateWidget(old);
    if (r.mechanicLat != null) _mechanic = LatLng(r.mechanicLat!, r.mechanicLng!);
    _updateTracking();
  }

  /// The mechanic's position is shared only while on the way, and it stops with the step.
  void _updateTracking() {
    final shouldTrack = mechanic && r.status == 'EN_ROUTE';
    if (shouldTrack && _tracking == null) {
      _send();
      _tracking = Timer.periodic(const Duration(seconds: 15), (_) => _send());
    } else if (!shouldTrack) {
      _tracking?.cancel();
      _tracking = null;
    }
  }

  Future<void> _send() async {
    final point = await currentPosition();
    if (point == null || !mounted) return;
    try {
      await ApiClient.patch('/requests/${r.id}/location', {'coordinates': [point.longitude, point.latitude]});
    } catch (_) {
      // The step may have changed in the meantime
    }
  }

  @override
  void dispose() {
    _tracking?.cancel();
    _positions?.cancel();
    _code.dispose();
    _comment.dispose();
    super.dispose();
  }

  Future<void> _run(Future<dynamic> Function() action, {String? done}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      if (done != null) showMessage(done);
    } catch (e) {
      _error = '$e';
    }
    try {
      await widget.onChanged();
    } catch (_) {}
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _move(String next, {String? startCode}) =>
      _run(() => ApiClient.patch('/requests/${r.id}/status', {'status': next, if (startCode != null) 'startCode': startCode}));

  /// The mechanic writes down the fault that was really found; it stays in the car's repair history.
  Future<void> _finish() async {
    final fault = await askText(context, title: tr('The repair is done'), label: tr('What was the fault and what did you do?'), action: tr('Finish the job'));
    if (fault == null) return;
    await _run(() => ApiClient.patch('/requests/${r.id}/status', {'status': 'COMPLETED', 'confirmedFault': fault}));
  }

  Future<void> _addPhotos(String kind) async {
    final photos = await pickPhotos(context);
    if (photos.isEmpty) return;
    await _run(() async {
      final ids = [for (final bytes in photos) await ApiClient.upload('JOB', bytes)];
      await ApiClient.post('/requests/${r.id}/photos', {'kind': kind, 'fileIds': ids});
    }, done: tr('Photos added'));
  }

  Future<void> _askExtra() async {
    final labour = TextEditingController();
    final parts = TextEditingController();
    final reason = TextEditingController();
    final form = GlobalKey<FormState>();
    final photos = <Uint8List>[];
    final sent = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (context) => StatefulBuilder(
        builder: (context, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
          child: Form(
            key: form,
            child: ListView(shrinkWrap: true, children: [
              Text(tr('Ask for an extra cost'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 4),
              Text(tr('The price changes only if the customer approves.'), style: const TextStyle(color: AppColors.textSecondary)),
              const SizedBox(height: 16),
              field(labour, tr('Extra labour (Rs.)'), type: TextInputType.number),
              field(parts, tr('Extra parts (Rs.)'), type: TextInputType.number),
              field(reason, tr('Why is it needed?'), maxLines: 3, maxLength: 1000,
                  validator: (v) => (v ?? '').trim().length < 5 ? tr('Please explain why the extra cost is needed.') : null),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final bytes in photos) ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.memory(bytes, width: 64, height: 64, fit: BoxFit.cover)),
                OutlinedButton.icon(
                  onPressed: photos.length >= 6
                      ? null
                      : () async {
                          final more = await pickPhotos(context, max: 6 - photos.length);
                          setSheet(() => photos.addAll(more));
                        },
                  icon: const Icon(Icons.add_a_photo_rounded),
                  label: Text(tr('Add photos')),
                ),
              ]),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () {
                  if (!form.currentState!.validate()) return;
                  final total = (int.tryParse(labour.text.trim()) ?? 0) + (int.tryParse(parts.text.trim()) ?? 0);
                  if (total < 1) return showMessage(tr('Enter the extra labour or parts.'));
                  Navigator.pop(context, true);
                },
                child: Text(tr('Ask the customer')),
              ),
            ]),
          ),
        ),
      ),
    );
    if (sent != true) return;
    await _run(() async {
      final ids = [for (final bytes in photos) await ApiClient.upload('JOB', bytes)];
      await ApiClient.post('/requests/${r.id}/revisions', {
        'laborCost': int.tryParse(labour.text.trim()) ?? 0,
        'partsCost': int.tryParse(parts.text.trim()) ?? 0,
        'reason': reason.text.trim(),
        'photoIds': ids,
      });
    }, done: tr('Sent to the customer. The price changes only if they approve.'));
  }

  Future<void> _cancel() async {
    final reason = await askText(context, title: tr('Cancel the booking?'), label: tr('Why do you cancel?'), action: tr('Cancel the booking'));
    if (reason == null) return;
    await _run(() => ApiClient.patch('/requests/${r.id}/cancel', {'reason': reason}), done: tr('The booking was cancelled'));
  }

  Future<void> _report() async {
    final text = await askText(context,
        title: tr('Report a problem'), label: tr('What happened?'), action: tr('Send to support'), minLength: 10, maxLength: 2000);
    if (text == null) return;
    await _run(() => ApiClient.post('/requests/${r.id}/dispute', {'description': text}), done: tr('Our support team will look at this'));
  }

  Future<void> _review() async {
    if (_stars == 0) return setState(() => _error = tr('Please choose the number of stars.'));
    final comment = _comment.text.trim();
    await _run(() async {
      if (mechanic) {
        await ApiClient.post('/requests/${r.id}/customer-feedback', {'rating': _stars, if (comment.isNotEmpty) 'comment': comment});
      } else {
        await ApiClient.post('/reviews', {'requestId': r.id, 'rating': _stars, if (comment.isNotEmpty) 'comment': comment});
      }
    }, done: tr('Thank you for your review'));
  }

  @override
  Widget build(BuildContext context) {
    final other = mechanic ? r.customer : r.mechanic;
    final step = RepairRequest.steps.indexOf(r.status);
    final pending = r.pendingRevision;
    final payment = r.payment;
    final config = AppConfig.value!;
    final cancelUntil = RepairRequest.steps.indexOf(config.customerCancelUntil);
    final canCancel = r.isWorking && (mechanic ? r.status != 'IN_PROGRESS' : step <= cancelUntil);
    final canReport = r.isWorking || r.status == 'COMPLETED' || r.status == 'CLOSED';
    final phone = mechanic ? r.contactPhone : other?.phone;
    final canReview = ['COMPLETED', 'CLOSED'].contains(r.status) && (mechanic ? !r.feedbackGiven : r.review == null);
    final cashOn = config.cashAvailable;
    final conversationId = other == null ? null : 'req_${r.id}_${mechanic ? Session.id : other.id}';

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (_error != null) ErrorBanner(_error!),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Avatar(other?.name ?? '?', fileId: other?.avatarId),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(other?.name ?? tr('No mechanic booked'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                Text(mechanic ? tr('Customer') : (r.mechanic?.workshopName.isNotEmpty == true ? r.mechanic!.workshopName : tr('Mechanic')),
                    style: const TextStyle(color: AppColors.textSecondary)),
              ]),
            ),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(rupees(r.agreedPrice), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.primary)),
              Text(
                r.originalPrice != null && r.originalPrice != r.agreedPrice ? tr('Agreed price, first {price}', {'price': rupees(r.originalPrice)}) : tr('Agreed price'),
                style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
              ),
            ]),
          ]),
          const SizedBox(height: 14),
          Row(children: [requestStatusPill(r), const Spacer(), if (step >= 0) Text(tr('Step {n} of {total}', {'n': step + 1, 'total': RepairRequest.steps.length}), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary))]),
          if (step >= 0) ...[
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: TweenAnimationBuilder<double>(
                tween: Tween(end: (step + 1) / RepairRequest.steps.length),
                duration: const Duration(milliseconds: 600),
                curve: Curves.easeOutCubic,
                builder: (context, value, _) => LinearProgressIndicator(value: value, minHeight: 6, backgroundColor: AppColors.muted),
              ),
            ),
          ],
          if (r.cancelReason.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text('${tr('Reason')}: ${r.cancelReason}')),
          const SizedBox(height: 14),
          Wrap(spacing: 8, runSpacing: 8, children: [
            if (phone != null && phone.isNotEmpty)
              FilledButton.icon(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
                onPressed: () => callPhone(phone),
                icon: const Icon(Icons.call_rounded),
                label: Text(tr('Call')),
              ),
            if (conversationId != null)
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => ChatScreen(conversationId: conversationId, title: other!.name))),
                icon: const Icon(Icons.chat_bubble_outline_rounded),
                label: Text(tr('Chat')),
              ),
            if (mechanic && r.isWorking && r.mapQuery.isNotEmpty)
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                onPressed: () => openDirections(r.mapQuery),
                icon: const Icon(Icons.directions_rounded),
                label: Text(tr('Directions')),
              ),
          ]),
        ]),
      ),
      if (step >= 0) ...[
        const SizedBox(height: 12),
        StepTimeline(request: r),
      ],
      if (r.isWorking && (r.lat != null || _mechanic != null)) ...[
        const SizedBox(height: 12),
        if (r.status == 'EN_ROUTE')
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Row(children: [
              const LiveDot(),
              const SizedBox(width: 4),
              Text(tr('Live location'), style: const TextStyle(fontWeight: FontWeight.w800)),
            ]),
          ),
        AppMap(
          center: _mechanic != null && !mechanic ? _mechanic! : LatLng(r.lat ?? _mechanic!.latitude, r.lng ?? _mechanic!.longitude),
          height: 200,
          pins: [
            if (r.lat != null) (point: LatLng(r.lat!, r.lng!), color: AppColors.danger, icon: Icons.location_on_rounded, label: tr('The car')),
            if (_mechanic != null && r.status == 'EN_ROUTE') (point: _mechanic!, color: AppColors.primary, icon: Icons.directions_car_rounded, label: tr('The mechanic')),
          ],
        ),
        if (!mechanic && r.status == 'EN_ROUTE' && _mechanic == null)
          Padding(padding: const EdgeInsets.only(top: 6), child: Text(tr("The mechanic's position appears here when their phone shares it."), style: const TextStyle(color: AppColors.textSecondary, fontSize: 12))),
      ],
      if (!mechanic && r.startCode != null) ...[
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            gradient: const LinearGradient(colors: [AppColors.secondary, AppColors.primaryDark]),
            borderRadius: BorderRadius.circular(20),
            boxShadow: AppColors.cardShadow,
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              const Icon(Icons.lock_rounded, color: AppColors.accent, size: 20),
              const SizedBox(width: 6),
              Text(tr('Start code'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 16)),
            ]),
            const SizedBox(height: 4),
            Text(tr('Tell this code to the mechanic when you meet. Not before.'), style: const TextStyle(color: AppColors.onDarkMuted)),
            const SizedBox(height: 14),
            Row(children: [
              // The digits always read from left to right, also in Urdu; screen readers hear the whole code at once
              Semantics(
                label: '${tr('Start code')} ${r.startCode}',
                excludeSemantics: true,
                child: Directionality(
                textDirection: TextDirection.ltr,
                child: Row(children: [
                  for (final digit in r.startCode!.split(''))
                    Container(
                      width: 48,
                      height: 58,
                      margin: const EdgeInsetsDirectional.only(end: 8),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: Colors.white.withValues(alpha: 0.18)),
                      ),
                      child: Text(digit, style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800)),
                    ),
                ]),
                ),
              ),
              const Spacer(),
              TextButton(
                style: TextButton.styleFrom(foregroundColor: AppColors.accent),
                onPressed: _busy ? null : () => _run(() => ApiClient.post('/requests/${r.id}/start-code'), done: tr('New code created')),
                child: Text(tr('New code')),
              ),
            ]),
          ]),
        ),
      ],
      if (mechanic && r.status == 'ARRIVED') ...[
        const SizedBox(height: 12),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(tr('Ask the customer for the start code'), style: const TextStyle(fontWeight: FontWeight.w800)),
            const SizedBox(height: 10),
            field(_code, tr('Start code'), type: TextInputType.number, maxLength: 4, onChanged: (_) => setState(() {})),
            FilledButton(
              onPressed: _busy || _code.text.trim().length != 4 ? null : () => _move('INSPECTION', startCode: _code.text.trim()).then((_) => _code.clear()),
              child: Text(tr('Start the inspection')),
            ),
          ]),
        ),
      ],
      if (mechanic && const {'ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'INSPECTION', 'IN_PROGRESS'}.contains(r.status)) ...[
        const SizedBox(height: 12),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(tr('Next step'), style: const TextStyle(fontWeight: FontWeight.w800)),
            if (pending != null && r.status == 'IN_PROGRESS')
              Padding(padding: const EdgeInsets.only(top: 6), child: Text(tr("Wait for the customer's answer about the extra cost."), style: const TextStyle(color: AppColors.textSecondary))),
            const SizedBox(height: 10),
            for (final (next, label) in switch (r.status) {
              'ASSIGNED' => [('CONFIRMED', 'Confirm the booking')],
              'CONFIRMED' => [('EN_ROUTE', 'I am on my way'), ('ARRIVED', 'The car is at my workshop')],
              'EN_ROUTE' => [('ARRIVED', 'I have arrived')],
              'INSPECTION' => [('IN_PROGRESS', 'Start the repair')],
              _ => [('COMPLETED', 'The repair is done')],
            })
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: FilledButton(
                  onPressed: _busy || (next == 'COMPLETED' && pending != null) ? null : () => next == 'COMPLETED' ? _finish() : _move(next),
                  child: Text(tr(label)),
                ),
              ),
          ]),
        ),
      ],
      if (pending != null) ...[
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(color: AppColors.warningSoft, borderRadius: BorderRadius.circular(18), border: Border.all(color: AppColors.star, width: 2)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(mechanic ? tr('Waiting for the customer') : tr('The mechanic asks for an extra cost'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            const SizedBox(height: 6),
            Text(pending.reason),
            const SizedBox(height: 6),
            Text(tr('Extra labour {labour}, parts {parts}. New total: {total} instead of {old}.', {
              'labour': rupees(pending.labour), 'parts': rupees(pending.parts), 'total': rupees(pending.newTotal), 'old': rupees(pending.previousTotal),
            })),
            if (pending.photoIds.isNotEmpty) ...[const SizedBox(height: 8), PhotoWrap(pending.photoIds)],
            const SizedBox(height: 12),
            if (!mechanic)
              Row(children: [
                Expanded(
                  child: FilledButton(
                    onPressed: _busy ? null : () => _run(() => ApiClient.patch('/requests/${r.id}/revisions/${pending.id}', {'approve': true}), done: tr('You approved the new price')),
                    child: Text(tr('Approve {price}', {'price': rupees(pending.newTotal)})),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy ? null : () => _run(() => ApiClient.patch('/requests/${r.id}/revisions/${pending.id}', {'approve': false}), done: tr('The price stays the same')),
                    child: Text(tr('Decline')),
                  ),
                ),
              ])
            else
              OutlinedButton(
                onPressed: _busy ? null : () => _run(() => ApiClient.delete('/requests/${r.id}/revisions/${pending.id}')),
                child: Text(tr('Withdraw')),
              ),
          ]),
        ),
      ],
      if (r.revisions.any((x) => !x.isPending)) ...[
        const SectionTitle('Price changes'),
        for (final x in r.revisions.where((x) => !x.isPending))
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Text('${rupees(x.previousTotal)} → ${rupees(x.newTotal)}: ${x.reason} (${tr(switch (x.status) { 'APPROVED' => 'approved', 'REJECTED' => 'declined', _ => 'withdrawn' })})'),
          ),
      ],
      if ((mechanic && const {'ARRIVED', 'INSPECTION', 'IN_PROGRESS', 'COMPLETED'}.contains(r.status)) || r.beforePhotoIds.isNotEmpty || r.afterPhotoIds.isNotEmpty) ...[
        const SizedBox(height: 12),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final (kind, label, ids, windows) in [
              ('BEFORE', 'Before the repair', r.beforePhotoIds, const ['ARRIVED', 'INSPECTION', 'IN_PROGRESS']),
              ('AFTER', 'After the repair', r.afterPhotoIds, const ['IN_PROGRESS', 'COMPLETED']),
            ]) ...[
              Text(tr(label), style: const TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final id in ids) PrivateImage(id, size: 80),
                if (mechanic && windows.contains(r.status) && ids.length < 6)
                  OutlinedButton.icon(onPressed: _busy ? null : () => _addPhotos(kind), icon: const Icon(Icons.add_a_photo_rounded), label: Text(tr('Add'))),
                if (!mechanic && ids.isEmpty) Text(tr('No photos yet'), style: const TextStyle(color: AppColors.textSecondary)),
              ]),
              const SizedBox(height: 14),
            ],
          ]),
        ),
      ],
      if (payment != null) ...[
        const SizedBox(height: 12),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            InvoiceView(payment: payment, asMechanic: mechanic, car: r.carName),
            if (!mechanic && payment.status == 'PENDING' && r.status == 'COMPLETED') ...[
              const SizedBox(height: 12),
              Text(cashOn ? tr('Pay the mechanic in cash, then tell us here. The mechanic confirms it.') : tr('No payment method is available at the moment. Please contact support.')),
              const SizedBox(height: 8),
              FilledButton(
                onPressed: _busy || !cashOn ? null : () => _run(() => ApiClient.post('/payments/${payment.id}/paid', {'method': 'CASH'}), done: tr('The mechanic will confirm the payment')),
                child: Text(tr('I paid {price} in cash', {'price': rupees(payment.total)})),
              ),
            ],
            if (!mechanic && payment.status == 'AWAITING_MECHANIC') Padding(padding: const EdgeInsets.only(top: 10), child: Text(tr('Waiting for the mechanic to confirm your payment.'))),
            if (mechanic && const {'PENDING', 'AWAITING_MECHANIC'}.contains(payment.status) && r.status == 'COMPLETED') ...[
              const SizedBox(height: 12),
              FilledButton(
                onPressed: _busy
                    ? null
                    : () async {
                        final yes = await confirmAction(context, title: tr('Payment received?'), message: tr('Did you receive {price} in cash?', {'price': rupees(payment.total)}), action: tr('Yes'));
                        if (yes) await _run(() => ApiClient.post('/payments/${payment.id}/confirm'), done: tr('Payment confirmed'));
                      },
                child: Text(tr('I received {price}', {'price': rupees(payment.total)})),
              ),
              if (payment.status == 'AWAITING_MECHANIC')
                TextButton(
                  onPressed: _busy ? null : () => _run(() => ApiClient.post('/payments/${payment.id}/not-received'), done: tr('The customer will be told')),
                  child: Text(tr('Not received')),
                ),
            ],
          ]),
        ),
      ],
      if (r.review != null) ...[
        const SizedBox(height: 12),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(tr(mechanic ? 'Review' : 'Your review'), style: const TextStyle(fontWeight: FontWeight.w800)),
            Row(children: [for (var i = 1; i <= 5; i++) Icon(i <= (r.review!['rating'] as num? ?? 0) ? Icons.star_rounded : Icons.star_outline_rounded, color: AppColors.star)]),
            if ('${r.review!['comment'] ?? ''}'.isNotEmpty) Text('${r.review!['comment']}'),
          ]),
        ),
      ] else if (canReview) ...[
        const SizedBox(height: 12),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(tr('How was it with {name}?', {'name': other?.name ?? ''}), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            StarPicker(value: _stars, onChanged: (v) => setState(() => _stars = v)),
            field(_comment, tr('Comment (optional)'), maxLines: 2, maxLength: 500),
            FilledButton(onPressed: _busy ? null : _review, child: Text(tr('Send review'))),
          ]),
        ),
      ],
      if (mechanic && const {'INSPECTION', 'IN_PROGRESS'}.contains(r.status) && pending == null) ...[
        const SizedBox(height: 12),
        OutlinedButton(onPressed: _busy ? null : _askExtra, child: Text(tr('Ask for an extra cost'))),
      ],
      if (canReport) ...[
        const SizedBox(height: 12),
        OutlinedButton(onPressed: _busy ? null : _report, child: Text(tr('Report a problem'))),
      ],
      if (canCancel) ...[
        const SizedBox(height: 12),
        OutlinedButton(
          onPressed: _busy ? null : _cancel,
          style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
          child: Text(tr('Cancel the booking')),
        ),
      ],
    ]);
  }
}

class InvoiceView extends StatelessWidget {
  final Payment payment;
  final bool asMechanic;
  final String car;
  const InvoiceView({super.key, required this.payment, required this.asMechanic, this.car = ''});

  static String paymentStatus(String status) => tr(switch (status) {
        'PENDING' => 'Not paid yet',
        'AWAITING_MECHANIC' => 'Waiting for the mechanic to confirm',
        'PAID' => 'Paid',
        _ => 'Refunded',
      });

  List<(String, num)> get _lines => [
        (tr('Labour'), payment.labour),
        (tr('Parts'), payment.parts),
        (tr('Inspection'), payment.inspection),
        (tr('Approved extra costs'), payment.extra),
        (tr('Service fee'), payment.serviceFee),
        (tr('Discount'), -payment.discount),
      ].where((line) => line.$2 != 0).toList();

  String get _text {
    final buffer = StringBuffer('AutoAssist ${tr('Invoice')} ${payment.invoiceNumber}\n');
    if (car.isNotEmpty) buffer.writeln(car);
    if (payment.createdAt != null) buffer.writeln(dateTime(payment.createdAt!));
    for (final (label, amount) in _lines) {
      buffer.writeln('$label: ${rupees(amount)}');
    }
    buffer.writeln('${tr('Total')}: ${rupees(payment.total)}');
    if (asMechanic) buffer.writeln('${tr('You keep')}: ${rupees(payment.mechanicNet)}');
    buffer.writeln('${tr('Payment')}: ${paymentStatus(payment.status)}');
    return buffer.toString();
  }

  @override
  Widget build(BuildContext context) {
    Widget row(String label, String value, {bool bold = false}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(children: [
            Expanded(child: Text(label, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500))),
            Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w600)),
          ]),
        );
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Expanded(child: Text('${tr('Invoice')} ${payment.invoiceNumber}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
        TextButton.icon(
          onPressed: () => SharePlus.instance.share(ShareParams(text: _text, subject: '${tr('Invoice')} ${payment.invoiceNumber}')),
          icon: const Icon(Icons.ios_share_rounded, size: 18),
          label: Text(tr('Share')),
        ),
      ]),
      for (final (label, amount) in _lines) row(label, rupees(amount)),
      const Divider(height: 16),
      row(tr('Total'), rupees(payment.total), bold: true),
      if (asMechanic && payment.commission > 0) row('${tr('AutoAssist commission')} (${payment.commissionPercent}%)', rupees(payment.commission)),
      if (asMechanic) row(tr('You keep'), rupees(payment.mechanicNet), bold: true),
      row(tr('Payment'), paymentStatus(payment.status)),
      if (payment.refund != null) row(tr('Refund'), rupees(payment.refund)),
    ]);
  }
}
