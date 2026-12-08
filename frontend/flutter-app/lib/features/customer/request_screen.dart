import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/constants/repair_options.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_endpoints.dart';
import '../../core/network/socket_service.dart';
import '../../core/widgets/common.dart';
import '../chat/chat_screen.dart';
import 'mechanic_profile_screen.dart';

enum _Sort {
  best('Best overall'),
  price('Lowest price'),
  rating('Top rated'),
  arrival('Arrives first');

  final String label;
  const _Sort(this.label);

  int compare(Offer a, Offer b) => switch (this) {
        best => b.score.compareTo(a.score),
        price => a.total.compareTo(b.total),
        rating => (b.mechanic?.rating ?? 0).compareTo(a.mechanic?.rating ?? 0),
        arrival => a.arrivalMinutes.compareTo(b.arrivalMinutes),
      };
}

/// One request from the customer's side: live offers, then the booked mechanic, then the review.
class RequestScreen extends StatefulWidget {
  final String requestId;
  const RequestScreen({super.key, required this.requestId});

  @override
  State<RequestScreen> createState() => _RequestScreenState();
}

class _RequestScreenState extends State<RequestScreen> with LiveReload {
  RepairRequest? _request;
  List<Offer> _offers = [];
  String? _error;
  bool _busy = false;
  _Sort _sort = _Sort.best;

  @override
  void initState() {
    super.initState();
    SocketService.joinRequest(widget.requestId);
  }

  @override
  Future<void> reload() async {
    try {
      final (request, offers) = await (
        ApiClient.get('${ApiEndpoints.requests}/${widget.requestId}'),
        ApiClient.get('${ApiEndpoints.bids}/request/${widget.requestId}'),
      ).wait;
      if (!mounted) return;
      setState(() {
        _request = RepairRequest.fromJson(request);
        _offers = [for (final o in offers) Offer.fromJson(o)];
        _error = null;
      });
    } on ParallelWaitError catch (e) {
      final errors = e.errors as (AsyncError?, AsyncError?);
      if (mounted) setState(() => _error = '${(errors.$1 ?? errors.$2)?.error}');
    }
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
      await reload();
    } on ApiException catch (e) {
      showMessage(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _accept(Offer offer) async {
    final confirmed = await confirmAction(
      context,
      title: 'Book ${offer.mechanic?.name ?? 'this mechanic'}?',
      message: 'You agree to pay ${rupees(offer.total)}. The other offers will be closed.',
      action: 'Book mechanic',
    );
    if (confirmed) await _run(() => ApiClient.post(ApiEndpoints.acceptBid, {'bidId': offer.id}));
  }

  Future<void> _cancel() async {
    final confirmed = await confirmAction(
      context,
      title: 'Cancel this request?',
      message: 'Mechanics will no longer see it and all offers will be lost.',
      action: 'Cancel request',
    );
    if (confirmed) await _run(() => ApiClient.patch('${ApiEndpoints.requests}/${widget.requestId}/cancel'));
  }

  Future<void> _sendAgain(RepairRequest request, {int raiseBy = 0}) async {
    final price = (request.price ?? 0).round() + raiseBy;
    if (raiseBy > 0) {
      final confirmed = await confirmAction(
        context,
        title: 'Raise your price to ${rupees(price)}?',
        message: 'Mechanics will see the new price and have 15 more minutes to answer.',
        action: 'Raise price',
      );
      if (!confirmed) return;
    }
    await _run(() async {
      await ApiClient.patch('${ApiEndpoints.requests}/${request.id}/offer', {
        'offeredBudget': price > 0 ? price : 500,
        'expiresInMinutes': 15,
      });
      showMessage('Sent to mechanics again');
    });
  }

  @override
  Widget build(BuildContext context) {
    final request = _request;
    return Scaffold(
      appBar: AppBar(title: Text(request?.carName ?? 'Request')),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 32),
          children: [
            if (_error != null) ErrorBanner(_error!),
            if (request == null && _error == null) const LinearProgressIndicator(),
            if (request != null) ...[
              _status(request),
              if (request.status != 'CANCELLED') ...[
                const SizedBox(height: 16),
                _Progress(status: request.status),
              ],
              const SizedBox(height: 14),
              if (request.isOpen && _offers.any((o) => o.isPending)) ..._offerList(request),
              if (request.mechanic != null && !request.isOpen && request.status != 'CANCELLED') ...[
                if (request.status == 'COMPLETED') ...[
                  _ReviewCard(request: request),
                  const SizedBox(height: 14),
                ],
                _bookedMechanic(request, request.mechanic!),
                const SizedBox(height: 14),
              ],
              _summary(request),
            ],
          ],
        ),
      ),
    );
  }

  Widget _status(RepairRequest request) {
    final offers = _offers.where((o) => o.isPending).length;
    final name = request.mechanic?.name ?? 'The mechanic';
    final (icon, title, message) = switch (request.status) {
      'ASSIGNED' => (Icons.check_circle_rounded, 'Mechanic booked', 'Call or message $name to agree on the visit.'),
      'IN_PROGRESS' => (Icons.build_circle_rounded, 'Repair started', '$name is working on your car.'),
      'COMPLETED' => (Icons.verified_rounded, 'Repair finished', 'Please rate $name to help other customers.'),
      'CANCELLED' => (Icons.cancel_rounded, 'Request cancelled', 'You can send a new request from the home screen.'),
      _ when offers > 0 => (
          Icons.local_offer_rounded,
          '$offers offer${offers == 1 ? '' : 's'} received',
          offers == 1 ? 'Accept it, or wait for more.' : 'Compare them and choose one mechanic.'
        ),
      _ when request.isExpired => (
          Icons.timer_off_rounded,
          'The time for offers is over',
          'Send it again, or raise your price to get more offers.'
        ),
      _ => (Icons.hourglass_top_rounded, 'Waiting for offers…', 'Mechanics can see your request. Offers appear here.'),
    };
    return StatusBanner(icon: icon, title: title, message: message);
  }

  Widget _summary(RepairRequest request) {
    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Expanded(
            child: Text('Your request', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          ),
          if (request.isOpen && request.expiresAt != null) _Countdown(until: request.expiresAt!, onDone: reload),
        ]),
        const SizedBox(height: 8),
        Text('${categoryLabel(request.category)}: ${request.description}'),
        const SizedBox(height: 8),
        carStartsPill(request.carStarts),
        if (request.address.isNotEmpty) ...[
          const SizedBox(height: 8),
          IconText(Icons.place_outlined, request.address),
        ],
        if (request.isOpen) ...[
          const Divider(),
          Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Your price', style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                Text(rupees(request.price),
                    style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: AppColors.primary)),
              ]),
            ),
            OutlinedButton(
              onPressed: _busy ? null : () => _sendAgain(request, raiseBy: 500),
              child: const Text('Raise by Rs. 500'),
            ),
          ]),
          if (request.isExpired) ...[
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _busy ? null : () => _sendAgain(request),
                child: const Text('Send to mechanics again'),
              ),
            ),
          ],
          TextButton(
            style: TextButton.styleFrom(foregroundColor: AppColors.danger, padding: EdgeInsets.zero),
            onPressed: _busy ? null : _cancel,
            child: const Text('Cancel request'),
          ),
        ],
      ]),
    );
  }

  List<Widget> _offerList(RepairRequest request) {
    final offers = _offers.where((o) => o.isPending).toList()..sort(_sort.compare);
    return [
      if (offers.length > 1) const Text('Show first:', style: TextStyle(color: AppColors.textSecondary)),
      if (offers.length > 1)
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(children: [
            for (final sort in _Sort.values)
              Padding(
                padding: const EdgeInsets.only(right: 8, bottom: 8),
                child: ChoiceChip(
                  label: Text(sort.label),
                  selected: _sort == sort,
                  onSelected: (_) => setState(() => _sort = sort),
                ),
              ),
          ]),
        ),
      for (final offer in offers)
        Padding(
          key: ValueKey(offer.id),
          padding: const EdgeInsets.only(bottom: 12),
          child: _OfferCard(
            offer: offer,
            customerPrice: request.price,
            showLabel: offers.length > 1,
            busy: _busy,
            onAccept: () => _accept(offer),
            onDecline: () => _run(() => ApiClient.patch('${ApiEndpoints.bids}/${offer.id}/reject')),
            onChat: () => _openChat(request, offer.mechanic!),
          ),
        ),
    ];
  }

  void _openChat(RepairRequest request, AppUser mechanic) =>
      ChatScreen.open(context, requestId: request.id, mechanicId: mechanic.id, other: mechanic);

  Widget _bookedMechanic(RepairRequest request, AppUser mechanic) {
    final accepted = _offers.where((o) => o.status == 'ACCEPTED').firstOrNull;
    return AppCard(
      highlighted: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Avatar(mechanic.name, radius: 26),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(mechanic.name, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
              if (mechanic.workshopName.isNotEmpty)
                Text(mechanic.workshopName, style: const TextStyle(color: AppColors.textSecondary)),
              RatingText(mechanic),
            ]),
          ),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(rupees(request.agreedPrice ?? accepted?.total),
                style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: AppColors.primary)),
            const Text('Agreed price', style: TextStyle(fontSize: 12, color: AppColors.textSecondary)),
          ]),
        ]),
        if (request.status == 'ASSIGNED' && accepted != null) ...[
          const SizedBox(height: 12),
          IconText(Icons.directions_car_rounded, 'Said they can arrive in ${duration(accepted.arrivalMinutes)}'),
        ],
        const SizedBox(height: 16),
        Row(children: [
          if (mechanic.phone.isNotEmpty) ...[
            Expanded(
              child: FilledButton.icon(
                onPressed: () => callPhone(mechanic.phone),
                icon: const Icon(Icons.call_rounded),
                label: const Text('Call'),
              ),
            ),
            const SizedBox(width: 10),
          ],
          Expanded(
            child: OutlinedButton.icon(
              onPressed: () => _openChat(request, mechanic),
              icon: const Icon(Icons.chat_bubble_outline_rounded),
              label: const Text('Message'),
            ),
          ),
        ]),
      ]),
    );
  }
}

class _OfferCard extends StatelessWidget {
  final Offer offer;
  final num? customerPrice;

  /// "Best Match" and similar only mean something when there are offers to compare.
  final bool showLabel;
  final bool busy;
  final VoidCallback onAccept;
  final VoidCallback onDecline;
  final VoidCallback onChat;

  const _OfferCard({
    required this.offer,
    required this.customerPrice,
    required this.showLabel,
    required this.busy,
    required this.onAccept,
    required this.onDecline,
    required this.onChat,
  });

  @override
  Widget build(BuildContext context) {
    final mechanic = offer.mechanic;
    if (mechanic == null) return const SizedBox.shrink();
    final difference = customerPrice == null ? null : offer.total - customerPrice!;
    final profile = [
      if (mechanic.experienceYears > 0) '${mechanic.experienceYears} years experience',
      '${mechanic.completedJobs} job${mechanic.completedJobs == 1 ? '' : 's'} done',
      if (mechanic.specializations.isNotEmpty) mechanic.specializations.take(3).join(', '),
    ];

    void openProfile() => Navigator.push(
        context, MaterialPageRoute(builder: (_) => MechanicProfileScreen(mechanicId: mechanic.id)));

    return AppCard(
      onTap: openProfile,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (showLabel && offer.label.isNotEmpty) ...[Pill.good(offer.label), const SizedBox(height: 10)],
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Avatar(mechanic.name),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(mechanic.name, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              RatingText(mechanic),
            ]),
          ),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(rupees(offer.total), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
            if (difference != null)
              Text(
                difference == 0
                    ? 'Same as your price'
                    : '${rupees(difference.abs())} ${difference > 0 ? 'more' : 'less'}',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: difference > 0 ? AppColors.warningText : AppColors.primary,
                ),
              ),
          ]),
        ]),
        const SizedBox(height: 10),
        Text(profile.join(' · '), style: const TextStyle(fontSize: 13, color: AppColors.textSecondary)),
        const SizedBox(height: 8),
        IconText(Icons.directions_car_rounded,
            'Can arrive in ${duration(offer.arrivalMinutes)}${offer.distanceKm != null ? ' (${offer.distanceKm} km away)' : ''}'),
        const SizedBox(height: 4),
        IconText(Icons.build_rounded, 'Repair takes about ${duration(offer.repairMinutes)}'),
        if (!offer.acceptedCustomerPrice) ...[
          const SizedBox(height: 8),
          Text(
            'Labour ${rupees(offer.labour)} · Parts ${rupees(offer.parts)}'
            '${offer.inspection > 0 ? ' · Visit fee ${rupees(offer.inspection)}' : ''}',
            style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
          ),
        ],
        if (offer.note.isNotEmpty) ...[const SizedBox(height: 8), Text('“${offer.note}”')],
        const SizedBox(height: 14),
        SizedBox(
          width: double.infinity,
          child: FilledButton(
            onPressed: busy ? null : onAccept,
            child: Text('Accept for ${rupees(offer.total)}'),
          ),
        ),
        const SizedBox(height: 4),
        OverflowBar(alignment: MainAxisAlignment.spaceBetween, children: [
          TextButton(onPressed: openProfile, child: const Text('Profile')),
          TextButton(onPressed: onChat, child: const Text('Message')),
          TextButton(
            style: TextButton.styleFrom(foregroundColor: AppColors.danger),
            onPressed: busy ? null : onDecline,
            child: const Text('Decline'),
          ),
        ]),
      ]),
    );
  }
}

class _Progress extends StatelessWidget {
  final String status;
  const _Progress({required this.status});

  @override
  Widget build(BuildContext context) {
    const steps = ['Offers', 'Booked', 'Repair', 'Finished'];
    final current = switch (status) { 'ASSIGNED' => 1, 'IN_PROGRESS' => 2, 'COMPLETED' => 3, _ => 0 };
    return Row(children: [
      for (final (index, label) in steps.indexed) ...[
        if (index > 0) const SizedBox(width: 6),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(
              height: 6,
              decoration: BoxDecoration(
                color: index <= current ? AppColors.primary : AppColors.border,
                borderRadius: BorderRadius.circular(3),
              ),
            ),
            const SizedBox(height: 4),
            Text(label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: index <= current ? AppColors.primary : AppColors.textSecondary,
                )),
          ]),
        ),
      ],
    ]);
  }
}

/// Ticks on its own so that the rest of the screen does not rebuild every second.
class _Countdown extends StatefulWidget {
  final DateTime until;
  final VoidCallback onDone;
  const _Countdown({required this.until, required this.onDone});

  @override
  State<_Countdown> createState() => _CountdownState();
}

class _CountdownState extends State<_Countdown> {
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _start();
  }

  @override
  void didUpdateWidget(_Countdown old) {
    super.didUpdateWidget(old);
    if (old.until != widget.until) _start();
  }

  void _start() {
    _timer?.cancel();
    if (!widget.until.isAfter(DateTime.now())) return;
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      setState(() {});
      if (!widget.until.isAfter(DateTime.now())) {
        timer.cancel();
        widget.onDone();
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final left = widget.until.difference(DateTime.now());
    if (left.isNegative) return const SizedBox.shrink();
    return Text(
      'Time left ${left.inMinutes}:${(left.inSeconds % 60).toString().padLeft(2, '0')}',
      style: const TextStyle(fontWeight: FontWeight.w800, fontFeatures: [FontFeature.tabularFigures()]),
    );
  }
}

class _ReviewCard extends StatefulWidget {
  final RepairRequest request;
  const _ReviewCard({required this.request});

  @override
  State<_ReviewCard> createState() => _ReviewCardState();
}

class _ReviewCardState extends State<_ReviewCard> {
  final _comment = TextEditingController();
  int _rating = 0;
  bool _sending = false;
  String? _result;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    try {
      await ApiClient.post(ApiEndpoints.reviews, {
        'requestId': widget.request.id,
        'mechanicId': widget.request.mechanic!.id,
        'rating': _rating,
        if (_comment.text.trim().isNotEmpty) 'comment': _comment.text.trim(),
      });
      _result = 'Thank you for your review.';
    } on ApiException catch (e) {
      if (e.message.contains('already reviewed')) {
        _result = 'You have already reviewed this repair.';
      } else {
        showMessage(e.message);
      }
    }
    if (mounted) setState(() => _sending = false);
  }

  @override
  Widget build(BuildContext context) {
    if (_result != null) return AppCard(child: Text(_result!, style: const TextStyle(fontWeight: FontWeight.w700)));
    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('How was ${widget.request.mechanic!.name}?',
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (var star = 1; star <= 5; star++)
            IconButton(
              tooltip: '$star star${star == 1 ? '' : 's'}',
              iconSize: 34,
              color: AppColors.star,
              onPressed: () => setState(() => _rating = star),
              icon: Icon(star <= _rating ? Icons.star_rounded : Icons.star_outline_rounded),
            ),
        ]),
        TextField(controller: _comment, decoration: const InputDecoration(labelText: 'Comment (optional)')),
        const SizedBox(height: 12),
        FilledButton(onPressed: _rating == 0 || _sending ? null : _send, child: const Text('Send review')),
      ]),
    );
  }
}
