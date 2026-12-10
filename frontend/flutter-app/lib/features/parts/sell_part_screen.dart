import 'dart:typed_data';
import 'package:material_ui/material_ui.dart';
import '../../core/l10n.dart';
import '../../core/network/api_client.dart';
import '../../core/widgets/common.dart';
import 'parts_screen.dart';

class SellPartScreen extends StatefulWidget {
  const SellPartScreen({super.key});

  @override
  State<SellPartScreen> createState() => _SellPartScreenState();
}

class _SellPartScreenState extends State<SellPartScreen> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _price = TextEditingController();
  final _makes = TextEditingController();
  final _models = TextEditingController();
  final _number = TextEditingController();
  final _photos = <Uint8List>[];
  String _category = partCategories.first;
  String _condition = 'USED';
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_title, _description, _price, _makes, _models, _number]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _publish() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final ids = [for (final bytes in _photos) await ApiClient.upload('PART', bytes)];
      await ApiClient.post('/parts', {
        'title': _title.text.trim(),
        'description': _description.text.trim(),
        'category': _category,
        'condition': _condition,
        'price': int.parse(_price.text.trim()),
        'compatibleMakes': _makes.text.trim(),
        'compatibleModels': _models.text.trim(),
        if (_number.text.trim().isNotEmpty) 'partNumber': _number.text.trim(),
        'photoIds': ids,
      });
      if (!mounted) return;
      Navigator.pop(context);
      showMessage(tr('Your part is listed'));
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = '$e';
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(tr('Sell a part'))),
        body: Form(
          key: _form,
          child: ListView(padding: const EdgeInsets.all(16), children: [
            if (_error != null) ErrorBanner(_error!),
            field(_title, tr('Name of the part'), maxLength: 120, validator: (v) => (v ?? '').trim().length < 3 ? tr('This is required.') : null),
            field(_description, tr('Description'), maxLines: 3, maxLength: 2000, validator: (v) => (v ?? '').trim().length < 5 ? tr('Please describe the part.') : null),
            field(_price, tr('Price (Rs.)'),
                type: TextInputType.number,
                validator: (v) => (int.tryParse((v ?? '').trim()) ?? 0) < 1 ? tr('Enter a whole number of rupees.') : null),
            DropdownButtonFormField<String>(
              initialValue: _category,
              decoration: InputDecoration(labelText: tr('Category')),
              items: [for (final c in partCategories) DropdownMenuItem(value: c, child: Text(tr(c)))],
              onChanged: (v) => setState(() => _category = v ?? _category),
            ),
            const SizedBox(height: 14),
            Wrap(spacing: 8, children: [
              for (final c in ['NEW', 'USED', 'REFURBISHED'])
                ChoiceChip(label: Text(conditionLabel(c)), selected: _condition == c, onSelected: (_) => setState(() => _condition = c)),
            ]),
            const SizedBox(height: 14),
            field(_makes, tr('Car companies it fits'), hint: 'Toyota, Honda'),
            field(_models, tr('Car models it fits'), hint: 'Corolla, Civic'),
            field(_number, tr('Part number (optional)'), maxLength: 60),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (var i = 0; i < _photos.length; i++)
                InkWell(
                  onTap: () => setState(() => _photos.removeAt(i)),
                  child: ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(_photos[i], width: 72, height: 72, fit: BoxFit.cover)),
                ),
              if (_photos.length < 5)
                OutlinedButton.icon(
                  onPressed: () async {
                    final more = await pickPhotos(context, max: 5 - _photos.length);
                    setState(() => _photos.addAll(more));
                  },
                  icon: const Icon(Icons.add_a_photo_rounded),
                  label: Text(tr('Add photos')),
                ),
            ]),
            const SizedBox(height: 18),
            FilledButton(onPressed: _busy ? null : _publish, child: Text(_busy ? tr('Sending…') : tr('List for sale'))),
          ]),
        ),
      );
}
