import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/format.dart';
import '../../core/l10n.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/widgets/common.dart';

/// What a customer may know about a mechanic before booking: no phone number, no address.
class MechanicProfileScreen extends StatefulWidget {
  final String mechanicId;
  const MechanicProfileScreen({super.key, required this.mechanicId});

  @override
  State<MechanicProfileScreen> createState() => _MechanicProfileScreenState();
}

class _MechanicProfileScreenState extends State<MechanicProfileScreen> {
  AppUser? _mechanic;
  List<Review> _reviews = [];
  String? _error;

  @override
  void initState() {
    super.initState();
    ApiClient.get('/auth/mechanics/${widget.mechanicId}').then((data) {
      final map = Json.from(data as Map);
      if (!mounted) return;
      setState(() {
        _mechanic = AppUser.fromJson(Json.from(map['mechanic'] as Map));
        _reviews = [for (final r in map['reviews'] as List) Review.fromJson(Json.from(r as Map))];
      });
    }).catchError((Object e) {
      if (mounted) setState(() => _error = '$e');
    });
  }

  @override
  Widget build(BuildContext context) {
    final m = _mechanic;
    return Scaffold(
      appBar: AppBar(title: Text(tr('Mechanic'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (_error != null) ErrorBanner(_error!),
        if (m == null && _error == null) const Skeleton(count: 2, height: 140),
        if (m != null) ...[
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Avatar(m.name, radius: 30, fileId: m.avatarId),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Flexible(child: Text(m.name, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
                      if (m.verificationStatus == 'VERIFIED') ...[const SizedBox(width: 6), Pill.good(tr('Verified'))],
                    ]),
                    Text(m.workshopName.isEmpty ? tr('Mobile mechanic') : m.workshopName, style: const TextStyle(color: AppColors.textSecondary)),
                    const SizedBox(height: 4),
                    RatingText(m),
                  ]),
                ),
              ]),
              const SizedBox(height: 14),
              Row(children: [
                _fact(tr('Jobs done'), '${m.completedJobs}'),
                _fact(tr('Experience'), m.experienceYears > 0 ? tr('{n} years', {'n': m.experienceYears}) : '–'),
                _fact(tr('Reviews'), '${m.reviewCount}'),
              ]),
              if (m.bio.isNotEmpty) ...[const SizedBox(height: 12), Text(m.bio)],
              if (m.specializations.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(spacing: 8, runSpacing: 8, children: [for (final s in m.specializations) Pill(s)]),
              ],
              if (m.serviceCategories.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(spacing: 8, runSpacing: 8, children: [for (final c in m.serviceCategories) Pill.good(categoryName(c))]),
              ],
            ]),
          ),
          const SectionTitle('Customer reviews'),
          if (_reviews.isEmpty) Text(tr('No reviews yet'), style: const TextStyle(color: AppColors.textSecondary)),
          for (final r in _reviews)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(r.customerName, style: const TextStyle(fontWeight: FontWeight.w800))),
                    for (var i = 1; i <= 5; i++) Icon(i <= r.rating ? Icons.star_rounded : Icons.star_outline_rounded, size: 18, color: AppColors.star),
                  ]),
                  if (r.comment.isNotEmpty) Text(r.comment),
                  if (r.at != null) Text(date(r.at!), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                ]),
              ),
            ),
        ],
      ]),
    );
  }

  Widget _fact(String label, String value) => Expanded(
        child: Column(children: [
          Text(value, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
        ]),
      );
}
