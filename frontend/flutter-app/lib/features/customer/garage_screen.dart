import 'dart:typed_data';
import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/widgets/common.dart';

/// The customer's cars. The default car is chosen first in a new request.
class GarageScreen extends StatefulWidget {
  const GarageScreen({super.key});

  @override
  State<GarageScreen> createState() => _GarageScreenState();
}

class _GarageScreenState extends State<GarageScreen> {
  List<Vehicle>? _vehicles;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = await ApiClient.get('/vehicles') as List;
      if (!mounted) return;
      setState(() {
        _vehicles = [for (final v in data) Vehicle.fromJson(Json.from(v as Map))];
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _edit([Vehicle? vehicle]) async {
    final saved = await Navigator.push<bool>(context, MaterialPageRoute(builder: (_) => VehicleFormScreen(vehicle: vehicle)));
    if (saved == true) _load();
  }

  Future<void> _delete(Vehicle v) async {
    final yes = await confirmAction(context, title: tr('Delete {name}?', {'name': v.name}), message: tr('Your old requests keep the car.'), action: tr('Delete'));
    if (!yes) return;
    try {
      await ApiClient.delete('/vehicles/${v.id}');
      _load();
    } catch (e) {
      showMessage('$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('My garage'))),
      floatingActionButton: FloatingActionButton.extended(onPressed: _edit, icon: const Icon(Icons.add_rounded), label: Text(tr('Add a car'))),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 96), children: [
          if (_error != null) ErrorBanner(_error!),
          if (_vehicles == null && _error == null) const Skeleton(),
          if (_vehicles != null && _vehicles!.isEmpty) EmptyState(icon: Icons.directions_car_outlined, title: tr('No cars yet'), message: tr('Add your car to ask for repairs faster.')),
          for (final v in _vehicles ?? const <Vehicle>[])
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: AppCard(
                highlighted: v.isDefault,
                onTap: () => _edit(v),
                child: Row(children: [
                  v.photoId != null ? PrivateImage(v.photoId!, size: 56) : const CircleAvatar(radius: 28, backgroundColor: AppColors.primarySoft, child: Icon(Icons.directions_car_rounded, color: AppColors.primary)),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(v.name, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                      Text('${v.plate} · ${v.fuel.toLowerCase()}${v.transmission.isEmpty ? '' : ' · ${v.transmission.toLowerCase()}'} · ${v.mileage} km', style: const TextStyle(color: AppColors.textSecondary, fontSize: 13)),
                      if (v.isDefault) Padding(padding: const EdgeInsets.only(top: 4), child: Pill.good(tr('Main car'))),
                    ]),
                  ),
                  IconButton(tooltip: tr('Delete'), onPressed: () => _delete(v), icon: const Icon(Icons.delete_outline_rounded)),
                ]),
              ),
            ),
        ]),
      ),
    );
  }
}

class VehicleFormScreen extends StatefulWidget {
  final Vehicle? vehicle;
  const VehicleFormScreen({super.key, this.vehicle});

  @override
  State<VehicleFormScreen> createState() => _VehicleFormScreenState();
}

class _VehicleFormScreenState extends State<VehicleFormScreen> {
  final _form = GlobalKey<FormState>();
  late final _make = TextEditingController(text: widget.vehicle?.make);
  late final _model = TextEditingController(text: widget.vehicle?.model);
  late final _year = TextEditingController(text: widget.vehicle?.year?.toString());
  late final _plate = TextEditingController(text: widget.vehicle?.plate);
  late final _mileage = TextEditingController(text: widget.vehicle?.mileage.toString());
  late String _fuel = widget.vehicle?.fuel ?? 'PETROL';
  late String? _transmission = widget.vehicle?.transmission.isEmpty ?? true ? null : widget.vehicle!.transmission;
  late bool _default = widget.vehicle?.isDefault ?? false;
  String? _photoId;
  Uint8List? _preview;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _photoId = widget.vehicle?.photoId;
  }

  Future<void> _photo() async {
    final photos = await pickPhotos(context, max: 1);
    if (photos.isEmpty) return;
    try {
      final id = await ApiClient.upload('VEHICLE', photos.first);
      setState(() {
        _photoId = id;
        _preview = photos.first;
      });
    } catch (e) {
      setState(() => _error = '$e');
    }
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final body = {
      'make': _make.text.trim(),
      'model': _model.text.trim(),
      'year': int.parse(_year.text.trim()),
      'licensePlate': _plate.text.trim(),
      'mileage': int.tryParse(_mileage.text.trim()) ?? 0,
      'fuelType': _fuel,
      if (_transmission != null) 'transmission': _transmission,
      'photoId': _photoId,
      'isDefault': _default,
    };
    try {
      await (widget.vehicle == null ? ApiClient.post('/vehicles', body) : ApiClient.patch('/vehicles/${widget.vehicle!.id}', body));
      if (mounted) Navigator.pop(context, true);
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
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.vehicle == null ? tr('Add a car') : tr('Change the car'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          if (_error != null) ErrorBanner(_error!),
          Row(children: [
            if (_preview != null)
              ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(_preview!, width: 72, height: 72, fit: BoxFit.cover))
            else if (_photoId != null)
              PrivateImage(_photoId!, size: 72),
            const SizedBox(width: 12),
            OutlinedButton.icon(onPressed: _photo, icon: const Icon(Icons.add_a_photo_rounded), label: Text(tr('Photo of the car'))),
          ]),
          const SizedBox(height: 16),
          field(_make, tr('Company'), hint: 'Toyota', validator: needed),
          field(_model, tr('Car model'), hint: 'Corolla Altis 1.6', validator: needed),
          field(_year, tr('Year'), type: TextInputType.number,
              validator: (v) {
                final year = int.tryParse((v ?? '').trim());
                return year == null || year < 1950 || year > DateTime.now().year + 1 ? tr('Enter the year of the car.') : null;
              }),
          field(_plate, tr('Number plate'), hint: 'LEA-2345', validator: (v) => (v ?? '').trim().length < 2 ? tr('Enter the registration number.') : null),
          field(_mileage, tr('Mileage (km)'), type: TextInputType.number),
          DropdownButtonFormField<String>(
            initialValue: _fuel,
            decoration: InputDecoration(labelText: tr('Fuel')),
            items: [for (final f in ['PETROL', 'DIESEL', 'CNG', 'HYBRID', 'ELECTRIC']) DropdownMenuItem(value: f, child: Text(tr(f[0] + f.substring(1).toLowerCase())))],
            onChanged: (v) => setState(() => _fuel = v ?? 'PETROL'),
          ),
          const SizedBox(height: 14),
          DropdownButtonFormField<String?>(
            initialValue: _transmission,
            decoration: InputDecoration(labelText: tr('Transmission')),
            items: [
              DropdownMenuItem(value: null, child: Text(tr('Not sure'))),
              DropdownMenuItem(value: 'MANUAL', child: Text(tr('Manual'))),
              DropdownMenuItem(value: 'AUTOMATIC', child: Text(tr('Automatic'))),
            ],
            onChanged: (v) => setState(() => _transmission = v),
          ),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _default, onChanged: (v) => setState(() => _default = v), title: Text(tr('This is my main car'))),
          const SizedBox(height: 8),
          FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? tr('Saving…') : tr('Save'))),
        ]),
      ),
    );
  }
}
