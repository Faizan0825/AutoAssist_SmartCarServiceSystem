import 'dart:typed_data';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/config.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/location.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import 'request_screen.dart';

const emergencyCategory = 'EMERGENCY_ROADSIDE_ASSISTANCE';

/// The place a customer works from; the home screen can change it.
class PlaceChoice {
  static final ValueNotifier<({String label, LatLng point})?> current = ValueNotifier(null);
}

/// Four steps: the problem, the car, the place and the price, and a last look.
/// In emergency mode the problem is a roadside breakdown, so the place is required and the price is optional.
class NewRequestScreen extends StatefulWidget {
  final String? category;
  final bool emergency;
  final List<Vehicle> vehicles;

  /// Filled in when the request starts from a car check.
  final String? vehicleId;
  final String details;
  final String? diagnosisId;
  final bool urgent;
  const NewRequestScreen({super.key, this.category, this.emergency = false, this.vehicles = const [], this.vehicleId, this.details = '', this.diagnosisId, this.urgent = false});

  @override
  State<NewRequestScreen> createState() => _NewRequestScreenState();
}

class _NewRequestScreenState extends State<NewRequestScreen> {
  static const _newCar = 'new';
  static const _makes = ['Toyota', 'Honda', 'Suzuki', 'Kia', 'Hyundai', 'Changan', 'MG', 'Haval', 'Daihatsu', 'Nissan'];

  final _problemForm = GlobalKey<FormState>();
  final _carForm = GlobalKey<FormState>();
  final _placeForm = GlobalKey<FormState>();
  final _details = TextEditingController();
  final _make = TextEditingController();
  final _model = TextEditingController();
  final _year = TextEditingController();
  final _plate = TextEditingController();
  final _mileage = TextEditingController();
  final _address = TextEditingController();
  final _landmark = TextEditingController();
  final _phone = TextEditingController();
  final _offer = TextEditingController();

  int _step = 0;
  late List<Vehicle> _vehicles = widget.vehicles;
  late String _vehicleId = widget.vehicleId ?? (_vehicles.where((v) => v.isDefault).firstOrNull ?? _vehicles.firstOrNull)?.id ?? _newCar;
  String _fuel = 'PETROL';
  late String? _category = widget.emergency ? emergencyCategory : widget.category;
  final _symptoms = <String>{};
  String? _carStarts;
  String? _canDrive;
  final _photos = <Uint8List>[];
  LatLng? _point;
  String _area = '';
  bool _findingAddress = false;

  /// Only the answer for the last chosen point fills in the address.
  int _addressLookup = 0;
  int _minutes = 30;
  ({num low, num high, num? minOffer})? _guide;
  bool _busy = false;
  bool _locating = false;
  String? _error;

  bool get _emergency => widget.emergency;
  List<String> get _stepNames => _emergency ? ['Problem', 'Car', 'Place', 'Send'] : ['Problem', 'Car', 'Place and price', 'Send'];

  @override
  void initState() {
    super.initState();
    final user = Session.user.value!;
    _phone.text = formatPhone(user.phone);
    _details.text = widget.details;
    final place = PlaceChoice.current.value;
    if (place != null) {
      _point = place.point;
      _area = place.label;
    }
    if (_vehicles.isEmpty) _loadVehicles();
    if (_category != null) _loadGuide(_category!);
    final first = AppConfig.value!.minOfferMinutes;
    if (_minutes < first) _minutes = first;
    if (_emergency) _useGps();
  }

  Future<void> _loadVehicles() async {
    try {
      final data = await ApiClient.get('/vehicles') as List;
      if (!mounted) return;
      setState(() {
        _vehicles = [for (final v in data) Vehicle.fromJson(Json.from(v as Map))];
        _vehicleId = (_vehicles.where((v) => v.isDefault).firstOrNull ?? _vehicles.firstOrNull)?.id ?? _newCar;
      });
    } catch (_) {
      // The form still works with a new car
    }
  }

  Future<void> _loadGuide(String category) async {
    try {
      final data = await ApiClient.get('/requests/price-guide?category=$category${_point == null ? '' : '&lng=${_point!.longitude}&lat=${_point!.latitude}'}');
      if (!mounted || _category != category) return;
      setState(() => _guide = data is Map ? (low: data['low'] as num, high: data['high'] as num, minOffer: data['minOffer'] as num?) : null);
    } catch (_) {
      // No guide is shown
    }
  }

  Future<void> _useGps() async {
    setState(() => _locating = true);
    final point = await currentPosition();
    if (!mounted) return;
    setState(() => _locating = false);
    if (point != null) _choose(point);
  }

  /// Puts the pin on [point] and fills in the address of that place; the customer can still change it.
  Future<void> _choose(LatLng point) async {
    final ticket = ++_addressLookup;
    setState(() {
      _point = point;
      _findingAddress = true;
    });
    if (_category != null) _loadGuide(_category!);
    try {
      final data = await ApiClient.get('/places/address?lat=${point.latitude}&lng=${point.longitude}');
      if (!mounted || ticket != _addressLookup || data is! Map) return;
      _address.text = data['address'] as String;
      if ((data['area'] as String? ?? '').isNotEmpty) _area = data['area'] as String;
    } catch (_) {
      // The customer types the address
    } finally {
      if (mounted && ticket == _addressLookup) setState(() => _findingAddress = false);
    }
  }

  void _next() {
    setState(() => _error = null);
    switch (_step) {
      case 0:
        if (_category == null) return setState(() => _error = tr('Please choose what the problem is with.'));
        if (!_problemForm.currentState!.validate()) return;
        if (_symptoms.isEmpty && _details.text.trim().isEmpty) return setState(() => _error = tr('Please select a symptom or describe the problem.'));
        if (_carStarts == null && !_emergency) return setState(() => _error = tr('Please tell us whether the car starts.'));
      case 1:
        if (_vehicleId == _newCar && !_carForm.currentState!.validate()) return;
      case 2:
        if (!_placeForm.currentState!.validate()) return;
        if (_emergency && _point == null) return setState(() => _error = tr('Please share your position so that help can find you.'));
        if (!_emergency && _offer.text.trim().isEmpty && _guide != null) _offer.text = '${_guide!.low.round()}';
    }
    setState(() => _step++);
  }

  String get _carName {
    final saved = _vehicles.where((v) => v.id == _vehicleId).firstOrNull;
    return saved?.name ?? '${_year.text} ${_make.text} ${_model.text}'.trim();
  }

  Future<void> _send() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final ids = [for (final bytes in _photos) await ApiClient.upload('REQUEST', bytes)];
      final saved = _vehicles.where((v) => v.id == _vehicleId).firstOrNull;
      final description = [..._symptoms, _details.text.trim()].where((s) => s.isNotEmpty).join(' — ');
      final data = await ApiClient.post('/requests', {
        if (saved != null)
          'vehicleId': saved.id
        else
          'vehicle': {
            'make': _make.text.trim(),
            'model': _model.text.trim(),
            'year': int.parse(_year.text.trim()),
            'licensePlate': _plate.text.trim(),
            'mileage': int.tryParse(_mileage.text.trim()) ?? 0,
            'fuelType': _fuel,
          },
        'serviceCategory': _category,
        'description': description,
        if (_carStarts != null) 'carStarts': _carStarts,
        if (_canDrive != null) 'canDrive': _canDrive == 'YES',
        'urgency': _emergency || widget.urgent ? 'URGENT' : 'NORMAL',
        if (widget.diagnosisId != null) 'diagnosisId': widget.diagnosisId,
        'isEmergency': _emergency,
        'address': _address.text.trim(),
        if (_area.isNotEmpty) 'area': _area,
        if (_landmark.text.trim().isNotEmpty) 'landmark': _landmark.text.trim(),
        if (_point != null) 'coordinates': [_point!.longitude, _point!.latitude],
        'contactPhone': _phone.text.trim(),
        'attachmentIds': ids,
        if (_offer.text.trim().isNotEmpty) 'offeredBudget': int.parse(_offer.text.trim()),
        'expiresInMinutes': _minutes,
      });
      final request = RepairRequest.fromJson(Json.from(data as Map));
      if (!mounted) return;
      Navigator.pushReplacement(context, MaterialPageRoute<void>(builder: (_) => RequestScreen(requestId: request.id, notified: request.eligibleMechanics)));
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = '$e';
          _busy = false;
        });
      }
    }
  }

  void _stepOffer(int by) {
    final now = int.tryParse(_offer.text.trim()) ?? _guide?.low.round() ?? 0;
    setState(() => _offer.text = '${(now + by).clamp(500, 10000000)}');
  }

  @override
  Widget build(BuildContext context) {
    final config = AppConfig.value!;
    final category = _category == null ? null : config.category(_category!);
    final titles = _emergency
        ? ['What happened?', 'Which car?', 'Where are you?', 'Ask for help']
        : ['What is the problem?', 'Which car needs help?', 'Where are you, and what will you pay?', 'Check and send'];
    return Scaffold(
      appBar: AppBar(
        title: Text(tr(_emergency ? 'Roadside emergency' : 'New request')),
        leading: BackButton(onPressed: () => _step == 0 ? Navigator.pop(context) : setState(() {
              _step--;
              _error = null;
            })),
      ),
      // A new key per step: every step starts at the top
      body: ListView(key: ValueKey(_step), padding: const EdgeInsets.all(20), children: [
        Row(children: [
          for (var i = 0; i < 4; i++)
            Expanded(
              child: Container(
                height: 6,
                margin: const EdgeInsetsDirectional.only(end: 4),
                decoration: BoxDecoration(color: i <= _step ? AppColors.primary : AppColors.border, borderRadius: BorderRadius.circular(3)),
              ),
            ),
        ]),
        const SizedBox(height: 6),
        Text(tr('Step {n} of 4: {name}', {'n': _step + 1, 'name': tr(_stepNames[_step])}), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
        const SizedBox(height: 12),
        Text(tr(titles[_step]), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
        const SizedBox(height: 16),
        if (_emergency && _step == 0) const _EmergencyNotice(),
        if (_error != null) ErrorBanner(_error!),
        switch (_step) {
          0 => _problem(config, category),
          1 => _car(),
          2 => _place(config),
          _ => _review(),
        },
        const SizedBox(height: 8),
        FilledButton(
          onPressed: _busy ? null : (_step == 3 ? _send : _next),
          child: Text(_step == 3 ? (_busy ? tr('Sending to mechanics…') : tr(_emergency ? 'Ask for help now' : 'Find mechanics')) : tr('Next')),
        ),
      ]),
    );
  }

  Widget _problem(AppConfig config, Category? category) {
    return Form(
      key: _problemForm,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (!_emergency)
          GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.05,
            children: [
              for (final c in config.categories.where((c) => !c.isEmergency))
                InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () {
                    if (_category == c.key) return;
                    setState(() {
                      _category = c.key;
                      _symptoms.clear();
                      _guide = null;
                    });
                    _loadGuide(c.key);
                  },
                  child: Container(
                    padding: const EdgeInsets.all(6),
                    decoration: BoxDecoration(
                      color: _category == c.key ? AppColors.primarySoft : Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: _category == c.key ? AppColors.primary : AppColors.border, width: _category == c.key ? 2 : 1),
                    ),
                    child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                      Icon(categoryIcon(c.key), color: AppColors.primary),
                      const SizedBox(height: 6),
                      Text(categoryName(c.key), textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                    ]),
                  ),
                ),
            ],
          ),
        if (category != null && category.symptoms.isNotEmpty) ...[
          SectionTitle(_emergency ? 'What is happening?' : 'What is happening?'),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final s in category.symptoms)
              FilterChip(
                label: Text(Lang.isUrdu && s.ur.isNotEmpty ? s.ur : s.en),
                selected: _symptoms.contains(s.en),
                onSelected: (on) => setState(() => on ? _symptoms.add(s.en) : _symptoms.remove(s.en)),
              ),
          ]),
        ],
        const SizedBox(height: 16),
        field(_details, tr('Describe the problem'), maxLines: 3, maxLength: 1000, hint: tr('When did it start? Any noise, smell or warning light?')),
        if (!_emergency) ...[
          Text(tr('Does the car start?'), style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          SegmentedButton<String>(
            emptySelectionAllowed: true,
            segments: [
              ButtonSegment(value: 'YES', label: Text(tr('Yes'))),
              ButtonSegment(value: 'SOMETIMES', label: FittedBox(fit: BoxFit.scaleDown, child: Text(tr('Sometimes')))),
              ButtonSegment(value: 'NO', label: Text(tr('No'))),
            ],
            selected: {if (_carStarts != null) _carStarts!},
            onSelectionChanged: (s) => setState(() => _carStarts = s.firstOrNull),
          ),
          const SizedBox(height: 16),
          Text(tr('Can you drive it to a workshop?'), style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          SegmentedButton<String>(
            emptySelectionAllowed: true,
            segments: [
              ButtonSegment(value: 'YES', label: Text(tr('Yes'))),
              ButtonSegment(value: 'NO', label: Text(tr('No'))),
            ],
            selected: {if (_canDrive != null) _canDrive!},
            onSelectionChanged: (s) => setState(() => _canDrive = s.firstOrNull),
          ),
          const SizedBox(height: 16),
        ],
        Text(tr('Photos (optional, up to 6)'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (var i = 0; i < _photos.length; i++)
            Stack(children: [
              ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(_photos[i], width: 72, height: 72, fit: BoxFit.cover)),
              PositionedDirectional(
                top: 0,
                end: 0,
                child: InkWell(
                  onTap: () => setState(() => _photos.removeAt(i)),
                  child: const CircleAvatar(radius: 11, backgroundColor: AppColors.secondary, child: Icon(Icons.close, size: 14, color: Colors.white)),
                ),
              ),
            ]),
          if (_photos.length < 6)
            OutlinedButton.icon(
              onPressed: () async {
                final more = await pickPhotos(context, max: 6 - _photos.length);
                setState(() => _photos.addAll(more));
              },
              icon: const Icon(Icons.add_a_photo_rounded),
              label: Text(tr('Add photos')),
            ),
        ]),
      ]),
    );
  }

  Widget _car() {
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final v in _vehicles)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: AppCard(
            highlighted: _vehicleId == v.id,
            onTap: () => setState(() => _vehicleId = v.id),
            child: Row(children: [
              const Icon(Icons.directions_car_rounded, color: AppColors.primary),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(v.name, style: const TextStyle(fontWeight: FontWeight.w800)),
                  Text('${v.plate} · ${v.fuel.toLowerCase()} · ${v.mileage} km', style: const TextStyle(color: AppColors.textSecondary, fontSize: 13)),
                ]),
              ),
              if (_vehicleId == v.id) const Icon(Icons.check_circle_rounded, color: AppColors.primary),
            ]),
          ),
        ),
      if (_vehicles.isNotEmpty)
        OutlinedButton.icon(
          onPressed: () => setState(() => _vehicleId = _newCar),
          icon: const Icon(Icons.add_rounded),
          label: Text(tr('Another car')),
        ),
      if (_vehicleId == _newCar) ...[
        const SizedBox(height: 14),
        Form(
          key: _carForm,
          child: Column(children: [
            Autocomplete<String>(
              optionsBuilder: (value) => _makes.where((m) => m.toLowerCase().startsWith(value.text.toLowerCase())),
              onSelected: (v) => _make.text = v,
              fieldViewBuilder: (context, controller, focus, _) => Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: TextFormField(
                  controller: controller,
                  focusNode: focus,
                  onChanged: (v) => _make.text = v,
                  decoration: InputDecoration(labelText: tr('Company')),
                  validator: (v) => needed(v),
                ),
              ),
            ),
            field(_model, tr('Car model'), hint: 'Corolla Altis 1.6', validator: needed),
            field(_year, tr('Year'), type: TextInputType.number, hint: '2021',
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
            const SizedBox(height: 8),
            Text(tr('This car will be saved in your garage for next time.'), style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
          ]),
        ),
      ],
    ]);
  }

  Widget _place(AppConfig config) {
    final fallback = config.areas.firstOrNull;
    final center = _point ?? (fallback == null ? const LatLng(30.3753, 69.3451) : LatLng(fallback.lat, fallback.lng));
    return Form(
      key: _placeForm,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        AppMap(
          center: center,
          zoom: _point == null ? 11 : 15,
          height: 220,
          pins: [if (_point != null) (point: _point!, color: AppColors.danger, icon: Icons.location_on_rounded, label: tr('Your place'))],
          onTap: _choose,
        ),
        const SizedBox(height: 6),
        Text(_findingAddress ? tr('Finding the address…') : tr('Tap the map to place the pin where your car is.'),
            style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          FilledButton.icon(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
            onPressed: _locating ? null : _useGps,
            icon: const Icon(Icons.my_location_rounded),
            label: Text(_locating ? tr('Finding you…') : tr('Use my GPS')),
          ),
          for (final area in config.areas.where((a) => a.zone.isEmpty).take(6))
            ActionChip(
              label: Text(area.city),
              onPressed: () {
                _choose(LatLng(area.lat, area.lng));
                _area = area.label;
              },
            ),
        ]),
        const SizedBox(height: 16),
        field(_address, tr('Address'), hint: tr('Street, area and city'), validator: (v) => (v ?? '').trim().length < 3 ? tr('Please tell us where you are.') : null),
        field(_landmark, tr('Landmark (optional)'), hint: tr('Opposite the petrol station')),
        field(_phone, tr('Mobile number for the mechanic'), type: TextInputType.phone,
            validator: (v) => RegExp(r'^(\+?92|0)?[\s-]?3\d{2}[\s-]?\d{7}$').hasMatch((v ?? '').trim()) ? null : tr('Enter a Pakistani mobile number, for example 0300 1234567.')),
        Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: Text(tr('Only the mechanic you book can see your number and exact address.'), style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
        ),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(color: AppColors.primarySoft, borderRadius: BorderRadius.circular(18)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(tr(_emergency ? 'Your price (optional)' : 'Offer your price'), textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primaryText)),
            Text(
              _guide != null ? tr('Usual price {low} to {high}', {'low': rupees(_guide!.low), 'high': rupees(_guide!.high)}) : tr('Mechanics can accept your price or suggest their own.'),
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.primaryText, fontSize: 12),
            ),
            const SizedBox(height: 10),
            Row(children: [
              OutlinedButton(onPressed: () => _stepOffer(-500), child: const Text('−500')),
              const SizedBox(width: 8),
              Expanded(
                child: TextFormField(
                  controller: _offer,
                  keyboardType: TextInputType.number,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
                  decoration: InputDecoration(prefixText: 'Rs. ', hintText: _emergency ? tr('Any') : null),
                  validator: (v) {
                    final text = (v ?? '').trim();
                    if (text.isEmpty) return _emergency || _guide != null ? null : tr('Enter your price in rupees.');
                    return int.tryParse(text) == null || int.parse(text) < 1 ? tr('Enter a whole number of rupees.') : null;
                  },
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton(onPressed: () => _stepOffer(500), child: const Text('+500')),
            ]),
            // Mechanics can't take a price below the lowest allowed offer
            ValueListenableBuilder(
              valueListenable: _offer,
              builder: (context, value, _) {
                final min = _guide?.minOffer;
                final price = int.tryParse(value.text.trim());
                if (min == null || price == null || price < 1 || price >= min) return const SizedBox.shrink();
                return Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    tr("Mechanics here can't go below {price} for this repair, so they will send their own price.", {'price': rupees(min)}),
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: AppColors.warningText, fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                );
              },
            ),
            const SizedBox(height: 12),
            Text(tr('Collect offers for'), style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.primaryText)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, children: [
              for (final minutes in [15, 30, 60, 120, 360, 1440].where((m) => m >= config.minOfferMinutes && m <= config.maxOfferMinutes))
                ChoiceChip(label: Text(duration(minutes)), selected: _minutes == minutes, onSelected: (_) => setState(() => _minutes = minutes)),
            ]),
          ]),
        ),
      ]),
    );
  }

  Widget _review() {
    Widget line(String label, String value) => value.isEmpty
        ? const SizedBox.shrink()
        : Padding(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(width: 110, child: Text(label, style: const TextStyle(color: AppColors.textSecondary))),
              Expanded(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w600))),
            ]),
          );
    return AppCard(
      child: Column(children: [
        line(tr('Problem'), '${categoryName(_category ?? '')}: ${[..._symptoms, _details.text.trim()].where((s) => s.isNotEmpty).join(', ')}'),
        line(tr('Car'), _carName),
        if (_carStarts != null) line(tr('Car starts'), tr({'YES': 'Yes', 'SOMETIMES': 'Sometimes', 'NO': 'No'}[_carStarts]!)),
        line(tr('Photos'), _photos.isEmpty ? '' : '${_photos.length}'),
        line(tr('Address'), [_address.text.trim(), _landmark.text.trim()].where((s) => s.isNotEmpty).join(', ')),
        line(tr('Position'), _point == null ? tr('Not shared') : tr('Pin on the map')),
        line(tr('Your price'), _offer.text.trim().isEmpty ? '' : rupees(int.tryParse(_offer.text.trim()))),
        line(tr('Offers for'), duration(_minutes)),
      ]),
    );
  }
}

class _EmergencyNotice extends StatelessWidget {
  const _EmergencyNotice();

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: AppColors.dangerSoft, borderRadius: BorderRadius.circular(16)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(tr('This is not the police or an ambulance.'), style: const TextStyle(color: AppColors.danger, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Text(tr('If somebody is in danger, call the emergency services first.')),
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final (number, label) in [('1122', 'Rescue 1122'), ('15', 'Police 15'), ('130', 'Motorway police 130')])
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), foregroundColor: AppColors.danger),
                  onPressed: () => callPhone(number),
                  icon: const Icon(Icons.call_rounded, size: 18),
                  label: Text(tr(label)),
                ),
            ]),
          ]),
        ),
      );
}
