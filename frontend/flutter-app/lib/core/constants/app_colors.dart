import 'package:material_ui/material_ui.dart';

/// The app's colours: deep blue for the brand, orange for actions and live things.
class AppColors {
  static const Color primary = Color(0xFF1D4ED8); // Deep blue
  static const Color primaryDark = Color(0xFF1E3A8A);
  static const Color primarySoft = Color(0xFFEFF4FF);
  static const Color primaryText = Color(0xFF1E40AF);
  static const Color secondary = Color(0xFF0F172A); // Navy
  static const Color accent = Color(0xFFF97316); // Orange
  static const Color accentSoft = Color(0xFFFFF1E6);
  static const Color accentText = Color(0xFFC2410C);
  static const Color success = Color(0xFF16A34A);
  static const Color successSoft = Color(0xFFEAF8EF);
  static const Color successText = Color(0xFF166534);
  static const Color star = Color(0xFFF59E0B);
  static const Color warningSoft = Color(0xFFFEF3C7);
  static const Color warningText = Color(0xFF92400E);
  static const Color danger = Color(0xFFDC2626);
  static const Color dangerSoft = Color(0xFFFEF2F2);

  static const Color background = Color(0xFFF5F7FB);
  static const Color surface = Colors.white;
  static const Color muted = Color(0xFFEEF2F7);
  static const Color textPrimary = Color(0xFF0F172A);
  static const Color textSecondary = Color(0xFF64748B);
  static const Color border = Color(0xFFE3E8F0);
  static const Color onDarkMuted = Color(0xFFCBD5E1);

  /// The header and hero areas.
  static const LinearGradient brandGradient = LinearGradient(
    begin: AlignmentDirectional.topStart,
    end: AlignmentDirectional.bottomEnd,
    colors: [Color(0xFF1E40AF), Color(0xFF2563EB), Color(0xFF3B82F6)],
  );

  /// Soft shadow under cards instead of a hard border.
  static const List<BoxShadow> cardShadow = [
    BoxShadow(color: Color(0x0F0F172A), blurRadius: 18, offset: Offset(0, 6)),
    BoxShadow(color: Color(0x0A0F172A), blurRadius: 3, offset: Offset(0, 1)),
  ];
}
