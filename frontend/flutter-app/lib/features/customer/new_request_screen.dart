import 'dart:convert';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/constants/app_colors.dart';
import '../../core/constants/repair_options.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_endpoints.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';

/// Problem, car, then location and price. Returns the id of the new request.
class NewRequestScreen extends StatefulWidget {
  final RepairCategory category;
  const NewRequestScreen({super.key, required this.category});

  @override
  State<NewRequestScreen> createState() => _NewRequestScreenState();
}

class _NewRequestScreenState extends State<NewRequestScreen> {
  static const _maxPhotos = 3;
  static const _maxPhotoBytes = 700 * 1024;
  static const _titles = ['What is the problem?', 'Which car is it?', 'Where, and what price?'];

  final _formKey = GlobalKey<FormState>();
  final _scroll = ScrollController();
  int _step = 0;
  bool _submitting = false;
  String? _error;

  // Problem
  final _symptoms = <String>{};
  final _details = TextEditingController();
  String? _carStarts;
  final _photos = <Uint8List>[];

  // Car
  List<Vehicle>? _vehicles;
  String? _vehicleId; // null means a new car
  final _make = TextEditingController();
  final _model = TextEditingController();
  final _year = TextEditingController();
  final _plate = TextEditingController();
  final _mileage = TextEditingController();
  String _fuel = 'PETROL';

  // Location and price
  final _address = TextEditingController();
  final _phone = TextEditingController(text: Session.user.value?.phone ?? '');
  final _price = TextEditingController();
  Position? _position;
  bool _locating = false;
  int _minutes = 15;

  @override
  void initState() {
    super.initState();
    _loadVehicles();
  }

  @override
  void dispose() {
    for (final c in [_details, _make, _model, _year, _plate, _mileage, _address, _phone, _price]) {
      c.dispose();
    }
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadVehicles() async {
    var vehicles = <Vehicle>[];
    try {
      final data = await ApiClient.get(ApiEndpoints.vehicles);
      vehicles = [for (final v in data) Vehicle.fromJson(v)];
    } on ApiException catch (_) {
      // The customer can still type the car details
    }
    if (!mounted) return;
    setState(() {
      _vehicles = vehicles;
      _vehicleId = vehicles.isEmpty ? null : vehicles.first.id;
    });
  }

  String get _carName {
    for (final v in _vehicles ?? <Vehicle>[]) {
      if (v.id == _vehicleId) return v.name;
    }
    return '${_year.text} ${_make.text} ${_model.text}'.trim();
  }

  void _goTo(int step) {
    setState(() {
      _step = step;
      _error = null;
    });
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  void _next() {
    FocusScope.of(context).unfocus();
    setState(() => _error = null);
    if (_step == 0) {
      if (_symptoms.isEmpty && _details.text.trim().isEmpty) {
        return setState(() => _error = 'Select a symptom or describe the problem.');
      }
      if (_carStarts == null) return setState(() => _error = 'Tell us whether the car starts.');
    }
    if (!_formKey.currentState!.validate()) return;
    if (_step == 1 && _price.text.isEmpty && widget.category.hasPriceGuide) {
      _price.text = '${estimatePrice(widget.category, _carName).suggested}';
    }
    _step < 2 ? _goTo(_step + 1) : _submit();
  }

  Future<void> _submit() async {
    setState(() => _submitting = true);
    try {
      final created = await ApiClient.post(ApiEndpoints.requests, {
        if (_vehicleId != null)
          'vehicleId': _vehicleId
        else
          'vehicle': {
            'make': _make.text.trim(),
            'model': _model.text.trim(),
            'year': int.parse(_year.text),
            'licensePlate': _plate.text.trim(),
            'fuelType': _fuel,
            'mileage': int.tryParse(_mileage.text) ?? 0,
          },
        'serviceCategory': widget.category.value,
        'description': [_symptoms.join(', '), _details.text.trim()].where((s) => s.isNotEmpty).join(' — '),
        'carStarts': _carStarts,
        'mediaUrls': [for (final p in _photos) 'data:image/jpeg;base64,${base64Encode(p)}'],
        'address': _address.text.trim(),
        if (_position != null) 'coordinates': [_position!.longitude, _position!.latitude],
        'contactPhone': _phone.text.trim(),
        'offeredBudget': int.parse(_price.text),
        'expiresInMinutes': _minutes,
      });
      if (!mounted) return;
      final count = created['eligibleMechanicsCount'] as int? ?? 0;
      showMessage(count > 0
          ? 'Sent to $count mechanic${count == 1 ? '' : 's'}'
          : 'No mechanic is available nearby right now. Your request stays open.');
      Navigator.pop(context, RepairRequest.fromJson(created).id);
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _submitting = false;
        });
      }
    }
  }

  Future<void> _addPhoto() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(
            leading: const Icon(Icons.photo_camera_outlined),
            title: const Text('Take a photo'),
            onTap: () => Navigator.pop(context, ImageSource.camera),
          ),
          ListTile(
            leading: const Icon(Icons.photo_library_outlined),
            title: const Text('Choose from gallery'),
            onTap: () => Navigator.pop(context, ImageSource.gallery),
          ),
        ]),
      ),
    );
    if (source == null) return;
    try {
      final file =
          await ImagePicker().pickImage(source: source, maxWidth: 1000, maxHeight: 1000, imageQuality: 65);
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      if (bytes.length > _maxPhotoBytes) {
        showMessage('That picture is too large. Please try another one.');
      } else {
        setState(() => _photos.add(bytes));
      }
    } on PlatformException {
      showMessage('Please allow access to the camera or photos in your phone settings.');
    }
  }

  Future<void> _useGps() async {
    setState(() => _locating = true);
    try {
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
        showMessage('Please allow location access, or just type your address.');
        return;
      }
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(timeLimit: Duration(seconds: 15)),
      );
      if (mounted) setState(() => _position = position);
    } catch (_) {
      showMessage('Could not find your location. Turn on GPS, or just type your address.');
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  void _changePrice(int amount) {
    final next = (int.tryParse(_price.text) ?? 0) + amount;
    _price.text = '${next < 500 ? 500 : next}';
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: _step == 0 && !_submitting,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !_submitting) _goTo(_step - 1);
      },
      child: Scaffold(
        appBar: AppBar(
          title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Step ${_step + 1} of 3',
                style:
                    const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
            Text(_titles[_step]),
          ]),
          leading: IconButton(
            tooltip: _step == 0 ? 'Close' : 'Back',
            icon: Icon(_step == 0 ? Icons.close_rounded : Icons.arrow_back_rounded),
            onPressed: () => Navigator.maybePop(context),
          ),
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(4),
            child: LinearProgressIndicator(value: (_step + 1) / 3, backgroundColor: AppColors.border),
          ),
        ),
        body: Form(
          key: _formKey,
          autovalidateMode: AutovalidateMode.onUserInteractionIfError,
          child: SingleChildScrollView(
            controller: _scroll,
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: switch (_step) { 0 => _problemStep(), 1 => _carStep(), _ => _priceStep() },
            ),
          ),
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              if (_error != null) ErrorBanner(_error!),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _submitting || (_step == 1 && _vehicles == null) ? null : _next,
                  child: Text(_step < 2 ? 'Next' : (_submitting ? 'Sending…' : 'Send to mechanics')),
                ),
              ),
            ]),
          ),
        ),
      ),
    );
  }

  List<Widget> _problemStep() => [
        Row(children: [
          Icon(widget.category.icon, color: AppColors.primary),
          const SizedBox(width: 10),
          Expanded(
            child: Text('${widget.category.label}: tap everything you notice',
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          ),
        ]),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 4, children: [
          for (final symptom in widget.category.symptoms)
            FilterChip(
              label: Text(symptom),
              selected: _symptoms.contains(symptom),
              onSelected: (on) => setState(() {
                on ? _symptoms.add(symptom) : _symptoms.remove(symptom);
                _error = null;
              }),
            ),
        ]),
        const SizedBox(height: 16),
        TextField(
          controller: _details,
          minLines: 3,
          maxLines: 6,
          maxLength: 1000,
          textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(
            labelText: 'Tell us more in your own words',
            alignLabelWithHint: true,
            hintText: 'When did it start? Any noise, smell or warning light?',
            counterText: '',
          ),
        ),
        const SectionTitle('Does the car start?'),
        SegmentedButton<String>(
          showSelectedIcon: false,
          emptySelectionAllowed: true,
          segments: const [
            ButtonSegment(value: 'YES', label: Text('Yes')),
            ButtonSegment(value: 'SOMETIMES', label: Text('Sometimes')),
            ButtonSegment(value: 'NO', label: Text('No')),
          ],
          selected: {if (_carStarts != null) _carStarts!},
          onSelectionChanged: (value) => setState(() {
            _carStarts = value.firstOrNull;
            _error = null;
          }),
        ),
        const SectionTitle('Add photos if you can (optional)'),
        Wrap(spacing: 10, runSpacing: 10, children: [
          for (final photo in _photos)
            Stack(children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: Image.memory(photo, width: 84, height: 84, fit: BoxFit.cover),
              ),
              Positioned(
                right: 0,
                top: 0,
                child: IconButton.filled(
                  tooltip: 'Remove photo',
                  visualDensity: VisualDensity.compact,
                  iconSize: 16,
                  style: IconButton.styleFrom(backgroundColor: AppColors.secondary),
                  onPressed: () => setState(() => _photos.remove(photo)),
                  icon: const Icon(Icons.close_rounded),
                ),
              ),
            ]),
          if (_photos.length < _maxPhotos)
            OutlinedButton(
              style: OutlinedButton.styleFrom(fixedSize: const Size(84, 84), padding: EdgeInsets.zero),
              onPressed: _addPhoto,
              child: const Icon(Icons.add_a_photo_outlined, semanticLabel: 'Add a photo'),
            ),
        ]),
      ];

  List<Widget> _carStep() {
    final vehicles = _vehicles;
    if (vehicles == null) return [const LinearProgressIndicator()];
    String? required(String? value) => (value ?? '').trim().isEmpty ? 'Required' : null;

    return [
      for (final vehicle in vehicles)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: AppCard(
            highlighted: vehicle.id == _vehicleId,
            onTap: () => setState(() {
              _vehicleId = vehicle.id;
              _price.clear();
            }),
            child: Row(children: [
              const Icon(Icons.directions_car_filled_rounded, color: AppColors.primary),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(vehicle.name, style: const TextStyle(fontWeight: FontWeight.w800)),
                  Text('${vehicle.plate} · ${vehicle.fuel}', style: const TextStyle(color: AppColors.textSecondary)),
                ]),
              ),
              if (vehicle.id == _vehicleId) const Icon(Icons.check_circle_rounded, color: AppColors.primary),
            ]),
          ),
        ),
      if (vehicles.isNotEmpty)
        AppCard(
          highlighted: _vehicleId == null,
          onTap: () => setState(() {
            _vehicleId = null;
            _price.clear();
          }),
          child: const Row(children: [
            Icon(Icons.add_rounded),
            SizedBox(width: 14),
            Text('Another car', style: TextStyle(fontWeight: FontWeight.w800)),
          ]),
        ),
      if (_vehicleId == null) ...[
        const SizedBox(height: 18),
        TextFormField(
          controller: _make,
          textCapitalization: TextCapitalization.words,
          validator: required,
          decoration: const InputDecoration(labelText: 'Car company', hintText: 'Toyota'),
        ),
        const SizedBox(height: 14),
        TextFormField(
          controller: _model,
          textCapitalization: TextCapitalization.words,
          validator: required,
          decoration: const InputDecoration(labelText: 'Car model', hintText: 'Corolla Altis 1.6'),
        ),
        const SizedBox(height: 14),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: TextFormField(
              controller: _year,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              validator: (v) {
                final year = int.tryParse(v ?? '') ?? 0;
                return year < 1950 || year > 2030 ? 'Enter the year' : null;
              },
              decoration: const InputDecoration(labelText: 'Year', hintText: '2021'),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: TextFormField(
              controller: _plate,
              textCapitalization: TextCapitalization.characters,
              validator: (v) => (v ?? '').trim().length < 2 ? 'Required' : null,
              decoration: const InputDecoration(labelText: 'Number plate', hintText: 'LEA-2345'),
            ),
          ),
        ]),
        const SizedBox(height: 14),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: DropdownButtonFormField<String>(
              initialValue: _fuel,
              decoration: const InputDecoration(labelText: 'Fuel'),
              items: const [
                DropdownMenuItem(value: 'PETROL', child: Text('Petrol')),
                DropdownMenuItem(value: 'DIESEL', child: Text('Diesel')),
                DropdownMenuItem(value: 'HYBRID', child: Text('Hybrid')),
                DropdownMenuItem(value: 'ELECTRIC', child: Text('Electric')),
              ],
              onChanged: (value) => _fuel = value!,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: TextFormField(
              controller: _mileage,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: const InputDecoration(labelText: 'Km driven (optional)'),
            ),
          ),
        ]),
      ],
    ];
  }

  List<Widget> _priceStep() {
    final estimate = estimatePrice(widget.category, _carName);
    return [
      TextFormField(
        controller: _address,
        textCapitalization: TextCapitalization.words,
        validator: (v) => (v ?? '').trim().isEmpty ? 'Enter your location' : null,
        decoration: const InputDecoration(
          labelText: 'Where is the car?',
          hintText: 'Street, area and city',
          prefixIcon: Icon(Icons.place_outlined),
        ),
      ),
      Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: _locating ? null : (_position == null ? _useGps : () => setState(() => _position = null)),
          icon: Icon(_position == null ? Icons.my_location_rounded : Icons.check_circle_rounded, size: 18),
          label: Text(_locating
              ? 'Finding you…'
              : _position == null
                  ? 'Share my exact location'
                  : 'Exact location added. Tap to remove'),
        ),
      ),
      const SizedBox(height: 6),
      TextFormField(
        controller: _phone,
        keyboardType: TextInputType.phone,
        validator: (v) => (v ?? '').trim().length < 8 ? 'Enter a valid phone number' : null,
        decoration:
            const InputDecoration(labelText: 'Phone number for the mechanic', prefixIcon: Icon(Icons.phone_outlined)),
      ),
      const SizedBox(height: 22),
      Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(color: AppColors.primarySoft, borderRadius: BorderRadius.circular(20)),
        child: Column(children: [
          const Text('How much do you want to pay?',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.primaryText)),
          const SizedBox(height: 2),
          const Text('Mechanics can accept this or send their own price.',
              textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: AppColors.primaryText)),
          const SizedBox(height: 14),
          Row(children: [
            IconButton.filledTonal(
                tooltip: 'Lower by 500', onPressed: () => _changePrice(-500), icon: const Icon(Icons.remove_rounded)),
            const SizedBox(width: 10),
            Expanded(
              child: TextFormField(
                controller: _price,
                textAlign: TextAlign.center,
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900),
                validator: (v) => (int.tryParse(v ?? '') ?? 0) <= 0 ? 'Enter a price' : null,
                decoration: const InputDecoration(prefixText: 'Rs. ', hintText: '0'),
              ),
            ),
            const SizedBox(width: 10),
            IconButton.filledTonal(
                tooltip: 'Raise by 500', onPressed: () => _changePrice(500), icon: const Icon(Icons.add_rounded)),
          ]),
          if (widget.category.hasPriceGuide) ...[
            const SizedBox(height: 12),
            Text(
              'Rough guide: ${rupees(estimate.min)} to ${rupees(estimate.max)}. The real cost depends on the repair.',
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, color: AppColors.primaryText),
            ),
          ],
        ]),
      ),
      const SectionTitle('How long can mechanics send offers?'),
      SegmentedButton<int>(
        showSelectedIcon: false,
        segments: const [
          ButtonSegment(value: 15, label: Text('15 min')),
          ButtonSegment(value: 30, label: Text('30 min')),
          ButtonSegment(value: 60, label: Text('1 hour')),
        ],
        selected: {_minutes},
        onSelectionChanged: (value) => setState(() => _minutes = value.first),
      ),
      const SectionTitle('Check your request'),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_carName, style: const TextStyle(fontWeight: FontWeight.w800)),
          Text([
            widget.category.label,
            ..._symptoms,
            if (_details.text.trim().isNotEmpty) _details.text.trim(),
          ].join(' · ')),
          const SizedBox(height: 8),
          carStartsPill(_carStarts),
        ]),
      ),
    ];
  }
}
