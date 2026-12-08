import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/constants/app_strings.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/network/api_endpoints.dart';
import '../../../../core/session.dart';
import '../../../../core/widgets/common.dart';
import 'register_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    if (_email.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _error = 'Enter your email and password.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ApiClient.post(ApiEndpoints.login, {
        'email': _email.text.trim(),
        'password': _password.text,
      });
      await Session.start(data as Map<String, dynamic>); // the app then shows the right home screen
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _fillDemo(String email, String password) {
    _email.text = email;
    _password.text = password;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            const SizedBox(height: 48),
            Align(
              alignment: Alignment.centerLeft,
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: AppColors.secondary, borderRadius: BorderRadius.circular(20)),
                child: const Icon(Icons.car_repair_rounded, color: Color(0xFF34D399), size: 40),
              ),
            ),
            const SizedBox(height: 24),
            const Text(AppStrings.appName, style: TextStyle(fontSize: 32, fontWeight: FontWeight.w900)),
            const Text(AppStrings.appTagline, style: TextStyle(fontSize: 16, color: AppColors.textSecondary)),
            const SizedBox(height: 32),
            if (_error != null) ErrorBanner(_error!),
            TextField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              autocorrect: false,
              decoration: const InputDecoration(labelText: 'Email'),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _password,
              obscureText: true,
              onSubmitted: (_) => _signIn(),
              decoration: const InputDecoration(labelText: 'Password'),
            ),
            const SizedBox(height: 20),
            FilledButton(onPressed: _loading ? null : _signIn, child: Text(_loading ? 'Signing in…' : 'Sign in')),
            const SizedBox(height: 10),
            TextButton(
              onPressed: () =>
                  Navigator.push(context, MaterialPageRoute(builder: (_) => const RegisterScreen())),
              child: const Text('Create an account'),
            ),
            if (kDebugMode) ...[
              const SizedBox(height: 20),
              Wrap(alignment: WrapAlignment.center, spacing: 8, children: [
                ActionChip(
                  label: const Text('Demo user'),
                  onPressed: () => _fillDemo('customer@autoassist.com', 'customer123'),
                ),
                ActionChip(
                  label: const Text('Demo mechanic'),
                  onPressed: () => _fillDemo('mechanic@autoassist.com', 'mechanic123'),
                ),
              ]),
            ],
          ],
        ),
      ),
    );
  }
}
