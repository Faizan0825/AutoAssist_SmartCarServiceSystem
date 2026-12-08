import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/widgets/common.dart';

class MechanicProfileScreen extends StatefulWidget {
  final String mechanicId;
  const MechanicProfileScreen({super.key, required this.mechanicId});

  @override
  State<MechanicProfileScreen> createState() => _MechanicProfileScreenState();
}

class _MechanicProfileScreenState extends State<MechanicProfileScreen> {
  late final Future<(AppUser, List<Review>)> _profile = _load();

  Future<(AppUser, List<Review>)> _load() async {
    final data = await ApiClient.get('/auth/mechanics/${widget.mechanicId}');
    return (AppUser.fromJson(data['mechanic']), [for (final r in data['reviews']) Review.fromJson(r)]);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mechanic')),
      body: FutureBuilder(
        future: _profile,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Padding(padding: const EdgeInsets.all(20), child: ErrorBanner('${snapshot.error}'));
          }
          if (!snapshot.hasData) return const Center(child: CircularProgressIndicator());
          final (mechanic, reviews) = snapshot.data!;

          return ListView(padding: const EdgeInsets.all(20), children: [
            Center(child: Avatar(mechanic.name, radius: 40)),
            const SizedBox(height: 12),
            Text(mechanic.name,
                textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
            if (mechanic.workshopName.isNotEmpty)
              Text(mechanic.workshopName,
                  textAlign: TextAlign.center, style: const TextStyle(color: AppColors.textSecondary)),
            if (mechanic.address.isNotEmpty)
              Text(mechanic.address,
                  textAlign: TextAlign.center, style: const TextStyle(color: AppColors.textSecondary)),
            const SizedBox(height: 20),
            AppCard(
              child: Row(children: [
                _fact(mechanic.reviewCount > 0 ? mechanic.rating.toStringAsFixed(1) : 'New', 'Rating'),
                _fact('${mechanic.completedJobs}', 'Jobs done'),
                _fact(mechanic.experienceYears > 0 ? '${mechanic.experienceYears} yrs' : '—', 'Experience'),
              ]),
            ),
            if (mechanic.bio.isNotEmpty) ...[const SectionTitle('About'), Text(mechanic.bio)],
            if (mechanic.specializations.isNotEmpty) ...[
              const SectionTitle('Skills'),
              Wrap(spacing: 8, runSpacing: 8, children: [for (final s in mechanic.specializations) Pill.good(s)]),
            ],
            const SectionTitle('Reviews'),
            if (reviews.isEmpty)
              const Text('No written reviews yet.', style: TextStyle(color: AppColors.textSecondary)),
            for (final review in reviews)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(
                          child: Text(review.customerName, style: const TextStyle(fontWeight: FontWeight.w800))),
                      const Icon(Icons.star_rounded, size: 18, color: AppColors.star),
                      Text('${review.rating}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    ]),
                    if (review.comment.isNotEmpty) Text(review.comment),
                  ]),
                ),
              ),
          ]);
        },
      ),
    );
  }

  Widget _fact(String value, String label) => Expanded(
        child: Column(children: [
          Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
          Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
        ]),
      );
}
