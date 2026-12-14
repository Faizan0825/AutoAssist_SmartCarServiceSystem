import 'dart:typed_data';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/config.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/location.dart';
import '../../core/network/api_client.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import 'auth_screens.dart';

/// A mechanic who is not approved yet: the application form, or the wait for the decision.
class MechanicOnboardingScreen extends StatefulWidget {
  const MechanicOnboardingScreen({super.key});

  @override
  State<MechanicOnboardingScreen> createState() => _MechanicOnboardingScreenState();
}

class _MechanicOnboardingScreenState extends State<MechanicOnboardingScreen> {
  bool _editing = false;
  bool _checking = false;

  @override
  void initState() {
    super.initState();
    Session.refreshProfile().catchError((Object _) => Session.user.value!);
  }

  Future<void> _check() async {
    setState(() => _checking = true);
    try {
      await Session.refreshProfile();
    } catch (e) {
      showMessage('$e');
    }
    if (mounted) setState(() => _checking = false);
  }

  @override
  Widget build(BuildContext context) {
    final user = Session.user.value!;
    if (_editing || user.verificationStatus == 'UNSUBMITTED') {
      return MechanicApplicationScreen(
        onSent: () => setState(() => _editing = false),
        onCancel: user.verificationStatus == 'UNSUBMITTED' ? null : () => setState(() => _editing = false),
      );
    }
    final pending = user.verificationStatus == 'PENDING';
    return Scaffold(
      appBar: AppBar(title: Text(tr('Your application')), actions: [
        const LanguageButton(),
        IconButton(tooltip: tr('Sign out'), onPressed: Session.end, icon: const Icon(Icons.logout_rounded)),
      ]),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        StatusBanner(
          icon: pending ? Icons.hourglass_top_rounded : Icons.report_gmailerrorred_rounded,
          title: pending ? tr('We are checking your application') : tr('Please change your application'),
          message: user.verificationNote.isNotEmpty
              ? user.verificationNote
              : tr('You can send offers as soon as our team has approved your profile.'),
          warning: !pending,
        ),
        const SizedBox(height: 16),
        FilledButton(onPressed: _checking ? null : _check, child: Text(tr('Check the decision'))),
        const SizedBox(height: 12),
        OutlinedButton(onPressed: () => setState(() => _editing = true), child: Text(tr('Change my application'))),
      ]),
    );
  }
}

class MechanicApplicationScreen extends StatefulWidget {
  final VoidCallback onSent;
  final VoidCallback? onCancel;
  const MechanicApplicationScreen({super.key, required this.onSent, this.onCancel});

  @override
  State<MechanicApplicationScreen> createState() => _MechanicApplicationScreenState();
}

class _MechanicApplicationScreenState extends State<MechanicApplicationScreen> {
  final _form = GlobalKey<FormState>();
  final _cnic = TextEditingController();
  final _address = TextEditingController();
  final _experience = TextEditingController();
  final _radius = TextEditingController(text: '15');
  final _workshop = TextEditingController();
  final _bio = TextEditingController();
  final _certificate = TextEditingController();
  final _categories = <String>{};
  final _files = <String, String>{}; // slot -> uploaded file ID
  final _previews = <String, Uint8List>{};
  String _mode = 'MOBILE';
  LatLng? _place;
  bool _busy = false;
  String? _uploading;
  String? _error;

  static const _slots = [
    ('avatar', 'Photo of your face', 'AVATAR'),
    ('CNIC_FRONT', 'CNIC, front', 'IDENTITY'),
    ('CNIC_BACK', 'CNIC, back', 'IDENTITY'),
    ('CNIC_SELFIE', 'You in front of your workshop, holding your CNIC', 'IDENTITY'),
    ('WORKSHOP_PHOTO', 'Workshop photo', 'IDENTITY'),
    ('CERTIFICATE', 'Certificate', 'IDENTITY'),
  ];

  @override
  void initState() {
    super.initState();
    final user = Session.user.value!;
    _address.text = user.address;
    _workshop.text = user.workshopName;
    _bio.text = user.bio;
    _categories.addAll(user.serviceCategories);
    if (user.experienceYears > 0) _experience.text = '${user.experienceYears}';
    if (user.lat != null) _place = LatLng(user.lat!, user.lng!);
  }

  Future<void> _add(String slot, String purpose) async {
    final photos = await pickPhotos(context, max: 1);
    if (photos.isEmpty) return;
    setState(() {
      _uploading = slot;
      _error = null;
    });
    try {
      _files[slot] = await ApiClient.upload(purpose, photos.first);
      _previews[slot] = photos.first;
    } catch (e) {
      _error = '$e';
    }
    if (mounted) setState(() => _uploading = null);
  }

  Future<void> _useGps() async {
    final point = await currentPosition();
    if (point != null && mounted) setState(() => _place = point);
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final config = AppConfig.value!;
    String? problem;
    if (!_files.containsKey('avatar')) {
      problem = tr('Please add a photo of your face.');
    } else if (!_files.containsKey('CNIC_FRONT') || !_files.containsKey('CNIC_BACK')) {
      problem = tr('Please add a photo of the front and the back of your CNIC.');
    } else if (!_files.containsKey('CNIC_SELFIE')) {
      problem = tr('Please add a photo of yourself in front of your workshop, holding your CNIC.');
    } else if (!_files.containsKey('WORKSHOP_PHOTO')) {
      problem = tr('Please add at least one photo of your workshop.');
    } else if (config.requireCertificate && !_files.containsKey('CERTIFICATE')) {
      problem = tr('Please add a photo of your certificate.');
    } else if (_categories.isEmpty) {
      problem = tr('Choose at least one kind of repair.');
    } else if (_place == null) {
      problem = tr('Please tell us where you work.');
    }
    if (problem != null) return setState(() => _error = problem);

    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ApiClient.post('/auth/mechanic-verification', {
        'cnic': _cnic.text.trim(),
        'avatarId': _files['avatar'],
        'documents': [
          for (final kind in ['CNIC_FRONT', 'CNIC_BACK', 'CNIC_SELFIE', 'WORKSHOP_PHOTO', 'CERTIFICATE'])
            if (_files.containsKey(kind)) {'kind': kind, 'fileId': _files[kind]},
        ],
        'address': _address.text.trim(),
        'experienceYears': int.parse(_experience.text.trim()),
        'serviceCategories': _categories.toList(),
        'serviceRadiusKm': int.parse(_radius.text.trim()),
        'workMode': _mode,
        'workshopName': _workshop.text.trim(),
        'coordinates': [_place!.longitude, _place!.latitude],
        'bio': _bio.text.trim(),
        if (_certificate.text.trim().isNotEmpty) 'certificateNumber': _certificate.text.trim(),
      });
      await Session.refreshProfile();
      widget.onSent();
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final config = AppConfig.value!;
    return Scaffold(
      appBar: AppBar(
        title: Text(tr('Become a verified mechanic')),
        leading: widget.onCancel == null ? null : BackButton(onPressed: widget.onCancel),
        actions: [
          if (widget.onCancel == null) IconButton(tooltip: tr('Sign out'), onPressed: Session.end, icon: const Icon(Icons.logout_rounded)),
        ],
      ),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          Text(tr('Only our verification team can see your CNIC and documents.'),
              style: const TextStyle(color: AppColors.textSecondary)),
          const SizedBox(height: 16),
          if (_error != null) ErrorBanner(_error!),
          field(_cnic, tr('CNIC number'), type: TextInputType.number, hint: '35202-1234567-1',
              validator: (v) => (v ?? '').replaceAll(RegExp(r'\D'), '').length == 13 ? null : tr('Enter the 13 digits of your CNIC.')),
          field(_experience, tr('Years of experience'), type: TextInputType.number,
              validator: (v) => int.tryParse((v ?? '').trim()) == null ? tr('Enter a number.') : null),
          field(_address, tr('Address'), validator: (v) => (v ?? '').trim().length < 5 ? tr('Enter your address.') : null),
          Text(tr('How do you work?'), style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          SegmentedButton<String>(
            segments: [
              ButtonSegment(value: 'MOBILE', label: Text(tr('At the customer'))),
              ButtonSegment(value: 'WORKSHOP', label: Text(tr('Workshop'))),
              ButtonSegment(value: 'BOTH', label: Text(tr('Both'))),
            ],
            selected: {_mode},
            onSelectionChanged: (s) => setState(() => _mode = s.first),
          ),
          const SizedBox(height: 14),
          if (_mode != 'MOBILE') field(_workshop, tr('Workshop name'), validator: needed),
          field(_radius, tr('Distance you travel (km)'), type: TextInputType.number,
              validator: (v) {
                final km = int.tryParse((v ?? '').trim());
                return km == null || km < 1 || km > 100 ? tr('Enter a number between 1 and 100.') : null;
              }),
          Text(tr('Where do you work?'), style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            OutlinedButton.icon(onPressed: _useGps, icon: const Icon(Icons.my_location_rounded), label: Text(tr('Use my position'))),
            for (final area in config.areas.where((a) => a.zone.isEmpty).take(8))
              ActionChip(label: Text(area.city), onPressed: () => setState(() => _place = LatLng(area.lat, area.lng))),
          ]),
          if (_place != null) ...[
            const SizedBox(height: 8),
            AppMap(
              center: _place!,
              height: 180,
              pins: [(point: _place!, color: AppColors.primary, icon: Icons.location_on_rounded, label: tr('Your place'))],
              onTap: (point) => setState(() => _place = point),
            ),
            Text(tr('Tap the map to move the pin.'), style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
          ],
          const SizedBox(height: 16),
          Text(tr('What do you repair?'), style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final category in config.categories)
              FilterChip(
                label: Text(categoryName(category.key)),
                selected: _categories.contains(category.key),
                onSelected: (on) => setState(() => on ? _categories.add(category.key) : _categories.remove(category.key)),
              ),
          ]),
          const SizedBox(height: 16),
          field(_bio, tr('About you (optional)'), maxLines: 3, maxLength: 500),
          field(_certificate, tr('Certificate number (optional)')),
          for (final (slot, label, purpose) in _slots)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: AppCard(
                onTap: _uploading == null ? () => _add(slot, purpose) : null,
                child: Row(children: [
                  if (_previews[slot] != null)
                    ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.memory(_previews[slot]!, width: 56, height: 56, fit: BoxFit.cover))
                  else
                    const CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(Icons.add_a_photo_rounded, color: AppColors.primary)),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Text(
                      '${tr(label)}${slot == 'CERTIFICATE' && !config.requireCertificate ? ' (${tr('optional')})' : ''}',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                  if (_uploading == slot)
                    const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2))
                  else if (_files.containsKey(slot))
                    const Icon(Icons.check_circle_rounded, color: AppColors.primary),
                ]),
              ),
            ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: _busy || _uploading != null ? null : _submit,
            child: Text(_busy ? tr('Sending…') : tr('Send for approval')),
          ),
        ]),
      ),
    );
  }
}
