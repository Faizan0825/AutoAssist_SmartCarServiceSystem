import 'package:autoassist_mobile/core/l10n.dart';
import 'package:autoassist_mobile/features/customer/searching_radar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

Widget screen(SearchingRadar radar) => MaterialApp(home: Scaffold(body: ListView(children: [radar])));

void main() {
  setUp(() => Lang.code.value = 'en');

  testWidgets('searching shows the numbers of the request and keeps pulsing', (tester) async {
    await tester.pumpWidget(screen(const SearchingRadar(notified: 3, offers: 0, radiusKm: 10, secondsLeft: 905, icon: Icons.build)));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Finding nearby mechanics…'), findsOneWidget);
    expect(find.text('Waiting for offers'), findsOneWidget);
    expect(find.text('3 mechanics notified'), findsOneWidget);
    expect(find.text('0 offers'), findsOneWidget);
    expect(find.text('Within 10 km'), findsOneWidget);
    expect(find.text('15:05 left'), findsOneWidget);
    expect(tester.binding.hasScheduledFrame, isTrue);
  });

  testWidgets('nothing moves when no mechanic was reached', (tester) async {
    await tester.pumpWidget(screen(const SearchingRadar(notified: 0, offers: 0, icon: Icons.build)));
    // This would time out if the animation were running
    await tester.pumpAndSettle();
    expect(find.text('No mechanic is online nearby yet'), findsOneWidget);
    expect(find.text('Finding nearby mechanics…'), findsNothing);
  });

  testWidgets('offers change the message', (tester) async {
    await tester.pumpWidget(screen(const SearchingRadar(notified: 2, offers: 1, icon: Icons.build)));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Waiting for more offers'), findsOneWidget);
    expect(find.text('1 offer'), findsOneWidget);
  });
}
