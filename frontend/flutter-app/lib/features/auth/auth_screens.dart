import 'package:google_sign_in/google_sign_in.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/config.dart';
import '../../core/constants/app_colors.dart';
import '../../core/l10n.dart';
import '../../core/network/api_client.dart';
import '../../core/session.dart';
import '../../core/widgets/common.dart';

class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) => const Scaffold(
        body: DecoratedBox(
          decoration: BoxDecoration(gradient: AppColors.brandGradient),
          child: Center(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              AppLogo(size: 92),
              SizedBox(height: 18),
              Text('AutoAssist', style: TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800, letterSpacing: -0.5)),
              SizedBox(height: 28),
              SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 3, color: AppColors.accent)),
            ]),
          ),
        ),
      );
}

/// The app's mark: a white rounded square with the blue wrench and an orange spark.
class AppLogo extends StatelessWidget {
  final double size;
  const AppLogo({super.key, this.size = 72});

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(size * 0.3),
          boxShadow: const [BoxShadow(color: Color(0x401E3A8A), blurRadius: 24, offset: Offset(0, 10))],
        ),
        child: Stack(alignment: Alignment.center, children: [
          Icon(Icons.build_rounded, size: size * 0.52, color: AppColors.primary),
          PositionedDirectional(
            top: size * 0.16,
            end: size * 0.16,
            child: Container(
              width: size * 0.16,
              height: size * 0.16,
              decoration: const BoxDecoration(color: AppColors.accent, shape: BoxShape.circle),
            ),
          ),
        ]),
      );
}

/// Language switch for the screens before sign-in.
class LanguageButton extends StatelessWidget {
  final Color? color;
  const LanguageButton({super.key, this.color});

  @override
  Widget build(BuildContext context) => TextButton.icon(
        style: color == null ? null : TextButton.styleFrom(foregroundColor: color),
        onPressed: () => Lang.set(Lang.isUrdu ? 'en' : 'ur'),
        icon: const Icon(Icons.translate_rounded),
        label: Text(Lang.isUrdu ? 'English' : 'اردو'),
      );
}

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    Widget point(IconData icon, String text) => Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Row(children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(10)),
              child: Icon(icon, color: Colors.white, size: 18),
            ),
            const SizedBox(width: 10),
            Expanded(child: Text(text, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600))),
          ]),
        );
    return Scaffold(
      body: DecoratedBox(
        decoration: const BoxDecoration(gradient: AppColors.brandGradient),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Expanded(
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 8, 12, 24),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Align(alignment: AlignmentDirectional.centerEnd, child: LanguageButton(color: Colors.white)),
                  const Spacer(),
                  const AppLogo(),
                  const SizedBox(height: 20),
                  const Text('AutoAssist', style: TextStyle(fontSize: 36, fontWeight: FontWeight.w800, color: Colors.white, letterSpacing: -0.8)),
                  const SizedBox(height: 6),
                  Text(tr('Get your car fixed at a price you agree to.'),
                      style: TextStyle(fontSize: 17, color: Colors.white.withValues(alpha: 0.88))),
                  const SizedBox(height: 14),
                  point(Icons.near_me_rounded, tr('Find a mechanic')),
                  point(Icons.handshake_rounded, tr('Agreed price')),
                  point(Icons.verified_rounded, tr('Verified mechanics')),
                  const Spacer(),
                ]),
              ),
            ),
          ),
          Container(
            padding: const EdgeInsets.fromLTRB(24, 28, 24, 16),
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            child: SafeArea(
              top: false,
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                FilledButton(
                  onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const SignInScreen())),
                  child: Text(tr('Sign in')),
                ),
                const SizedBox(height: 12),
                OutlinedButton(
                  onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const RoleScreen())),
                  child: Text(tr('Create account')),
                ),
                const GoogleButton(),
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}

/// Google's sign-in. It appears only when the server has a Google client ID.
class GoogleButton extends StatefulWidget {
  const GoogleButton({super.key});

  @override
  State<GoogleButton> createState() => _GoogleButtonState();
}

class _GoogleButtonState extends State<GoogleButton> {
  bool _busy = false;
  static bool _ready = false;

  Future<void> _signIn() async {
    setState(() => _busy = true);
    try {
      final google = GoogleSignIn.instance;
      if (!_ready) {
        await google.initialize(serverClientId: AppConfig.value!.googleClientId);
        _ready = true;
      }
      final account = await google.authenticate();
      final idToken = account.authentication.idToken;
      if (idToken == null) throw ApiException(tr('Google did not send a sign-in token.'));
      await _send({'idToken': idToken});
    } on GoogleSignInException catch (e) {
      if (e.code != GoogleSignInExceptionCode.canceled && mounted) showMessage(tr('Google sign-in did not work. Please try again.'));
    } catch (e) {
      if (mounted) showMessage('$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send(Map<String, dynamic> body) async {
    final data = Map<String, dynamic>.from(await ApiClient.post('/auth/google', body) as Map);
    if (data['needsProfile'] == true) {
      if (!mounted) return;
      final extra = await Navigator.push<Map<String, dynamic>>(
        context,
        MaterialPageRoute(builder: (_) => GoogleProfileScreen(email: '${data['email']}')),
      );
      if (extra != null) await _send({...body, ...extra});
      return;
    }
    await Session.start(data);
  }

  @override
  Widget build(BuildContext context) {
    if (AppConfig.value?.googleClientId == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: OutlinedButton.icon(
        onPressed: _busy ? null : _signIn,
        icon: const Icon(Icons.g_mobiledata_rounded, size: 32),
        label: Text(tr('Continue with Google')),
      ),
    );
  }
}

class GoogleProfileScreen extends StatefulWidget {
  final String email;
  const GoogleProfileScreen({super.key, required this.email});

  @override
  State<GoogleProfileScreen> createState() => _GoogleProfileScreenState();
}

class _GoogleProfileScreenState extends State<GoogleProfileScreen> {
  final _form = GlobalKey<FormState>();
  final _phone = TextEditingController();
  String _role = 'CUSTOMER';
  bool _terms = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('Almost done'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          Text(tr('A new account for {email}', {'email': widget.email})),
          const SizedBox(height: 16),
          RoleCards(value: _role, onChanged: (role) => setState(() => _role = role)),
          const SizedBox(height: 16),
          field(_phone, tr('Mobile number'), type: TextInputType.phone, hint: '0300 1234567', validator: needed),
          TermsCheck(value: _terms, onChanged: (v) => setState(() => _terms = v)),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: () {
              if (!_form.currentState!.validate()) return;
              if (!_terms) return showMessage(tr('Please accept the terms and the privacy policy.'));
              Navigator.pop(context, {'role': _role, 'phone': _phone.text.trim(), 'acceptedTerms': true});
            },
            child: Text(tr('Create account')),
          ),
        ]),
      ),
    );
  }
}

class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _show = false;
  bool _remember = true;
  bool _busy = false;
  String? _error;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await ApiClient.post('/auth/login', {
        'email': _email.text.trim(),
        'password': _password.text,
        'remember': _remember,
      });
      await Session.start(Map<String, dynamic>.from(data as Map));
      if (mounted) Navigator.of(context).popUntil((route) => route.isFirst);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('Sign in')), actions: const [LanguageButton()]),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          if (_error != null) ErrorBanner(_error!),
          field(_email, tr('Email'), type: TextInputType.emailAddress, autofill: const [AutofillHints.email],
              validator: (v) => v == null || !v.contains('@') ? tr('Enter your email address.') : null),
          field(_password, tr('Password'), obscure: !_show, autofill: const [AutofillHints.password],
              validator: needed,
              suffix: IconButton(
                tooltip: _show ? tr('Hide password') : tr('Show password'),
                onPressed: () => setState(() => _show = !_show),
                icon: Icon(_show ? Icons.visibility_off_rounded : Icons.visibility_rounded),
              )),
          Row(children: [
            Expanded(
              child: CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                value: _remember,
                onChanged: (v) => setState(() => _remember = v ?? true),
                title: Text(tr('Remember me')),
              ),
            ),
          ]),
          const SizedBox(height: 8),
          FilledButton(onPressed: _busy ? null : _submit, child: Text(_busy ? tr('Signing in…') : tr('Sign in'))),
          TextButton(
            onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const ForgotPasswordScreen())),
            child: Text(tr('Forgot password?')),
          ),
          const GoogleButton(),
          const SizedBox(height: 16),
          TextButton(
            onPressed: () => Navigator.pushReplacement(context, MaterialPageRoute<void>(builder: (_) => const RoleScreen())),
            child: Text(tr('New here? Create an account')),
          ),
        ]),
      ),
    );
  }
}

class RoleCards extends StatelessWidget {
  final String value;
  final ValueChanged<String> onChanged;
  const RoleCards({super.key, required this.value, required this.onChanged});

  @override
  Widget build(BuildContext context) => Column(children: [
        for (final (role, icon, title, text) in [
          ('CUSTOMER', Icons.directions_car_rounded, 'I need a mechanic', 'Describe the problem and compare offers.'),
          ('MECHANIC', Icons.build_rounded, 'I am a mechanic', 'Find jobs near you and send your price.'),
        ])
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: AppCard(
              highlighted: value == role,
              onTap: () => onChanged(role),
              child: Row(children: [
                CircleAvatar(backgroundColor: AppColors.primarySoft, child: Icon(icon, color: AppColors.primary)),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(tr(title), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                    Text(tr(text), style: const TextStyle(color: AppColors.textSecondary)),
                  ]),
                ),
                if (value == role) const Icon(Icons.check_circle_rounded, color: AppColors.primary),
              ]),
            ),
          ),
      ]);
}

class RoleScreen extends StatefulWidget {
  const RoleScreen({super.key});

  @override
  State<RoleScreen> createState() => _RoleScreenState();
}

class _RoleScreenState extends State<RoleScreen> {
  String _role = 'CUSTOMER';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('Create account')), actions: const [LanguageButton()]),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        Text(tr('How will you use AutoAssist?'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const SizedBox(height: 16),
        RoleCards(value: _role, onChanged: (role) => setState(() => _role = role)),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => SignUpScreen(role: _role))),
          child: Text(tr('Continue')),
        ),
      ]),
    );
  }
}

class TermsCheck extends StatelessWidget {
  final bool value;
  final ValueChanged<bool> onChanged;
  const TermsCheck({super.key, required this.value, required this.onChanged});

  @override
  Widget build(BuildContext context) => CheckboxListTile(
        contentPadding: EdgeInsets.zero,
        controlAffinity: ListTileControlAffinity.leading,
        value: value,
        onChanged: (v) => onChanged(v ?? false),
        title: Wrap(children: [
          Text('${tr('I accept the')} '),
          GestureDetector(
            onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const LegalScreen(privacy: false))),
            child: Text(tr('terms'), style: const TextStyle(color: AppColors.primary, decoration: TextDecoration.underline)),
          ),
          Text(' ${tr('and the')} '),
          GestureDetector(
            onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const LegalScreen(privacy: true))),
            child: Text(tr('privacy policy'), style: const TextStyle(color: AppColors.primary, decoration: TextDecoration.underline)),
          ),
        ]),
      );
}

/// Short drafts. A lawyer should check them before the service opens to the public.
class LegalScreen extends StatelessWidget {
  final bool privacy;
  const LegalScreen({super.key, required this.privacy});

  static const _terms = [
    ('What AutoAssist does', 'AutoAssist connects car owners with independent mechanics. The repair is an agreement between the customer and the mechanic.'),
    ('Offers and prices', 'Mechanics send offers and the customer chooses. The agreed price changes only when the customer approves an extra cost in the app.'),
    ('Booking and cancellation', 'Either side can cancel with a reason before the repair starts. Repeated late cancellations can lead to a suspended account.'),
    ('Payment', 'The customer pays the mechanic after the repair. Mechanics pay a commission to AutoAssist for each paid job.'),
    ('Emergencies', 'Roadside help from AutoAssist is not the police, an ambulance or the fire brigade. Call 1122 or 15 when somebody is in danger.'),
  ];
  static const _privacy = [
    ('What we store', 'Your name, email address, mobile number, cars, requests, messages, photos, payments and reviews. From mechanics we also store the CNIC number and identity documents.'),
    ('Who can see it', 'Mechanics see your first name, area and problem. Only the mechanic you book sees your number and exact address, until the job is settled. Identity documents are visible only to our verification team.'),
    ('Your position', 'We use your position for a request when you give it. A mechanic shares their position with the customer only while on the way.'),
    ('Deleting your account', 'You can ask for deletion in the account settings. We then remove your personal details.'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr(privacy ? 'Privacy policy' : 'Terms'))),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        for (final (title, text) in privacy ? _privacy : _terms) ...[
          Text(tr(title), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          const SizedBox(height: 4),
          Text(tr(text)),
          const SizedBox(height: 16),
        ],
      ]),
    );
  }
}

class SignUpScreen extends StatefulWidget {
  final String role;
  const SignUpScreen({super.key, required this.role});

  @override
  State<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends State<SignUpScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _repeat = TextEditingController();
  bool _show = false;
  bool _terms = false;
  bool _busy = false;
  String? _error;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    if (!_terms) return setState(() => _error = tr('Please accept the terms and the privacy policy.'));
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await ApiClient.post('/auth/register', {
        'name': _name.text.trim(),
        'email': _email.text.trim(),
        'phone': _phone.text.trim(),
        'password': _password.text,
        'role': widget.role,
        'acceptedTerms': true,
      });
      await Session.start(Map<String, dynamic>.from(data as Map));
      if (mounted) Navigator.of(context).popUntil((route) => route.isFirst);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final eye = IconButton(
      tooltip: _show ? tr('Hide password') : tr('Show password'),
      onPressed: () => setState(() => _show = !_show),
      icon: Icon(_show ? Icons.visibility_off_rounded : Icons.visibility_rounded),
    );
    return Scaffold(
      appBar: AppBar(title: Text(widget.role == 'MECHANIC' ? tr('Mechanic account') : tr('Customer account'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          if (_error != null) ErrorBanner(_error!),
          field(_name, tr('Full name'), autofill: const [AutofillHints.name], validator: (v) => (v ?? '').trim().length < 2 ? tr('Enter your name.') : null),
          field(_email, tr('Email'), type: TextInputType.emailAddress, autofill: const [AutofillHints.email],
              validator: (v) => v == null || !v.contains('@') ? tr('Enter your email address.') : null),
          field(_phone, tr('Mobile number'), type: TextInputType.phone, hint: '0300 1234567', autofill: const [AutofillHints.telephoneNumber],
              validator: (v) => RegExp(r'^(\+?92|0)?[\s-]?3\d{2}[\s-]?\d{7}$').hasMatch((v ?? '').trim()) ? null : tr('Enter a Pakistani mobile number, for example 0300 1234567.')),
          field(_password, tr('Password, at least 8 characters'), obscure: !_show, suffix: eye,
              validator: (v) => (v ?? '').length < 8 ? tr('Please choose a password with at least 8 characters.') : null),
          field(_repeat, tr('Repeat the password'), obscure: !_show,
              validator: (v) => v != _password.text ? tr('The two passwords are not the same.') : null),
          TermsCheck(value: _terms, onChanged: (v) => setState(() => _terms = v)),
          const SizedBox(height: 12),
          FilledButton(onPressed: _busy ? null : _submit, child: Text(_busy ? tr('Creating…') : tr('Create account'))),
        ]),
      ),
    );
  }
}

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _code = TextEditingController();
  final _password = TextEditingController();
  bool _sent = false;
  bool _busy = false;
  String? _error;
  String? _devCode;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (!_sent) {
        final result = await ApiClient.post('/auth/forgot-password', {'email': _email.text.trim()});
        _devCode = result is Map ? result['devCode'] as String? : null;
        setState(() => _sent = true);
      } else {
        await ApiClient.post('/auth/reset-password', {
          'email': _email.text.trim(),
          'token': _code.text.trim(),
          'newPassword': _password.text,
        });
        if (!mounted) return;
        showMessage(tr('Your password was changed. Please sign in.'));
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('New password'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          if (_error != null) ErrorBanner(_error!),
          field(_email, tr('Email'), type: TextInputType.emailAddress,
              validator: (v) => v == null || !v.contains('@') ? tr('Enter your email address.') : null),
          if (_sent) ...[
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Text(tr('If this account exists, we have sent a code with six digits to its email address.')),
            ),
            if (_devCode != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: StatusBanner(icon: Icons.science_rounded, title: tr('Test database only'), message: '${tr('Your code')}: $_devCode', warning: true),
              ),
            field(_code, tr('Code'), type: TextInputType.number, maxLength: 6,
                autofill: const [AutofillHints.oneTimeCode],
                validator: (v) => (v ?? '').trim().length != 6 ? tr('Enter the six digits of the code.') : null),
            field(_password, tr('New password, at least 8 characters'), obscure: true,
                validator: (v) => (v ?? '').length < 8 ? tr('Please choose a password with at least 8 characters.') : null),
          ],
          FilledButton(onPressed: _busy ? null : _submit, child: Text(_sent ? tr('Save new password') : tr('Send code'))),
        ]),
      ),
    );
  }
}

/// Email and mobile number are confirmed with a code. The server decides whether confirmation is required.
class VerifyContactScreen extends StatefulWidget {
  const VerifyContactScreen({super.key});

  @override
  State<VerifyContactScreen> createState() => _VerifyContactScreenState();
}

class _VerifyContactScreenState extends State<VerifyContactScreen> {
  final _code = TextEditingController();
  String? _channel;
  String? _error;
  String? _devCode;
  DateTime? _nextAllowed;
  bool _busy = false;

  Future<void> _send(String channel) async {
    if (_nextAllowed != null && DateTime.now().isBefore(_nextAllowed!)) {
      return setState(() => _error = tr('Please wait a moment before asking for a new code.'));
    }
    setState(() {
      _busy = true;
      _error = null;
      _channel = channel;
    });
    try {
      final result = await ApiClient.post('/auth/verification-code', {'channel': channel});
      _devCode = result is Map ? result['devCode'] as String? : null;
      _nextAllowed = DateTime.now().add(const Duration(seconds: 45));
    } catch (e) {
      _error = '$e';
    }
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _verify() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ApiClient.post('/auth/verify', {'channel': _channel, 'code': _code.text.trim()});
      await Session.refreshProfile();
      _code.clear();
      _channel = null;
      _devCode = null;
      if (mounted) showMessage(tr('Confirmed'));
    } catch (e) {
      _error = '$e';
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder(
      valueListenable: Session.user,
      builder: (context, user, _) {
        final config = AppConfig.value!;
        Widget row(String channel, String label, String value, bool done, bool ready) => AppCard(
              child: Row(children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(label, style: const TextStyle(fontWeight: FontWeight.w800)),
                  Text(value),
                ])),
                if (done)
                  Pill.good(tr('Confirmed'))
                else if (ready)
                  OutlinedButton(onPressed: _busy ? null : () => _send(channel), child: Text(tr('Send code')))
                else
                  Pill(tr('Codes are not available yet')),
              ]),
            );
        return Scaffold(
          appBar: AppBar(title: Text(tr('Confirm your contact details'))),
          body: ListView(padding: const EdgeInsets.all(20), children: [
            if (_error != null) ErrorBanner(_error!),
            row('EMAIL', tr('Email'), user!.email, user.emailVerified, config.emailCodes),
            const SizedBox(height: 12),
            row('SMS', tr('Mobile number'), user.phone, user.phoneVerified, config.smsCodes),
            if (_channel != null) ...[
              const SizedBox(height: 20),
              if (_devCode != null)
                StatusBanner(icon: Icons.science_rounded, title: tr('Test database only'), message: '${tr('Your code')}: $_devCode', warning: true),
              if (_devCode != null) const SizedBox(height: 12),
              field(_code, tr('Code'), type: TextInputType.number, maxLength: 6, autofill: const [AutofillHints.oneTimeCode]),
              FilledButton(onPressed: _busy ? null : _verify, child: Text(tr('Confirm'))),
            ],
          ]),
        );
      },
    );
  }
}
