import 'package:material_ui/material_ui.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/network/api_endpoints.dart';
import '../../../../core/session.dart';
import '../../../../core/widgets/common.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  String _role = 'CUSTOMER';
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _password]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _register() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ApiClient.post(ApiEndpoints.register, {
        'name': _name.text.trim(),
        'email': _email.text.trim(),
        'phone': _phone.text.trim(),
        'password': _password.text,
        'role': _role,
      });
      await Session.start(data as Map<String, dynamic>);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String? Function(String?) _atLeast(int length, String message) =>
      (value) => (value ?? '').trim().length < length ? message : null;

  @override
  Widget build(BuildContext context) {
    const gap = SizedBox(height: 14);
    return Scaffold(
      appBar: AppBar(title: const Text('Create an account')),
      body: Form(
        key: _formKey,
        autovalidateMode: AutovalidateMode.onUserInteractionIfError,
        child: ListView(padding: const EdgeInsets.all(24), children: [
          if (_error != null) ErrorBanner(_error!),
          SegmentedButton<String>(
            showSelectedIcon: false,
            segments: const [
              ButtonSegment(
                  value: 'CUSTOMER', label: Text('I need repairs'), icon: Icon(Icons.directions_car_rounded)),
              ButtonSegment(value: 'MECHANIC', label: Text('I am a mechanic'), icon: Icon(Icons.build_rounded)),
            ],
            selected: {_role},
            onSelectionChanged: (value) => setState(() => _role = value.first),
          ),
          if (_role == 'MECHANIC')
            const Padding(
              padding: EdgeInsets.only(top: 10),
              child: Text('An admin approves new mechanics before they can see jobs.'),
            ),
          const SizedBox(height: 20),
          TextFormField(
            controller: _name,
            textCapitalization: TextCapitalization.words,
            textInputAction: TextInputAction.next,
            validator: _atLeast(2, 'Enter your name'),
            decoration: const InputDecoration(labelText: 'Full name'),
          ),
          gap,
          TextFormField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            textInputAction: TextInputAction.next,
            validator: _atLeast(8, 'Enter a valid phone number'),
            decoration: const InputDecoration(labelText: 'Phone number'),
          ),
          gap,
          TextFormField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            autocorrect: false,
            validator: (v) => (v ?? '').contains('@') ? null : 'Enter a valid email',
            decoration: const InputDecoration(labelText: 'Email'),
          ),
          gap,
          TextFormField(
            controller: _password,
            obscureText: true,
            validator: (v) => (v ?? '').length < 6 ? 'Use at least 6 characters' : null,
            decoration: const InputDecoration(labelText: 'Password'),
          ),
          const SizedBox(height: 24),
          FilledButton(onPressed: _loading ? null : _register, child: Text(_loading ? 'Creating…' : 'Create account')),
        ]),
      ),
    );
  }
}
