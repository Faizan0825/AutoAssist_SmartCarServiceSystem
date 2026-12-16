import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/widgets/common.dart';
import '../chat/chat_screen.dart';
import '../../core/session.dart';
import '../shared/booking_panel.dart';

/// Opens the booking panel when the mechanic is booked, and the job details otherwise.
class JobRouter extends StatefulWidget {
  final String requestId;
  const JobRouter({super.key, required this.requestId});

  @override
  State<JobRouter> createState() => _JobRouterState();
}

class _JobRouterState extends State<JobRouter> {
  bool? _booked;

  @override
  void initState() {
    super.initState();
    ApiClient.get('/requests/${widget.requestId}').then((data) {
      final r = RepairRequest.fromJson(Json.from(data as Map));
      if (mounted) setState(() => _booked = r.mechanic?.id == Session.id);
    }).catchError((Object _) {
      if (mounted) setState(() => _booked = false);
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_booked == null) return Scaffold(appBar: AppBar(), body: const Padding(padding: EdgeInsets.all(16), child: Skeleton()));
    return _booked! ? JobScreen(requestId: widget.requestId) : JobDetailsScreen(requestId: widget.requestId);
  }
}

/// A booked job of the mechanic.
class JobScreen extends StatefulWidget {
  final String requestId;
  const JobScreen({super.key, required this.requestId});

  @override
  State<JobScreen> createState() => _JobScreenState();
}

class _JobScreenState extends State<JobScreen> with LiveReload {
  RepairRequest? _request;
  String? _error;

  @override
  Future<void> reload() async {
    try {
      final request = RepairRequest.fromJson(Json.from(await ApiClient.get('/requests/${widget.requestId}') as Map));
      if (mounted) {
        setState(() {
          _request = request;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = _request;
    return Scaffold(
      appBar: AppBar(title: Text(r?.number ?? tr('Job'))),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (r == null && _error == null) const Skeleton(),
          if (r != null) ...[
            AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(r.carName, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                Text('${r.isEmergency ? '${tr('Emergency')} · ' : ''}${categoryName(r.category)}', style: const TextStyle(color: AppColors.textSecondary)),
                const SizedBox(height: 8),
                Text(r.description),
                const SizedBox(height: 8),
                carStartsPill(r.carStarts),
                if (r.address.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: IconText(Icons.place_outlined, [r.address, r.landmark].where((s) => s.isNotEmpty).join(', '))),
                if (r.scheduledDate != null) Padding(padding: const EdgeInsets.only(top: 4), child: IconText(Icons.event_rounded, dateTime(r.scheduledDate!))),
                if (r.problemStarted != null) Padding(padding: const EdgeInsets.only(top: 4), child: IconText(Icons.history_toggle_off_rounded, startedText(r.problemStarted!))),
                if (r.attachmentIds.isNotEmpty) ...[const SizedBox(height: 10), PhotoWrap(r.attachmentIds)],
              ]),
            ),
            const SizedBox(height: 12),
            BookingPanel(request: r, asMechanic: true, onChanged: reload),
          ],
        ]),
      ),
    );
  }
}

/// An open job before booking: what the customer wrote, and the form for the offer.
class JobDetailsScreen extends StatefulWidget {
  final String requestId;
  const JobDetailsScreen({super.key, required this.requestId});

  @override
  State<JobDetailsScreen> createState() => _JobDetailsScreenState();
}

class _JobDetailsScreenState extends State<JobDetailsScreen> with LiveReload {
  final _form = GlobalKey<FormState>();
  final _labour = TextEditingController();
  final _parts = TextEditingController();
  final _inspection = TextEditingController();
  final _arrival = TextEditingController(text: '25');
  final _repair = TextEditingController(text: '60');
  final _note = TextEditingController();
  RepairRequest? _request;
  Offer? _offer;
  bool _partsIncluded = true;
  bool _editing = false;
  bool _ownPrice = false;
  bool _busy = false;
  String? _error;
  String? _notice;

  /// The customer's price can be taken only when it is not below the lowest allowed offer; the server checks this too.
  bool get _canAcceptPrice {
    final r = _request;
    return r?.price != null && (r!.minOffer == null || r.price! >= r.minOffer!);
  }

  bool get _belowMinimum {
    final min = _request?.minOffer;
    return min != null && _total > 0 && _total < min;
  }

  num get _total => (num.tryParse(_labour.text.trim()) ?? 0) + (num.tryParse(_parts.text.trim()) ?? 0) + (num.tryParse(_inspection.text.trim()) ?? 0);

  @override
  Future<void> reload() async {
    try {
      final request = RepairRequest.fromJson(Json.from(await ApiClient.get('/requests/${widget.requestId}') as Map));
      final offers = [for (final o in await ApiClient.get('/bids/request/${widget.requestId}') as List) Offer.fromJson(Json.from(o as Map))];
      if (!mounted) return;
      // The customer booked this mechanic: continue in the booking screen
      if (request.mechanic?.id == Session.id) {
        Navigator.pushReplacement(context, MaterialPageRoute<void>(builder: (_) => JobScreen(requestId: widget.requestId)));
        return;
      }
      setState(() {
        _request = request;
        _offer = offers.where((o) => o.isPending).firstOrNull;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _run(Future<dynamic> Function() action, String done) async {
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      await action();
      _notice = done;
      _editing = false;
    } catch (e) {
      _error = '$e';
    }
    await reload();
    if (mounted) setState(() => _busy = false);
  }

  Map<String, dynamic> get _times => {
        'estimatedArrivalMinutes': int.tryParse(_arrival.text.trim()) ?? 25,
        'estimatedCompletionMinutes': int.tryParse(_repair.text.trim()) ?? 60,
        'partsIncluded': _partsIncluded,
      };

  Future<void> _acceptPrice() => _run(
        () => ApiClient.post('/bids', {'requestId': widget.requestId, ..._times, 'laborCost': _request!.price!.round(), 'acceptCustomerBudget': true}),
        tr('You accepted {price}. The customer will now choose a mechanic.', {'price': rupees(_request!.price)}),
      );

  Future<void> _sendOffer() {
    if (!_form.currentState!.validate()) return Future.value();
    final body = {
      ..._times,
      'laborCost': int.tryParse(_labour.text.trim()) ?? 0,
      'partsCost': int.tryParse(_parts.text.trim()) ?? 0,
      'inspectionFee': int.tryParse(_inspection.text.trim()) ?? 0,
      if (_note.text.trim().isNotEmpty) 'note': _note.text.trim(),
    };
    final done = tr('Your offer of {price} was sent to the customer.', {'price': rupees(_total)});
    return _editing && _offer != null
        ? _run(() => ApiClient.patch('/bids/${_offer!.id}', body), done)
        : _run(() => ApiClient.post('/bids', {'requestId': widget.requestId, ...body}), done);
  }

  void _edit(Offer o) {
    _labour.text = '${o.labour.round()}';
    _parts.text = o.parts > 0 ? '${o.parts.round()}' : '';
    _inspection.text = o.inspection > 0 ? '${o.inspection.round()}' : '';
    _arrival.text = '${o.arrivalMinutes}';
    _repair.text = '${o.repairMinutes}';
    _note.text = o.note;
    setState(() {
      _partsIncluded = o.partsIncluded;
      _editing = true;
    });
  }

  @override
  Widget build(BuildContext context) {
    final r = _request;
    final offer = _offer;
    return Scaffold(
      appBar: AppBar(title: Text(r?.number ?? tr('Job'))),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) ErrorBanner(_error!),
          if (_notice != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: StatusBanner(icon: Icons.check_circle_outline_rounded, title: _notice!, message: '')),
          if (r == null && _error == null) const Skeleton(),
          if (r != null) ...[
            AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(categoryIcon(r.category), color: AppColors.primary)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(r.carName, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                      Text('${r.isEmergency ? '${tr('Emergency')} · ' : ''}${categoryName(r.category)}', style: const TextStyle(color: AppColors.textSecondary)),
                    ]),
                  ),
                  if (r.price != null) Text(rupees(r.price), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.primary)),
                ]),
                const SizedBox(height: 10),
                Text(r.description),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 6, children: [
                  if (r.isEmergency) Pill.bad(tr('Emergency')) else if (r.isUrgent) Pill.bad(tr('Urgent')),
                  carStartsPill(r.carStarts),
                  if (r.canDrive == false) Pill.warning(tr('Cannot be driven')),
                ]),
                const SizedBox(height: 10),
                Wrap(spacing: 14, runSpacing: 6, children: [
                  IconText(Icons.person_outline_rounded, r.customer?.name ?? tr('Customer')),
                  if (r.area.isNotEmpty || r.address.isNotEmpty) IconText(Icons.place_outlined, r.area.isNotEmpty ? r.area : r.address),
                  if (r.distanceKm != null) IconText(Icons.near_me_outlined, '${r.distanceKm} km'),
                  if (r.scheduledDate != null) IconText(Icons.event_rounded, dateTime(r.scheduledDate!)),
                  if (r.createdAt != null) IconText(Icons.schedule_rounded, timeAgo(r.createdAt!)),
                ]),
                if (r.attachmentIds.isNotEmpty) ...[const SizedBox(height: 10), PhotoWrap(r.attachmentIds)],
                if (r.photos.isNotEmpty) ...[const SizedBox(height: 10), Text('${r.photos.length} ${tr('photos')}')],
              ]),
            ),
            const SizedBox(height: 8),
            Text(tr('You see the exact address and the phone number when the customer books you.'), style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
            if (r.lat != null) ...[
              const SizedBox(height: 10),
              AppMap(center: LatLng(r.lat!, r.lng!), zoom: 13, height: 170, pins: [(point: LatLng(r.lat!, r.lng!), color: AppColors.danger, icon: Icons.location_on_rounded, label: tr('Roughly here'))]),
            ],
            const SizedBox(height: 16),
            if (!r.isOpen || r.isExpired)
              StatusBanner(icon: Icons.lock_outline_rounded, title: tr('This job is closed'), message: tr('It is no longer open for offers.'), warning: true)
            else if (offer != null && !_editing)
              _OfferStatus(
                offer: offer,
                busy: _busy,
                onEdit: () => _edit(offer),
                onWithdraw: () async {
                  final yes = await confirmAction(context, title: tr('Withdraw your offer?'), message: tr('The customer will not see it any more.'), action: tr('Withdraw'));
                  if (yes) await _run(() => ApiClient.post('/bids/${offer.id}/withdraw'), tr('Your offer was withdrawn'));
                },
                onAnswer: (accept) => _run(() => ApiClient.post('/bids/${offer.id}/counter/answer', {'accept': accept, 'amount': offer.counterAmount!.round()}),
                    accept ? tr('You agreed. The customer can now book you.') : tr('Your own price stays.')),
                onChat: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => ChatScreen(conversationId: 'req_${r.id}_${Session.id}', title: r.customer?.name ?? tr('Customer')))),
              )
            else
              Form(
                key: _form,
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text(tr(_editing ? 'Change your offer' : 'Your offer'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 12),
                  Row(children: [
                    Expanded(child: field(_arrival, tr('I can arrive in (min)'), type: TextInputType.number, validator: _minutes(1))),
                    const SizedBox(width: 10),
                    Expanded(child: field(_repair, tr('Repair takes (min)'), type: TextInputType.number, validator: _minutes(5))),
                  ]),
                  if (r.minOffer != null) ...[
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: AppColors.warningSoft, borderRadius: BorderRadius.circular(14)),
                      child: Row(children: [
                        const Icon(Icons.price_check_rounded, color: AppColors.warningText),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            tr('Lowest allowed offer: {min}. Customers nearby usually pay {low} to {high}.',
                                {'min': rupees(r.minOffer), 'low': rupees(r.usualLow), 'high': rupees(r.usualHigh)}),
                            style: const TextStyle(color: AppColors.warningText, fontWeight: FontWeight.w600),
                          ),
                        ),
                      ]),
                    ),
                    const SizedBox(height: 14),
                  ],
                  // With a customer price the mechanic first chooses: take it, or name their own.
                  // A customer price below the lowest allowed offer can't be taken.
                  if (_canAcceptPrice && !_editing) ...[
                    FilledButton.icon(
                      onPressed: _busy ? null : _acceptPrice,
                      icon: const Icon(Icons.check_rounded),
                      label: Text(tr('Accept Customer Price · {price}', {'price': rupees(r.price)}), textAlign: TextAlign.center),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed: _busy ? null : () => setState(() => _ownPrice = !_ownPrice),
                      icon: Icon(_ownPrice ? Icons.expand_less_rounded : Icons.edit_rounded),
                      label: Text(tr('Offer My Price')),
                    ),
                    const SizedBox(height: 14),
                  ],
                  if (_editing || _ownPrice || !_canAcceptPrice) ...[
                  Row(children: [
                    Expanded(child: field(_labour, tr('Labour (Rs.)'), type: TextInputType.number, onChanged: (_) => setState(() {}), validator: _money(required: true))),
                    const SizedBox(width: 8),
                    Expanded(child: field(_parts, tr('Parts (Rs.)'), type: TextInputType.number, onChanged: (_) => setState(() {}), validator: _money())),
                    const SizedBox(width: 8),
                    Expanded(child: field(_inspection, tr('Inspection (Rs.)'), type: TextInputType.number, onChanged: (_) => setState(() {}), validator: _money())),
                  ]),
                  Container(
                    padding: const EdgeInsets.all(14),
                    margin: const EdgeInsets.only(bottom: 14),
                    decoration: BoxDecoration(color: AppColors.primarySoft, borderRadius: BorderRadius.circular(14)),
                    child: Row(children: [
                      Expanded(child: Text(tr('Total for the customer'), style: const TextStyle(fontWeight: FontWeight.w700))),
                      Text(rupees(_total), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.primaryText)),
                    ]),
                  ),
                  SwitchListTile(contentPadding: EdgeInsets.zero, value: _partsIncluded, onChanged: (v) => setState(() => _partsIncluded = v), title: Text(tr('The price includes the parts'))),
                  field(_note, tr('Message to customer'), maxLines: 2, maxLength: 500, hint: tr('Genuine parts included')),
                  if (_belowMinimum)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(tr('Your offer is below the lowest allowed price of {price}.', {'price': rupees(r.minOffer)}),
                          style: const TextStyle(color: AppColors.danger, fontWeight: FontWeight.w600)),
                    ),
                  FilledButton(
                    onPressed: _busy || _belowMinimum ? null : _sendOffer,
                    child: Text(_busy ? tr('Sending…') : _total > 0 ? tr('Send offer of {price}', {'price': rupees(_total)}) : tr('Send offer')),
                  ),
                  if (_editing) TextButton(onPressed: () => setState(() => _editing = false), child: Text(tr('Go back'))),
                  ],
                ]),
              ),
          ],
        ]),
      ),
    );
  }

  String? Function(String?) _minutes(int min) => (v) {
        final n = int.tryParse((v ?? '').trim());
        return n == null || n < min ? tr('Enter at least {n}.', {'n': min}) : null;
      };

  String? Function(String?) _money({bool required = false}) => (v) {
        final text = (v ?? '').trim();
        if (text.isEmpty) return required ? tr('This is required.') : null;
        final n = int.tryParse(text);
        return n == null || n < 0 ? tr('Enter whole rupees.') : null;
      };
}

class _OfferStatus extends StatelessWidget {
  final Offer offer;
  final bool busy;
  final VoidCallback onEdit;
  final VoidCallback onWithdraw;
  final VoidCallback onChat;
  final ValueChanged<bool> onAnswer;
  const _OfferStatus({required this.offer, required this.busy, required this.onEdit, required this.onWithdraw, required this.onAnswer, required this.onChat});

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        StatusBanner(icon: Icons.hourglass_top_rounded, title: tr('Your offer of {price} was sent', {'price': rupees(offer.total)}), message: tr('Waiting for the customer to choose.')),
        if (offer.counterAmount != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: AppColors.warningSoft, borderRadius: BorderRadius.circular(18), border: Border.all(color: AppColors.star, width: 2)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(tr('The customer suggests {price} instead of {old}.', {'price': rupees(offer.counterAmount), 'old': rupees(offer.total)}), style: const TextStyle(fontWeight: FontWeight.w800)),
              if (offer.counterNote.isNotEmpty) Text('"${offer.counterNote}"'),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(child: FilledButton(onPressed: busy ? null : () => onAnswer(true), child: Text(tr('Agree to {price}', {'price': rupees(offer.counterAmount)})))),
                const SizedBox(width: 8),
                Expanded(child: OutlinedButton(onPressed: busy ? null : () => onAnswer(false), child: Text(tr('Keep my price')))),
              ]),
            ]),
          ),
        ],
        const SizedBox(height: 12),
        Row(children: [
          Expanded(child: OutlinedButton(onPressed: busy ? null : onEdit, child: Text(tr('Change offer')))),
          const SizedBox(width: 8),
          IconButton.outlined(tooltip: tr('Chat'), onPressed: onChat, icon: const Icon(Icons.chat_bubble_outline_rounded)),
          const SizedBox(width: 8),
          Expanded(child: OutlinedButton(style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger), onPressed: busy ? null : onWithdraw, child: Text(tr('Withdraw')))),
        ]),
      ]);
}
