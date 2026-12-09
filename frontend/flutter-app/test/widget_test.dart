import 'package:autoassist_mobile/app.dart';
import 'package:autoassist_mobile/core/config.dart';
import 'package:autoassist_mobile/core/format.dart';
import 'package:autoassist_mobile/core/l10n.dart';
import 'package:autoassist_mobile/core/models/models.dart';
import 'package:autoassist_mobile/core/urdu.dart';
import 'package:autoassist_mobile/features/auth/auth_screens.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  setUp(() => Lang.code.value = 'en');

  group('formatting', () {
    test('rupees', () {
      expect(rupees(950), 'Rs. 950');
      expect(rupees(1234567), 'Rs. 1,234,567');
      expect(rupees(null), 'Rs. 0');
    });

    test('Pakistani phone numbers', () {
      expect(formatPhone('+923001234567'), '0300 1234567');
      expect(formatPhone('unknown'), 'unknown');
    });

    test('durations and ages', () {
      expect(duration(45), '45 min');
      expect(duration(60), '1 hour');
      expect(duration(150), '2 hours 30 min');
      Lang.code.value = 'ur';
      expect(duration(45), '45 منٹ');
    });
  });

  group('Urdu', () {
    test('missing texts fall back to English and values are filled in', () {
      Lang.code.value = 'ur';
      expect(tr('A text nobody translated'), 'A text nobody translated');
      expect(tr('Hello, {name}', {'name': 'Ali'}), contains('Ali'));
      expect(tr('Sign in'), 'سائن ان');
    });

    test('no translation lost its placeholders', () {
      final placeholder = RegExp(r'\{\w+\}');
      for (final entry in urduTexts.entries) {
        final english = placeholder.allMatches(entry.key).map((m) => m[0]).toSet();
        final urdu = placeholder.allMatches(entry.value).map((m) => m[0]).toSet();
        expect(urdu, english, reason: entry.key);
      }
    });
  });

  group('models', () {
    test('a request is expired only while it is open', () {
      final past = DateTime.now().subtract(const Duration(minutes: 1)).toUtc().toIso8601String();
      expect(RepairRequest.fromJson({'status': 'BIDDING', 'expiresAt': past}).isExpired, isTrue);
      expect(RepairRequest.fromJson({'status': 'EXPIRED'}).isExpired, isTrue);
      expect(RepairRequest.fromJson({'status': 'ASSIGNED', 'expiresAt': past}).isExpired, isFalse);
    });

    test('the booking steps and the pending extra cost', () {
      final request = RepairRequest.fromJson({
        'status': 'IN_PROGRESS',
        'agreedPrice': 4500,
        'priceRevisions': [
          {'_id': 'a', 'status': 'APPROVED', 'newTotal': 4500},
          {'_id': 'b', 'status': 'PENDING', 'laborCost': 500, 'partsCost': 1000, 'previousTotal': 4500, 'newTotal': 6000},
        ],
      });
      expect(request.isWorking, isTrue);
      expect(request.pendingRevision!.id, 'b');
      expect(RepairRequest.steps.indexOf(request.status), 5);
    });

    test('positions come as longitude and latitude', () {
      final request = RepairRequest.fromJson({
        'location': {'coordinates': [74.3587, 31.5204]},
      });
      expect(request.lat, 31.5204);
      expect(request.lng, 74.3587);
    });

    test('an offer with a suggested price', () {
      final offer = Offer.fromJson({'status': 'PENDING', 'totalCost': 5000, 'counterAmount': 4500, 'mechanicId': {'_id': 'm', 'name': 'Tariq'}});
      expect(offer.isPending, isTrue);
      expect(offer.counterAmount, 4500);
      expect(offer.mechanic!.name, 'Tariq');
    });
  });

  group('screens', () {
    final config = AppConfig.fromJson({
      'categories': [
        {'key': 'BRAKE_SERVICE', 'name': 'Brakes', 'symptoms': [], 'isEmergency': false},
      ],
      'areas': [],
      'languages': ['en', 'ur'],
    });

    testWidgets('welcome screen leads to sign in, which checks the form', (tester) async {
      AppConfig.current.value = config;
      await tester.pumpWidget(const AutoAssistApp());
      await tester.pumpAndSettle();
      expect(find.text('Create account'), findsOneWidget);

      await tester.tap(find.text('Sign in'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pump();
      expect(find.text('Enter your email address.'), findsOneWidget);
      expect(find.text('This is required.'), findsOneWidget);
    });

    testWidgets('the language button switches the screen to right-to-left Urdu', (tester) async {
      AppConfig.current.value = config;
      await tester.pumpWidget(const AutoAssistApp());
      await tester.pumpAndSettle();
      await tester.tap(find.byType(LanguageButton));
      await tester.pumpAndSettle();
      expect(find.text('سائن ان'), findsOneWidget);
      expect(Directionality.of(tester.element(find.text('سائن ان'))), TextDirection.rtl);
    });

    testWidgets('sign up needs the terms and matching passwords', (tester) async {
      AppConfig.current.value = config;
      await tester.pumpWidget(const MaterialApp(home: SignUpScreen(role: 'CUSTOMER')));
      await tester.enterText(find.byType(TextFormField).at(0), 'Ali Raza');
      await tester.enterText(find.byType(TextFormField).at(1), 'ali@example.com');
      await tester.enterText(find.byType(TextFormField).at(2), '0300 1234567');
      await tester.enterText(find.byType(TextFormField).at(3), 'secret-pass-1');
      await tester.enterText(find.byType(TextFormField).at(4), 'secret-pass-2');
      await tester.ensureVisible(find.text('Create account').last);
      await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
      await tester.pump();
      expect(find.text('The two passwords are not the same.'), findsOneWidget);
    });
  });
}
