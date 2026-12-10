import 'package:material_ui/material_ui.dart';
import '../../core/config.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';
import '../auth/auth_screens.dart';
import '../parts/parts_screen.dart';
import '../shared/booking_panel.dart';

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  @override
  void initState() {
    super.initState();
    Session.refreshProfile().catchError((Object _) => Session.user.value!);
  }

  Future<void> _photo() async {
    final photos = await pickPhotos(context, max: 1);
    if (photos.isEmpty) return;
    try {
      final id = await ApiClient.upload('AVATAR', photos.first);
      await ApiClient.patch('/auth/profile', {'avatarId': id});
      await Session.refreshProfile();
    } catch (e) {
      showMessage('$e');
    }
  }

  Future<void> _setLanguage(String code) async {
    await Lang.set(code);
    try {
      await ApiClient.patch('/auth/profile', {'language': code});
      await Session.refreshProfile();
    } catch (_) {
      // The language is saved on this phone anyway
    }
  }

  void _open(Widget page) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder(
      valueListenable: Session.user,
      builder: (context, user, _) {
        if (user == null) return const SizedBox.shrink();
        final needsContact = !user.emailVerified || !user.phoneVerified;
        Widget tile(IconData icon, String text, VoidCallback onTap, {String? subtitle}) => Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                onTap: onTap,
                child: Row(children: [
                  Icon(icon, color: AppColors.primary),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(tr(text), style: const TextStyle(fontWeight: FontWeight.w700)),
                      if (subtitle != null) Text(subtitle, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                    ]),
                  ),
                  const Icon(Icons.chevron_right_rounded),
                ]),
              ),
            );
        return Scaffold(
          appBar: AppBar(title: Text(tr('Account'))),
          body: ListView(padding: const EdgeInsets.all(16), children: [
            AppCard(
              child: Row(children: [
                InkWell(onTap: _photo, child: Avatar(user.name, radius: 32, fileId: user.avatarId)),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(user.name, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                    Text(user.email, style: const TextStyle(color: AppColors.textSecondary)),
                    Text(formatPhone(user.phone), style: const TextStyle(color: AppColors.textSecondary)),
                    if (user.isMechanic) Padding(padding: const EdgeInsets.only(top: 4), child: RatingText(user)),
                  ]),
                ),
              ]),
            ),
            if (user.role == 'ADMIN')
              Padding(padding: const EdgeInsets.only(top: 12), child: StatusBanner(icon: Icons.admin_panel_settings_rounded, title: tr('Staff account'), message: tr('Staff work in the web portal.'))),
            if (needsContact) ...[
              const SizedBox(height: 12),
              StatusBanner(
                icon: Icons.mark_email_unread_rounded,
                title: tr('Confirm your contact details'),
                message: tr('Some features need a confirmed email address and mobile number.'),
                warning: true,
              ),
            ],
            const SizedBox(height: 16),
            tile(Icons.edit_rounded, 'Profile', () => _open(const ProfileScreen())),
            tile(Icons.verified_user_outlined, 'Confirm your contact details', () => _open(const VerifyContactScreen()),
                subtitle: '${user.emailVerified ? '✓' : '✗'} ${tr('Email')}   ${user.phoneVerified ? '✓' : '✗'} ${tr('Mobile number')}'),
            tile(Icons.settings_rounded, 'Spare parts', () => _open(const PartsScreen())),
            if (user.isCustomer) tile(Icons.receipt_long_rounded, 'My invoices', () => _open(const InvoicesScreen())),
            tile(Icons.notifications_active_outlined, 'Notification settings', () => _open(const NotificationSettingsScreen())),
            tile(Icons.support_agent_rounded, 'Help and support', () => _open(const SupportScreen())),
            if (AppConfig.value!.languages.contains('ur'))
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AppCard(
                  child: Row(children: [
                    const Icon(Icons.translate_rounded, color: AppColors.primary),
                    const SizedBox(width: 14),
                    Expanded(child: Text(tr('Language'), style: const TextStyle(fontWeight: FontWeight.w700))),
                    SegmentedButton<String>(
                      segments: const [ButtonSegment(value: 'en', label: Text('English')), ButtonSegment(value: 'ur', label: Text('اردو'))],
                      selected: {Lang.code.value},
                      onSelectionChanged: (s) => _setLanguage(s.first),
                    ),
                  ]),
                ),
              ),
            tile(Icons.lock_outline_rounded, 'Password', () => _open(const PasswordScreen())),
            tile(Icons.description_outlined, 'Terms', () => _open(const LegalScreen(privacy: false))),
            tile(Icons.privacy_tip_outlined, 'Privacy policy', () => _open(const LegalScreen(privacy: true))),
            tile(Icons.delete_outline_rounded, 'Delete my account', () => _open(const DeleteAccountScreen())),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () async {
                final yes = await confirmAction(context, title: tr('Sign out?'), message: tr('You will have to sign in again.'), action: tr('Sign out'));
                if (yes) await Session.end();
              },
              icon: const Icon(Icons.logout_rounded),
              label: Text(tr('Sign out')),
            ),
          ]),
        );
      },
    );
  }
}

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _form = GlobalKey<FormState>();
  late final AppUser _user = Session.user.value!;
  late final _name = TextEditingController(text: _user.name);
  late final _phone = TextEditingController(text: formatPhone(_user.phone));
  late final _address = TextEditingController(text: _user.address);
  late final _workshop = TextEditingController(text: _user.workshopName);
  late final _bio = TextEditingController(text: _user.bio);
  late final _radius = TextEditingController(text: '${_user.serviceRadiusKm}');
  late final _categories = {..._user.serviceCategories};
  bool _busy = false;
  String? _error;

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ApiClient.patch('/auth/profile', {
        'name': _name.text.trim(),
        'phone': _phone.text.trim(),
        'address': _address.text.trim(),
        if (_user.isMechanic) ...{
          'workshopName': _workshop.text.trim(),
          'bio': _bio.text.trim(),
          'serviceRadiusKm': int.parse(_radius.text.trim()),
          'serviceCategories': _categories.toList(),
        },
      });
      await Session.refreshProfile();
      if (!mounted) return;
      showMessage(tr('Saved'));
      Navigator.pop(context);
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
      appBar: AppBar(title: Text(tr('Profile'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          if (_error != null) ErrorBanner(_error!),
          field(_name, tr('Name'), validator: (v) => (v ?? '').trim().length < 2 ? tr('Enter your name.') : null),
          field(_phone, tr('Mobile number'), type: TextInputType.phone,
              validator: (v) => RegExp(r'^(\+?92|0)?[\s-]?3\d{2}[\s-]?\d{7}$').hasMatch((v ?? '').trim()) ? null : tr('Enter a Pakistani mobile number, for example 0300 1234567.')),
          field(_address, tr('Address'), maxLength: 250),
          if (_user.isMechanic) ...[
            field(_workshop, tr('Workshop name'), maxLength: 100),
            field(_radius, tr('Distance you travel (km)'), type: TextInputType.number,
                validator: (v) {
                  final km = int.tryParse((v ?? '').trim());
                  return km == null || km < 1 || km > 100 ? tr('Enter a number between 1 and 100.') : null;
                }),
            field(_bio, tr('About you'), maxLines: 3, maxLength: 500),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final c in AppConfig.value!.categories)
                FilterChip(
                  label: Text(categoryName(c.key)),
                  selected: _categories.contains(c.key),
                  onSelected: (on) => setState(() => on ? _categories.add(c.key) : _categories.remove(c.key)),
                ),
            ]),
            const SizedBox(height: 16),
          ],
          FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? tr('Saving…') : tr('Save'))),
        ]),
      ),
    );
  }
}

class NotificationSettingsScreen extends StatefulWidget {
  const NotificationSettingsScreen({super.key});

  @override
  State<NotificationSettingsScreen> createState() => _NotificationSettingsScreenState();
}

class _NotificationSettingsScreenState extends State<NotificationSettingsScreen> {
  bool _busy = false;

  Future<void> _set(String type, bool on) async {
    final user = Session.user.value!;
    final muted = {...user.mutedNotifications};
    on ? muted.remove(type) : muted.add(type);
    setState(() => _busy = true);
    try {
      await ApiClient.patch('/auth/profile', {'mutedNotifications': muted.toList()});
      await Session.refreshProfile();
    } catch (e) {
      showMessage('$e');
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final user = Session.user.value!;
    return Scaffold(
      appBar: AppBar(title: Text(tr('Notification settings'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        for (final (type, label, mechanicOnly) in [
          ('NEW_REQUEST', 'New jobs near me', true),
          ('CHAT_MESSAGE', 'Chat messages', false),
          ('ANNOUNCEMENT', 'News from AutoAssist', false),
        ])
          if (!mechanicOnly || user.isMechanic)
            SwitchListTile(value: !user.mutedNotifications.contains(type), onChanged: _busy ? null : (on) => _set(type, on), title: Text(tr(label))),
        Padding(
          padding: const EdgeInsets.all(8),
          child: Text(tr('You always get messages about your bookings, payments and account.'), style: const TextStyle(color: AppColors.textSecondary)),
        ),
      ]),
    );
  }
}

class PasswordScreen extends StatefulWidget {
  const PasswordScreen({super.key});

  @override
  State<PasswordScreen> createState() => _PasswordScreenState();
}

class _PasswordScreenState extends State<PasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _new = TextEditingController();
  bool _busy = false;
  String? _error;

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ApiClient.post('/auth/change-password', {'newPassword': _new.text, if (_current.text.isNotEmpty) 'currentPassword': _current.text});
      if (!mounted) return;
      showMessage(tr('Your password was changed. Other devices are signed out.'));
      Navigator.pop(context);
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
      appBar: AppBar(title: Text(tr('Password'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          if (_error != null) ErrorBanner(_error!),
          field(_current, tr('Current password'), obscure: true),
          field(_new, tr('New password, at least 8 characters'), obscure: true,
              validator: (v) => (v ?? '').length < 8 ? tr('Please choose a password with at least 8 characters.') : null),
          FilledButton(onPressed: _busy ? null : _save, child: Text(tr('Change password'))),
        ]),
      ),
    );
  }
}

class DeleteAccountScreen extends StatefulWidget {
  const DeleteAccountScreen({super.key});

  @override
  State<DeleteAccountScreen> createState() => _DeleteAccountScreenState();
}

class _DeleteAccountScreenState extends State<DeleteAccountScreen> {
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  Future<void> _run(Future<dynamic> Function() action, String done) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      await Session.refreshProfile();
      showMessage(done);
    } catch (e) {
      _error = '$e';
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final user = Session.user.value!;
    return Scaffold(
      appBar: AppBar(title: Text(tr('Delete my account'))),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        if (_error != null) ErrorBanner(_error!),
        if (user.deletionRequested) ...[
          StatusBanner(icon: Icons.hourglass_top_rounded, title: tr('We received your request'), message: tr('Our team will delete your personal data soon.'), warning: true),
          const SizedBox(height: 16),
          FilledButton(onPressed: _busy ? null : () => _run(() => ApiClient.delete('/auth/deletion'), tr('Your account stays')), child: Text(tr('Keep my account'))),
        ] else ...[
          Text(tr('We remove your personal details. Invoices stay without your contact details, because the law requires records. Finish or cancel your open requests first.')),
          const SizedBox(height: 16),
          field(_password, tr('Your password'), obscure: true),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.danger),
            onPressed: _busy
                ? null
                : () async {
                    final yes = await confirmAction(context, title: tr('Delete your account?'), message: tr('This cannot be undone once we have deleted your data.'), action: tr('Delete my account'));
                    if (yes) await _run(() => ApiClient.post('/auth/deletion', {'password': _password.text}), tr('We have received your request'));
                  },
            child: Text(tr('Delete my account')),
          ),
        ],
      ]),
    );
  }
}

class InvoicesScreen extends StatefulWidget {
  const InvoicesScreen({super.key});

  @override
  State<InvoicesScreen> createState() => _InvoicesScreenState();
}

class _InvoicesScreenState extends State<InvoicesScreen> {
  List<Payment>? _payments;
  String? _error;

  @override
  void initState() {
    super.initState();
    ApiClient.get('/payments/my').then((data) {
      if (mounted) setState(() => _payments = [for (final p in data as List) Payment.fromJson(Json.from(p as Map))]);
    }).catchError((Object e) {
      if (mounted) setState(() => _error = '$e');
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('My invoices'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (_error != null) ErrorBanner(_error!),
        if (_payments == null && _error == null) const Skeleton(),
        if (_payments != null && _payments!.isEmpty) EmptyState(icon: Icons.receipt_long_outlined, title: tr('No invoices yet')),
        for (final p in _payments ?? const <Payment>[])
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: AppCard(child: InvoiceView(payment: p, asMechanic: false, car: '${p.carName} · ${p.otherName}')),
          ),
      ]),
    );
  }
}

class SupportScreen extends StatefulWidget {
  const SupportScreen({super.key});

  @override
  State<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends State<SupportScreen> {
  final _form = GlobalKey<FormState>();
  final _subject = TextEditingController();
  final _text = TextEditingController();
  String _category = 'OTHER';
  List<Json>? _tickets;
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = await ApiClient.get('/complaints/my') as List;
      if (mounted) setState(() => _tickets = [for (final t in data) Json.from(t as Map)]);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _send() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final ticket = Json.from(await ApiClient.post('/complaints', {'subject': _subject.text.trim(), 'category': _category, 'description': _text.text.trim()}) as Map);
      _subject.clear();
      _text.clear();
      showMessage(tr('We have received your message. Your number is {n}.', {'n': '${ticket['ticketNumber']}'}));
      await _load();
    } catch (e) {
      _error = '$e';
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final config = AppConfig.value!;
    return Scaffold(
      appBar: AppBar(title: Text(tr('Help and support'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (config.supportPhone.isNotEmpty)
          OutlinedButton.icon(onPressed: () => callPhone(config.supportPhone), icon: const Icon(Icons.call_rounded), label: Text(config.supportPhone)),
        if (config.supportEmail.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(config.supportEmail, textAlign: TextAlign.center)),
        const SectionTitle('Write to us'),
        Text(tr('For a problem with a booking, open the booking and choose "Report a problem".'), style: const TextStyle(color: AppColors.textSecondary)),
        const SizedBox(height: 12),
        if (_error != null) ErrorBanner(_error!),
        Form(
          key: _form,
          child: Column(children: [
            field(_subject, tr('Title'), maxLength: 150, validator: (v) => (v ?? '').trim().length < 3 ? tr('Enter a short title.') : null),
            DropdownButtonFormField<String>(
              initialValue: _category,
              decoration: InputDecoration(labelText: tr('Topic')),
              items: [
                for (final (value, label) in [('OTHER', 'Something else'), ('PRICING', 'Price or payment'), ('BEHAVIOR', 'Behaviour'), ('SERVICE_QUALITY', 'Quality of a repair')])
                  DropdownMenuItem(value: value, child: Text(tr(label))),
              ],
              onChanged: (v) => setState(() => _category = v ?? 'OTHER'),
            ),
            const SizedBox(height: 14),
            field(_text, tr('Message'), maxLines: 4, maxLength: 2000, validator: (v) => (v ?? '').trim().length < 5 ? tr('Please describe the problem.') : null),
            FilledButton(onPressed: _busy ? null : _send, child: Text(tr('Send'))),
          ]),
        ),
        if ((_tickets ?? const []).isNotEmpty) ...[
          const SectionTitle('Your messages'),
          for (final t in _tickets!)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text('${t['subject']}', style: const TextStyle(fontWeight: FontWeight.w800))),
                    Pill(tr(const {'OPEN': 'Received', 'IN_REVIEW': 'We are working on it', 'RESOLVED': 'Solved', 'DISMISSED': 'Closed'}['${t['status']}'] ?? '${t['status']}')),
                  ]),
                  Text('${t['description']}'),
                  if ('${t['adminNote'] ?? ''}'.isNotEmpty)
                    Container(
                      margin: const EdgeInsets.only(top: 8),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(color: AppColors.primarySoft, borderRadius: BorderRadius.circular(12)),
                      child: Text('${tr('Our answer')}: ${t['adminNote']}'),
                    ),
                  Text('${t['ticketNumber'] ?? ''}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                ]),
              ),
            ),
        ],
      ]),
    );
  }
}
