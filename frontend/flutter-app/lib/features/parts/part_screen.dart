import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import 'parts_screen.dart';

/// One part for sale, with other listings to compare the price with.
class PartScreen extends StatefulWidget {
  final Part part;
  const PartScreen({super.key, required this.part});

  @override
  State<PartScreen> createState() => _PartScreenState();
}

class _PartScreenState extends State<PartScreen> {
  List<Part> _similar = [];
  bool _busy = false;
  bool _sent = false;

  Part get part => widget.part;
  bool get _mine => part.sellerId == Session.id;

  @override
  void initState() {
    super.initState();
    _compare();
  }

  Future<void> _compare() async {
    try {
      final data = Json.from(await ApiClient.get('/parts/${part.id}/compare') as Map);
      if (mounted) setState(() => _similar = Part.list(data['parts']));
    } catch (_) {
      // The part is still shown
    }
  }

  Future<void> _buy() async {
    final address = await askText(context, title: tr('Cash on delivery'), label: tr('Delivery address'), action: tr('Next'), minLength: 5, maxLength: 250);
    if (address == null || !mounted) return;
    setState(() => _busy = true);
    try {
      await ApiClient.post('/parts/${part.id}/purchase', {'deliveryAddress': address, 'buyerPhone': Session.user.value!.phone});
      if (mounted) setState(() => _sent = true);
    } catch (e) {
      showMessage('$e');
    }
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _remove() async {
    final yes = await confirmAction(context, title: tr('Remove this listing?'), message: part.title, action: tr('Remove'));
    if (!yes) return;
    try {
      await ApiClient.delete('/parts/${part.id}');
      if (mounted) Navigator.pop(context);
    } catch (e) {
      showMessage('$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(part.title)),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (part.photos.isNotEmpty) ...[PhotoWrap(part.photos, size: 104), const SizedBox(height: 14)],
        Text(rupees(part.price), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: AppColors.primary)),
        const SizedBox(height: 8),
        Wrap(spacing: 6, runSpacing: 6, children: [
          Pill(conditionLabel(part.condition)),
          Pill(tr(part.category)),
          if (!part.available) Pill.warning(tr('Not available')),
        ]),
        const SizedBox(height: 12),
        Text(part.description),
        const SizedBox(height: 12),
        if (part.makes.isNotEmpty) IconText(Icons.directions_car_rounded, tr('Fits {car}', {'car': [...part.makes, ...part.models].join(', ')})),
        if (part.partNumber.isNotEmpty) IconText(Icons.tag_rounded, part.partNumber),
        if (part.seller.isNotEmpty) IconText(Icons.person_outline_rounded, part.seller),
        const SizedBox(height: 16),
        if (_sent)
          StatusBanner(
            icon: Icons.check_circle_rounded,
            title: tr('Your request was sent to the seller'),
            message: tr('You will be told when the seller answers. See the Orders tab.'),
          )
        else if (_mine)
          OutlinedButton.icon(onPressed: _remove, icon: const Icon(Icons.delete_outline_rounded), label: Text(tr('Remove this listing?')))
        else if (part.available)
          FilledButton(onPressed: _busy ? null : _buy, child: Text(tr('Ask to buy'))),
        if (_similar.isNotEmpty) ...[
          const SectionTitle('Compare prices'),
          for (final other in _similar)
            PartCard(other, onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => PartScreen(part: other)))),
        ],
      ]),
    );
  }
}
