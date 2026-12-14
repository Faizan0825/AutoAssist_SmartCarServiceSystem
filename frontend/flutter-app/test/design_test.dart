import 'package:autoassist_mobile/core/constants/app_colors.dart';
import 'package:autoassist_mobile/core/l10n.dart';
import 'package:autoassist_mobile/core/models/models.dart';
import 'package:autoassist_mobile/core/theme/app_theme.dart';
import 'package:autoassist_mobile/core/widgets/common.dart';
import 'package:autoassist_mobile/features/shared/booking_panel.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _screen(Widget child, {bool reduceMotion = false}) => MaterialApp(
      theme: AppTheme.lightTheme,
      home: MediaQuery(
        data: MediaQueryData(disableAnimations: reduceMotion),
        child: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    );

void main() {
  setUp(() => Lang.code.value = 'en');

  test('the theme uses the blue brand colour and orange for actions', () {
    final theme = AppTheme.lightTheme;
    expect(theme.colorScheme.primary, AppColors.primary);
    expect(theme.colorScheme.secondary, AppColors.accent);
    expect(theme.floatingActionButtonTheme.backgroundColor, AppColors.accent);
  });

  group('status chips', () {
    Pill pillFor(String status) => requestStatusPill(RepairRequest.fromJson({'status': status})) as Pill;

    test('open and moving requests pulse, finished ones are green, cancelled ones grey', () {
      expect(pillFor('OPEN').live, isTrue);
      expect(pillFor('EN_ROUTE').live, isTrue);
      expect(pillFor('ASSIGNED').live, isFalse);
      expect(pillFor('CLOSED').color, AppColors.successText);
      expect(pillFor('CANCELLED').background, AppColors.muted);
      expect(pillFor('DISPUTED').color, AppColors.danger);
    });
  });

  group('booking step timeline', () {
    final request = RepairRequest.fromJson({
      'status': 'EN_ROUTE',
      'statusHistory': [
        {'status': 'OPEN', 'at': '2026-12-14T09:00:00Z'},
        {'status': 'ASSIGNED', 'at': '2026-12-14T09:05:00Z'},
        {'status': 'CONFIRMED', 'at': '2026-12-14T09:07:00Z'},
        {'status': 'EN_ROUTE', 'at': '2026-12-14T09:10:00Z'},
      ],
    });

    testWidgets('lists every step, ticks the done ones and marks the current one', (tester) async {
      await tester.pumpWidget(_screen(StepTimeline(request: request)));
      for (final label in ['Mechanic booked', 'Confirmed', 'On the way', 'Arrived', 'Repair done', 'Paid and closed']) {
        expect(find.text(label), findsOneWidget);
      }
      expect(find.byIcon(Icons.check_rounded), findsNWidgets(2)); // booked and confirmed
      expect(find.byIcon(Icons.directions_car_rounded), findsOneWidget); // on the way, now
      // Times of the steps reached so far, none for the steps still to come
      expect(find.textContaining(RegExp(r'\d:\d\d [ap]m')), findsNWidgets(3));
    });

    testWidgets('a paid job has every step ticked', (tester) async {
      final paid = RepairRequest.fromJson({'status': 'CLOSED'});
      await tester.pumpWidget(_screen(StepTimeline(request: paid)));
      expect(find.byIcon(Icons.check_rounded), findsNWidgets(RepairRequest.steps.length));
    });

    testWidgets('works in Urdu from right to left', (tester) async {
      Lang.code.value = 'ur';
      await tester.pumpWidget(_screen(Directionality(textDirection: TextDirection.rtl, child: StepTimeline(request: request))));
      expect(find.text(tr('On the way')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  testWidgets('the live dot stands still when the phone asks for less motion', (tester) async {
    await tester.pumpWidget(_screen(const Column(children: [LiveDot(), Skeleton(count: 1)]), reduceMotion: true));
    // With nothing repeating, the screen settles; a repeating animation would time out here
    await tester.pumpAndSettle();
    expect(find.byType(LiveDot), findsOneWidget);
  });
}
