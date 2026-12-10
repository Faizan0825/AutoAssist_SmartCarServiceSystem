import 'package:material_ui/material_ui.dart';
import 'app.dart';
import 'core/l10n.dart';
import 'core/session.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // The end-to-end check reads the screen through the accessibility tree
  if (const bool.fromEnvironment('E2E')) WidgetsBinding.instance.ensureSemantics();
  try {
    await Session.restore();
    await Lang.restore();
    Session.applyLanguage();
  } catch (_) {
    // Unreadable saved login (for example after restoring a backup): sign in again
    await Session.end();
  }
  runApp(const AutoAssistApp());
}
