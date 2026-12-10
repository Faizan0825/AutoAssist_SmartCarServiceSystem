import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/widgets/common.dart';
import '../chat/chat_screen.dart';
import 'mechanic_profile_screen.dart';

/// The open offers of a request. The customer compares them and makes the choice; nothing is chosen automatically.
class OffersSection extends StatefulWidget {
  final RepairRequest request;
  final List<Offer> offers;
  final Future<void> Function() onChanged;
  const OffersSection({super.key, required this.request, required this.offers, required this.onChanged});

  @override
  State<OffersSection> createState() => _OffersSectionState();
}

class _OffersSectionState extends State<OffersSection> {
  String _sort = 'best';
  bool _busy = false;
  String? _error;

  static const _sorts = {
    'best': 'Best match',
    'price': 'Lowest price',
    'rating': 'Highest rating',
    'distance': 'Nearest',
    'arrival': 'Fastest arrival',
  };

  int _compare(Offer a, Offer b) => switch (_sort) {
        'price' => a.total.compareTo(b.total),
        'rating' => (b.mechanic?.rating ?? 0).compareTo(a.mechanic?.rating ?? 0),
        'distance' => (a.distanceKm ?? 1e9).compareTo(b.distanceKm ?? 1e9),
        'arrival' => a.arrivalMinutes.compareTo(b.arrivalMinutes),
        _ => b.score.compareTo(a.score),
      };

  Future<void> _run(Future<dynamic> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } catch (e) {
      _error = '$e';
    }
    try {
      await widget.onChanged();
    } catch (_) {}
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _accept(Offer offer) async {
    final yes = await confirmAction(
      context,
      title: tr('Book {name}?', {'name': offer.mechanic?.name ?? tr('this mechanic')}),
      message: tr('You agree to {price}. The mechanic can arrive in about {time}. The other offers will be closed.', {'price': rupees(offer.total), 'time': duration(offer.arrivalMinutes)}),
      action: tr('Book'),
    );
    if (yes) await _run(() => ApiClient.post('/bids/accept', {'bidId': offer.id, 'expectedTotal': offer.total.round()}));
  }

  Future<void> _counter(Offer offer) async {
    final controller = TextEditingController(text: '${(widget.request.price ?? offer.total).round()}');
    final amount = await showDialog<int>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(tr('Suggest another price')),
        content: TextField(
          controller: controller,
          autofocus: true,
          keyboardType: TextInputType.number,
          decoration: InputDecoration(labelText: tr('Your price'), prefixText: 'Rs. ', helperText: tr('The mechanic can agree or keep their price.')),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text(tr('Go back'))),
          TextButton(
            onPressed: () {
              final value = int.tryParse(controller.text.trim());
              if (value != null && value > 0) Navigator.pop(context, value);
            },
            child: Text(tr('Send price')),
          ),
        ],
      ),
    );
    if (amount != null) await _run(() => ApiClient.post('/bids/${offer.id}/counter', {'amount': amount}));
  }

  @override
  Widget build(BuildContext context) {
    final offers = widget.offers.where((o) => o.isPending).toList()..sort(_compare);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (offers.isNotEmpty) ...[
        Text(
          tr(offers.length == 1 ? '{n} mechanic sent an offer' : '{n} mechanics sent an offer', {'n': offers.length}),
          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 10),
      ],
      if (offers.length > 1)
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(children: [
            for (final entry in _sorts.entries)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 8),
                child: ChoiceChip(label: Text(tr(entry.value)), selected: _sort == entry.key, onSelected: (_) => setState(() => _sort = entry.key)),
              ),
          ]),
        ),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: ErrorBanner(_error!)),
      for (final offer in offers)
        // The key keeps each card in place, so only a new offer slides in
        TweenAnimationBuilder<double>(
          key: ValueKey(offer.id),
          tween: Tween(begin: 0, end: 1),
          duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 380),
          curve: Curves.easeOutCubic,
          builder: (context, t, child) => Opacity(opacity: t, child: Transform.translate(offset: Offset(0, 24 * (1 - t)), child: child)),
          child: Padding(
            padding: const EdgeInsets.only(top: 12),
            child: _OfferCard(
              offer: offer,
              request: widget.request,
              busy: _busy,
              onAccept: () => _accept(offer),
              onDecline: () => _run(() => ApiClient.patch('/bids/${offer.id}/reject')),
              onCounter: () => _counter(offer),
            ),
          ),
        ),
    ]);
  }
}

class _OfferCard extends StatelessWidget {
  final Offer offer;
  final RepairRequest request;
  final bool busy;
  final VoidCallback onAccept;
  final VoidCallback onDecline;
  final VoidCallback onCounter;
  const _OfferCard({required this.offer, required this.request, required this.busy, required this.onAccept, required this.onDecline, required this.onCounter});

  @override
  Widget build(BuildContext context) {
    final m = offer.mechanic;
    final difference = request.price == null ? null : offer.total - request.price!;
    return AppCard(
      highlighted: offer.label == 'Best Match',
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (offer.label.isNotEmpty) ...[Pill.good(tr(offer.label)), const SizedBox(height: 8)],
        if (offer.priceCheck == 'HIGH') ...[Pill.warning(tr('Much higher than usual')), const SizedBox(height: 8)],
        if (offer.priceCheck == 'LOW') ...[Pill.warning(tr('Much lower than usual')), const SizedBox(height: 8)],
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Avatar(m?.name ?? '?', fileId: m?.avatarId),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Flexible(child: Text(m?.name ?? tr('Mechanic'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
                if (m?.verificationStatus == 'VERIFIED') ...[const SizedBox(width: 4), const Icon(Icons.verified_rounded, size: 17, color: AppColors.primary)],
              ]),
              if (m != null && m.workshopName.isNotEmpty) Text(m.workshopName, style: const TextStyle(color: AppColors.textSecondary, fontSize: 13)),
              const SizedBox(height: 4),
              Wrap(spacing: 12, runSpacing: 4, children: [
                if (m != null) RatingText(m),
                IconText(Icons.schedule_rounded, tr('Arrives in {time}', {'time': duration(offer.arrivalMinutes)})),
                if (offer.distanceKm != null) IconText(Icons.place_outlined, '${offer.distanceKm} km'),
              ]),
            ]),
          ),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(rupees(offer.total), style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800)),
            if (difference != null)
              Text(
                difference == 0 ? tr('Your price') : tr(difference > 0 ? '{amount} more' : '{amount} less', {'amount': rupees(difference.abs())}),
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: difference > 0 ? AppColors.warningText : AppColors.primaryText),
              ),
          ]),
        ]),
        const SizedBox(height: 10),
        Text(
          [
            if (m != null && m.experienceYears > 0) tr('{n} years of experience', {'n': m.experienceYears}),
            tr(m?.completedJobs == 1 ? '{n} job done' : '{n} jobs done', {'n': m?.completedJobs ?? 0}),
            if (m != null && m.specializations.isNotEmpty) m.specializations.take(3).join(', '),
          ].join(' · '),
          style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
        ),
        const SizedBox(height: 6),
        Text(
          [
            if (!offer.acceptedCustomerPrice) '${tr('Labour')} ${rupees(offer.labour)} · ${tr('Parts')} ${rupees(offer.parts)}${offer.inspection > 0 ? ' · ${tr('Inspection')} ${rupees(offer.inspection)}' : ''}',
            offer.partsIncluded ? tr('Parts included') : tr('Parts not included'),
            tr('Repair about {time}', {'time': duration(offer.repairMinutes)}),
          ].join(' · '),
          style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
        ),
        if (offer.note.isNotEmpty) ...[
          const SizedBox(height: 8),
          Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: AppColors.muted, borderRadius: BorderRadius.circular(12)), child: Text(offer.note)),
        ],
        if (offer.counterAmount != null) ...[
          const SizedBox(height: 10),
          StatusBanner(icon: Icons.swap_horiz_rounded, title: tr('You suggested {price}', {'price': rupees(offer.counterAmount)}), message: tr('Waiting for {name} to answer.', {'name': m?.name ?? ''})),
        ],
        const SizedBox(height: 10),
        Row(children: [
          TextButton(
            onPressed: m == null ? null : () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => MechanicProfileScreen(mechanicId: m.id))),
            child: Text(tr('View profile')),
          ),
          if (offer.counterAmount == null) TextButton(onPressed: busy ? null : onCounter, child: Text(tr('Suggest another price'))),
        ]),
        Row(children: [
          IconButton.outlined(
            tooltip: tr('Chat'),
            onPressed: m == null
                ? null
                : () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => ChatScreen(conversationId: 'req_${request.id}_${m.id}', title: m.name))),
            icon: const Icon(Icons.chat_bubble_outline_rounded),
          ),
          const SizedBox(width: 8),
          Expanded(child: OutlinedButton(onPressed: busy ? null : onDecline, child: Text(tr('Decline')))),
          const SizedBox(width: 8),
          Expanded(child: FilledButton(onPressed: busy ? null : onAccept, child: Text(tr('Accept')))),
        ]),
      ]),
    );
  }
}
