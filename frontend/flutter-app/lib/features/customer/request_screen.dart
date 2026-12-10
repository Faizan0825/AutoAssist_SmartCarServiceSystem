import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../core/config.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/widgets/common.dart';
import '../shared/booking_panel.dart';
import 'offers_section.dart';
import 'searching_radar.dart';

/// One request of a customer: waiting for offers, comparing them, then the booking.
class RequestScreen extends StatefulWidget {
  final String requestId;

  /// How many mechanics were told, when the request was just sent.
  final int? notified;
  const RequestScreen({super.key, required this.requestId, this.notified});

  @override
  State<RequestScreen> createState() => _RequestScreenState();
}

class _RequestScreenState extends State<RequestScreen> with LiveReload {
  RepairRequest? _request;
  List<Offer> _offers = [];
  String? _error;
  String? _notice;
  bool _busy = false;
  Timer? _clock;
  final _price = TextEditingController();

  @override
  void initState() {
    super.initState();
    SocketService.joinRequest(widget.requestId);
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && (_request?.isOpen ?? false)) setState(() {});
    });
    if (widget.notified != null) {
      _notice = widget.notified! > 0
          ? tr('Your request was sent to {n} mechanics. Their offers will appear here.', {'n': widget.notified})
          : tr('No mechanic is online near you right now. Your request stays open in case one comes online.');
    }
  }

  @override
  void dispose() {
    _clock?.cancel();
    _price.dispose();
    super.dispose();
  }

  @override
  Future<void> reload() async {
    try {
      final request = RepairRequest.fromJson(Json.from(await ApiClient.get('/requests/${widget.requestId}') as Map));
      var offers = <Offer>[];
      if (request.isOpen) {
        final data = await ApiClient.get('/bids/request/${widget.requestId}') as List;
        offers = [for (final o in data) Offer.fromJson(Json.from(o as Map))];
      }
      if (!mounted) return;
      setState(() {
        _request = request;
        _offers = offers;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _run(Future<dynamic> Function() action, {String? done}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      if (done != null) _notice = done;
    } catch (e) {
      _error = '$e';
    }
    await reload();
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _updateOffer({int? minutes}) {
    final price = int.tryParse(_price.text.trim());
    return _run(
      () async {
        final data = await ApiClient.patch('/requests/${widget.requestId}/offer', {
          if (price != null && price != _request!.price) 'offeredBudget': price,
          'expiresInMinutes': minutes ?? 30,
        });
        final n = RepairRequest.fromJson(Json.from(data as Map)).eligibleMechanics;
        _notice = n > 0 ? tr('Sent to {n} mechanics again.', {'n': n}) : tr('No mechanic is online near you right now. Your request stays open in case one comes online.');
      },
    );
  }

  Future<void> _cancel() async {
    final yes = await confirmAction(context, title: tr('Cancel this request?'), message: tr('All offers will be lost.'), action: tr('Cancel request'));
    if (yes) await _run(() => ApiClient.patch('/requests/${widget.requestId}/cancel', {}), done: tr('The request was cancelled'));
  }

  Future<void> _edit() async {
    final r = _request!;
    final details = TextEditingController(text: r.description);
    final landmark = TextEditingController(text: r.landmark);
    final saved = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(tr('Change the request')),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            field(details, tr('Describe the problem'), maxLines: 3, maxLength: 2000),
            field(landmark, tr('Landmark (optional)')),
            Text(tr('You can change the request until the first offer arrives.'), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
          ]),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(tr('Go back'))),
          TextButton(onPressed: () => Navigator.pop(context, true), child: Text(tr('Save'))),
        ],
      ),
    );
    if (saved != true) return;
    await _run(() => ApiClient.patch('/requests/${widget.requestId}', {
          'description': details.text.trim(),
          'landmark': landmark.text.trim(),
        }), done: tr('Request changed'));
  }

  Future<void> _repost() async {
    try {
      final data = await ApiClient.post('/requests/${widget.requestId}/repost', {});
      final created = RepairRequest.fromJson(Json.from(data as Map));
      if (!mounted) return;
      Navigator.pushReplacement(context, MaterialPageRoute<void>(builder: (_) => RequestScreen(requestId: created.id, notified: created.eligibleMechanics)));
    } catch (e) {
      setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = _request;
    return Scaffold(
      appBar: AppBar(title: Text(r == null ? tr('Request') : r.number.isEmpty ? tr('Request') : r.number)),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (r == null && _error == null) const Skeleton(),
          if (r != null) ..._content(r),
        ]),
      ),
    );
  }

  List<Widget> _content(RepairRequest r) {
    final seconds = r.expiresAt?.difference(DateTime.now()).inSeconds;
    final waiting = r.isOpen && !r.isExpired;
    final config = AppConfig.value!;
    if (waiting && _price.text.isEmpty && r.price != null) _price.text = '${r.price!.round()}';
    final summary = AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(categoryIcon(r.category), color: AppColors.primary)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(r.carName, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                Text('${r.isEmergency ? '${tr('Emergency')} · ' : ''}${categoryName(r.category)}', style: const TextStyle(color: AppColors.textSecondary)),
              ]),
            ),
            requestStatusPill(r),
          ]),
          const SizedBox(height: 10),
          Text(r.description),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 6, children: [
            carStartsPill(r.carStarts),
            if (r.canDrive == false) Pill.warning(tr('Cannot be driven')),
          ]),
          if (r.address.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: IconText(Icons.place_outlined, [r.address, r.landmark].where((s) => s.isNotEmpty).join(', '))),
          if (r.scheduledDate != null) Padding(padding: const EdgeInsets.only(top: 4), child: IconText(Icons.event_rounded, dateTime(r.scheduledDate!))),
                if (r.problemStarted != null) Padding(padding: const EdgeInsets.only(top: 4), child: IconText(Icons.history_toggle_off_rounded, startedText(r.problemStarted!))),
          if (r.attachmentIds.isNotEmpty) ...[const SizedBox(height: 10), PhotoWrap(r.attachmentIds)],
          if (r.price != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text('${tr('Your price')}: ${rupees(r.price)}', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primary))),
        ]),
      );
    return [
      if (_notice != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: StatusBanner(icon: Icons.check_circle_outline_rounded, title: _notice!, message: '')),
      if (!waiting) summary,
      if (waiting) ...[
        SearchingRadar(
          notified: r.mechanicsNotified,
          offers: _offers.where((o) => o.isPending).length,
          radiusKm: r.lat == null ? null : r.searchRadiusKm?.round(),
          secondsLeft: seconds,
          icon: categoryIcon(r.category),
        ),
        const SizedBox(height: 16),
        OffersSection(request: r, offers: _offers, onChanged: reload),
        const SizedBox(height: 16),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(
                child: TextField(
                  controller: _price,
                  keyboardType: TextInputType.number,
                  onChanged: (_) => setState(() {}),
                  decoration: InputDecoration(labelText: tr('Your price'), prefixText: 'Rs. '),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton(
                onPressed: () => setState(() => _price.text = '${(int.tryParse(_price.text.trim()) ?? 0) + 500}'),
                child: const Text('+500'),
              ),
            ]),
            const SizedBox(height: 10),
            Wrap(spacing: 8, runSpacing: 8, children: [
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
                onPressed: _busy ? null : () => _updateOffer(),
                child: Text(int.tryParse(_price.text.trim()) != r.price ? tr('Send new price') : tr('Give 30 more minutes')),
              ),
              if (r.status == 'OPEN') OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _busy ? null : _edit, child: Text(tr('Change'))),
              OutlinedButton(
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44), foregroundColor: AppColors.danger),
                onPressed: _busy ? null : _cancel,
                child: Text(tr('Cancel request')),
              ),
            ]),
          ]),
        ),
        const SizedBox(height: 12),
        summary,
      ] else if (r.isOpen) ...[
        const SizedBox(height: 12),
        StatusBanner(icon: Icons.timer_off_rounded, title: tr('Time for offers is over'), message: tr('You can send the request again, with a new price if you like.'), warning: true),
        const SizedBox(height: 12),
        FilledButton(onPressed: _busy ? null : () => _updateOffer(minutes: config.minOfferMinutes.clamp(30, config.maxOfferMinutes)), child: Text(tr('Send again'))),
      ] else if (r.status == 'EXPIRED') ...[
        const SizedBox(height: 12),
        StatusBanner(icon: Icons.timer_off_rounded, title: tr('Time ran out'), message: tr('No mechanic was booked. You can send the request again.'), warning: true),
        const SizedBox(height: 12),
        FilledButton(onPressed: _busy ? null : () => _updateOffer(minutes: 30), child: Text(tr('Send again'))),
      ] else if (r.status == 'CANCELLED') ...[
        const SizedBox(height: 12),
        BookingOrCancelled(request: r, onRepost: _repost),
      ] else ...[
        const SizedBox(height: 12),
        BookingPanel(request: r, asMechanic: false, onChanged: reload),
      ],
    ];
  }
}

class BookingOrCancelled extends StatelessWidget {
  final RepairRequest request;
  final VoidCallback onRepost;
  const BookingOrCancelled({super.key, required this.request, required this.onRepost});

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        StatusBanner(
          icon: Icons.cancel_outlined,
          title: tr('This request was cancelled'),
          message: request.cancelReason,
          warning: true,
        ),
        const SizedBox(height: 12),
        FilledButton(onPressed: onRepost, child: Text(tr('Send this request again'))),
      ]);
}
