import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import '../../core/constants/app_colors.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_endpoints.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';

const _skills = [
  'Engine Repair',
  'Brake Service',
  'Battery',
  'AC Service',
  'Oil Change',
  'Wheel Alignment',
  'Electrical',
  'Diagnostics',
];

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    try {
      final data = await ApiClient.get(ApiEndpoints.profile);
      if (Session.token != null) await Session.updateUser(data as Map<String, dynamic>);
    } on ApiException catch (_) {
      // The saved profile stays on screen
    }
  }

  Future<void> _setAvailable(bool available) async {
    try {
      await ApiClient.patch('/auth/availability', {'isAvailable': available});
      await _refresh();
    } on ApiException catch (e) {
      showMessage(e.message);
    }
  }

  Future<void> _signOut() async {
    final confirmed = await confirmAction(context,
        title: 'Sign out?', message: 'You will need your password to sign in again.', action: 'Sign out');
    if (!confirmed) return;
    try {
      await ApiClient.post(ApiEndpoints.logout, {});
    } on ApiException catch (_) {
      // Sign out on this phone even without a connection
    }
    await Session.end();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: ValueListenableBuilder(
        valueListenable: Session.user,
        builder: (context, user, _) {
          if (user == null) return const SizedBox.shrink();
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(20),
              children: [
                Row(children: [
                  Avatar(user.name, radius: 30),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(user.name, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900)),
                      Text(user.email, style: const TextStyle(color: AppColors.textSecondary)),
                      Text(user.phone, style: const TextStyle(color: AppColors.textSecondary)),
                    ]),
                  ),
                ]),
                const SizedBox(height: 20),
                if (user.role == 'ADMIN')
                  const EmptyState(
                    icon: Icons.computer_rounded,
                    title: 'Admin account',
                    message: 'Please use the web portal to manage the platform.',
                  ),
                if (user.isMechanic) ...[
                  if (!user.isApproved)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 14),
                      child: AppCard(
                        child: Text('Your account is waiting for admin approval. You can complete your profile now.'),
                      ),
                    ),
                  AppCard(
                    child: SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Available for jobs', style: TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: const Text('Turn off to stop job alerts'),
                      value: user.isAvailable,
                      onChanged: _setAvailable,
                    ),
                  ),
                  const SizedBox(height: 14),
                ],
                OutlinedButton.icon(
                  onPressed: () =>
                      Navigator.push(context, MaterialPageRoute(builder: (_) => _EditProfileScreen(user: user))),
                  icon: const Icon(Icons.edit_outlined),
                  label: const Text('Edit profile'),
                ),
                const SizedBox(height: 10),
                TextButton.icon(
                  style: TextButton.styleFrom(foregroundColor: AppColors.danger),
                  onPressed: _signOut,
                  icon: const Icon(Icons.logout_rounded),
                  label: const Text('Sign out'),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _EditProfileScreen extends StatefulWidget {
  final AppUser user;
  const _EditProfileScreen({required this.user});

  @override
  State<_EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<_EditProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.user.name);
  late final _phone = TextEditingController(text: widget.user.phone);
  late final _address = TextEditingController(text: widget.user.address);
  late final _workshop = TextEditingController(text: widget.user.workshopName);
  late final _experience = TextEditingController(text: '${widget.user.experienceYears}');
  late final _bio = TextEditingController(text: widget.user.bio);
  late final _selectedSkills = widget.user.specializations.toSet();
  bool _saving = false;

  @override
  void dispose() {
    for (final c in [_name, _phone, _address, _workshop, _experience, _bio]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      final data = await ApiClient.patch(ApiEndpoints.profile, {
        'name': _name.text.trim(),
        'phone': _phone.text.trim(),
        'address': _address.text.trim(),
        if (widget.user.isMechanic) ...{
          'workshopName': _workshop.text.trim(),
          'experienceYears': int.tryParse(_experience.text) ?? 0,
          'bio': _bio.text.trim(),
          'specializations': _selectedSkills.toList(),
        },
      });
      await Session.updateUser(data as Map<String, dynamic>);
      if (!mounted) return;
      showMessage('Profile saved');
      Navigator.pop(context);
    } on ApiException catch (e) {
      showMessage(e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const gap = SizedBox(height: 14);
    return Scaffold(
      appBar: AppBar(title: const Text('Edit profile')),
      body: Form(
        key: _formKey,
        autovalidateMode: AutovalidateMode.onUserInteractionIfError,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          TextFormField(
            controller: _name,
            validator: (v) => (v ?? '').trim().length < 2 ? 'Enter your name' : null,
            decoration: const InputDecoration(labelText: 'Full name'),
          ),
          gap,
          TextFormField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            validator: (v) => (v ?? '').trim().length < 8 ? 'Enter a valid phone number' : null,
            decoration: const InputDecoration(labelText: 'Phone number'),
          ),
          gap,
          TextFormField(controller: _address, decoration: const InputDecoration(labelText: 'Address')),
          if (widget.user.isMechanic) ...[
            gap,
            TextFormField(controller: _workshop, decoration: const InputDecoration(labelText: 'Workshop name')),
            gap,
            TextFormField(
              controller: _experience,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              validator: (v) => (int.tryParse(v ?? '') ?? 0) > 70 ? 'Enter a number up to 70' : null,
              decoration: const InputDecoration(labelText: 'Years of experience'),
            ),
            gap,
            TextFormField(
              controller: _bio,
              minLines: 2,
              maxLines: 5,
              decoration: const InputDecoration(labelText: 'About you', alignLabelWithHint: true),
            ),
            const SectionTitle('Skills'),
            Wrap(spacing: 8, runSpacing: 4, children: [
              for (final skill in {..._skills, ...widget.user.specializations})
                FilterChip(
                  label: Text(skill),
                  selected: _selectedSkills.contains(skill),
                  onSelected: (on) =>
                      setState(() => on ? _selectedSkills.add(skill) : _selectedSkills.remove(skill)),
                ),
            ]),
          ],
          const SizedBox(height: 24),
          FilledButton(onPressed: _saving ? null : _save, child: Text(_saving ? 'Saving…' : 'Save')),
        ]),
      ),
    );
  }
}
