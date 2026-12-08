import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../constants/app_colors.dart';
import '../constants/repair_options.dart';
import '../models/models.dart';

final messengerKey = GlobalKey<ScaffoldMessengerState>();

void showMessage(String text) {
  messengerKey.currentState
    ?..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text)));
}

Future<void> _open(Uri uri, String failure) async {
  try {
    if (await launchUrl(uri, mode: LaunchMode.externalApplication)) return;
  } catch (_) {}
  showMessage(failure);
}

void callPhone(String phone) =>
    _open(Uri(scheme: 'tel', path: phone.replaceAll(RegExp(r'[\s-]'), '')), 'Could not open the phone app. Number: $phone');

void openDirections(String destination) => _open(
      Uri.https('www.google.com', '/maps/dir/', {'api': '1', 'destination': destination}),
      'Could not open the maps app.',
    );

Future<bool> confirmAction(BuildContext context,
    {required String title, required String message, required String action}) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Go back')),
        TextButton(onPressed: () => Navigator.pop(context, true), child: Text(action)),
      ],
    ),
  );
  return confirmed ?? false;
}

class AppCard extends StatelessWidget {
  final Widget child;
  final VoidCallback? onTap;
  final bool highlighted;

  const AppCard({super.key, required this.child, this.onTap, this.highlighted = false});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(
          color: highlighted ? AppColors.primary : AppColors.border,
          width: highlighted ? 2 : 1,
        ),
      ),
      child: InkWell(onTap: onTap, child: Padding(padding: const EdgeInsets.all(16), child: child)),
    );
  }
}

class SectionTitle extends StatelessWidget {
  final String text;
  const SectionTitle(this.text, {super.key});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 24, bottom: 10),
        child: Text(text, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
      );
}

class ErrorBanner extends StatelessWidget {
  final String message;
  const ErrorBanner(this.message, {super.key});

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: AppColors.dangerSoft, borderRadius: BorderRadius.circular(14)),
        child: Text(message, style: const TextStyle(color: AppColors.danger, fontWeight: FontWeight.w600)),
      );
}

/// Says what is happening now and what to do next.
class StatusBanner extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  const StatusBanner({super.key, required this.icon, required this.title, required this.message});

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: AppColors.primarySoft, borderRadius: BorderRadius.circular(18)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, color: AppColors.primary, size: 28),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title,
                  style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primaryText)),
              const SizedBox(height: 2),
              Text(message, style: const TextStyle(color: AppColors.primaryText)),
            ]),
          ),
        ]),
      );
}

class EmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  const EmptyState({super.key, required this.icon, required this.title, required this.message});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 56, horizontal: 24),
        child: Column(children: [
          Icon(icon, size: 44, color: AppColors.textSecondary),
          const SizedBox(height: 14),
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text(message, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.textSecondary)),
        ]),
      );
}

class Pill extends StatelessWidget {
  final String text;
  final Color background;
  final Color color;
  const Pill(this.text, {super.key, this.background = AppColors.muted, this.color = AppColors.textPrimary});

  const Pill.good(this.text, {super.key})
      : background = AppColors.primarySoft,
        color = AppColors.primaryText;
  const Pill.warning(this.text, {super.key})
      : background = AppColors.warningSoft,
        color = AppColors.warningText;
  const Pill.bad(this.text, {super.key})
      : background = AppColors.dangerSoft,
        color = AppColors.danger;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(20)),
        child: Text(text, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700)),
      );
}

Widget carStartsPill(String? value) => switch (value) {
      'YES' => const Pill.good('Car starts'),
      'SOMETIMES' => const Pill.warning('Starts sometimes'),
      'NO' => const Pill.bad("Car doesn't start"),
      _ => const SizedBox.shrink(),
    };

Widget requestStatusPill(RepairRequest request) => switch (request.status) {
      'OPEN' || 'BIDDING' =>
        request.isExpired ? const Pill('Time for offers is over') : const Pill.warning('Collecting offers'),
      'ASSIGNED' => const Pill.good('Mechanic booked'),
      'IN_PROGRESS' => const Pill.good('Repair started'),
      'COMPLETED' => const Pill('Finished'),
      _ => const Pill('Cancelled'),
    };

class Avatar extends StatelessWidget {
  final String name;
  final double radius;
  const Avatar(this.name, {super.key, this.radius = 22});

  @override
  Widget build(BuildContext context) => CircleAvatar(
        radius: radius,
        backgroundColor: AppColors.secondary,
        child: Text(
          name.isEmpty ? '?' : name[0].toUpperCase(),
          style: TextStyle(color: const Color(0xFF34D399), fontWeight: FontWeight.w800, fontSize: radius * 0.8),
        ),
      );
}

class RatingText extends StatelessWidget {
  final AppUser mechanic;
  const RatingText(this.mechanic, {super.key});

  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        const Icon(Icons.star_rounded, size: 18, color: AppColors.star),
        const SizedBox(width: 2),
        Text(
          mechanic.reviewCount > 0 ? '${mechanic.rating.toStringAsFixed(1)} (${mechanic.reviewCount})' : 'New',
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
        ),
      ]);
}

class IconText extends StatelessWidget {
  final IconData icon;
  final String text;
  const IconText(this.icon, this.text, {super.key});

  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 16, color: AppColors.textSecondary),
        const SizedBox(width: 4),
        Flexible(
          child: Text(text,
              overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: AppColors.textSecondary)),
        ),
      ]);
}

/// A repair request in a list, for both customers and mechanics.
class RequestCard extends StatelessWidget {
  final RepairRequest request;
  final VoidCallback onTap;

  /// Shown under the description, for example the status or "Offer sent".
  final List<Widget> badges;
  final bool showCustomer;

  const RequestCard(
      {super.key, required this.request, required this.onTap, this.badges = const [], this.showCustomer = false});

  @override
  Widget build(BuildContext context) {
    return AppCard(
      onTap: onTap,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          CircleAvatar(
            backgroundColor: AppColors.primarySoft,
            child: Icon(categoryIcon(request.category), color: AppColors.primary, size: 22),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(request.carName, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              Text(
                '${request.isEmergency ? 'Emergency · ' : ''}${categoryLabel(request.category)}',
                style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
              ),
            ]),
          ),
          const SizedBox(width: 8),
          if ((request.agreedPrice ?? request.price) != null)
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(
                rupees(request.agreedPrice ?? request.price),
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primary),
              ),
              Text(
                request.agreedPrice != null
                    ? 'Agreed price'
                    : showCustomer
                        ? 'Customer offers'
                        : 'Your price',
                style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
              ),
            ]),
        ]),
        const SizedBox(height: 10),
        Text(request.description, maxLines: 2, overflow: TextOverflow.ellipsis),
        const SizedBox(height: 10),
        Wrap(spacing: 6, runSpacing: 6, children: [carStartsPill(request.carStarts), ...badges]),
        if (showCustomer) ...[
          const SizedBox(height: 10),
          Wrap(spacing: 12, runSpacing: 4, children: [
            IconText(Icons.person_outline_rounded, request.customer?.name ?? 'Customer'),
            if (request.address.isNotEmpty) IconText(Icons.place_outlined, request.address),
            if (request.createdAt != null) IconText(Icons.schedule_rounded, 'Sent ${timeAgo(request.createdAt!)}'),
          ]),
        ],
      ]),
    );
  }
}
