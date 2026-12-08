import 'package:autoassist_mobile/app.dart';
import 'package:autoassist_mobile/core/constants/repair_options.dart';
import 'package:autoassist_mobile/core/models/models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('shows sign in when nobody is signed in', (tester) async {
    await tester.pumpWidget(const AutoAssistApp());
    expect(find.text('Sign in'), findsOneWidget);

    await tester.tap(find.text('Sign in'));
    await tester.pump();
    expect(find.text('Enter your email and password.'), findsOneWidget);
  });

  test('formats rupees', () {
    expect(rupees(950), 'Rs. 950');
    expect(rupees(1234567), 'Rs. 1,234,567');
  });

  test('a request is expired only while it is open', () {
    final past = DateTime.now().subtract(const Duration(minutes: 1)).toUtc().toIso8601String();
    expect(RepairRequest.fromJson({'status': 'BIDDING', 'expiresAt': past}).isExpired, isTrue);
    expect(RepairRequest.fromJson({'status': 'ASSIGNED', 'expiresAt': past}).isExpired, isFalse);
  });
}