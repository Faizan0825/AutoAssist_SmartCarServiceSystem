import 'package:material_ui/material_ui.dart';
import '../../core/constants/app_colors.dart';
import '../../core/l10n.dart';
import '../../core/widgets/common.dart';

/// Shown while a request is open. Every number comes from the server: how many mechanics were told,
/// how far the search reached, how many offers arrived and how much time is left.
class SearchingRadar extends StatefulWidget {
  final int notified;
  final int offers;

  /// Null when the customer gave only a typed address, so there is no circle to speak of.
  final int? radiusKm;

  /// Seconds until the request closes.
  final int? secondsLeft;
  final IconData icon;

  const SearchingRadar({
    super.key,
    required this.notified,
    required this.offers,
    required this.icon,
    this.radiusKm,
    this.secondsLeft,
  });

  @override
  State<SearchingRadar> createState() => _SearchingRadarState();
}

class _SearchingRadarState extends State<SearchingRadar> with SingleTickerProviderStateMixin {
  late final _pulse = AnimationController(vsync: this, duration: const Duration(milliseconds: 2400));

  bool get _searching => widget.notified > 0 || widget.offers > 0;

  void _sync() {
    // Nothing moves when nobody was reached, or when the phone asks for less motion
    final move = _searching && !MediaQuery.disableAnimationsOf(context);
    if (move && !_pulse.isAnimating) {
      _pulse.repeat();
    } else if (!move && _pulse.isAnimating) {
      _pulse.reset();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sync();
  }

  @override
  void didUpdateWidget(SearchingRadar old) {
    super.didUpdateWidget(old);
    _sync();
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final seconds = widget.secondsLeft;
    // Once offers are in, they matter more than the animation
    final size = widget.offers > 0 ? 92.0 : 190.0;
    final title = widget.offers > 0
        ? tr('Waiting for more offers')
        : widget.notified > 0
            ? tr('Finding nearby mechanics…')
            : tr('No mechanic is online nearby yet');
    final message = widget.offers > 0
        ? tr('Compare the offers below and choose one.')
        : widget.notified > 0
            ? tr('Waiting for offers')
            : tr('Your request stays open. You can raise your price or give it more time.');

    return AppCard(
      child: Column(children: [
        AnimatedSize(
          duration: const Duration(milliseconds: 350),
          curve: Curves.easeOut,
          child: SizedBox(
            width: size,
            height: size,
            child: ExcludeSemantics(
              child: CustomPaint(
                painter: _RadarPainter(_pulse, active: _searching),
                child: Center(
                  child: CircleAvatar(
                    radius: size / 7,
                    backgroundColor: _searching ? AppColors.primary : AppColors.textSecondary,
                    child: Icon(widget.icon, color: Colors.white, size: size / 6.5),
                  ),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 12),
        Semantics(
          liveRegion: true,
          child: Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        ),
        const SizedBox(height: 4),
        Text(message, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.textSecondary)),
        const SizedBox(height: 12),
        Wrap(alignment: WrapAlignment.center, spacing: 8, runSpacing: 8, children: [
          Pill.good(tr(widget.notified == 1 ? '{n} mechanic notified' : '{n} mechanics notified', {'n': widget.notified})),
          Pill(tr(widget.offers == 1 ? '{n} offer' : '{n} offers', {'n': widget.offers})),
          if (widget.radiusKm != null) Pill(tr('Within {km} km', {'km': widget.radiusKm})),
          if (seconds != null && seconds > 0)
            Pill.warning(tr('{time} left', {'time': '${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')}'})),
        ]),
      ]),
    );
  }
}

class _RadarPainter extends CustomPainter {
  final Animation<double> pulse;
  final bool active;
  _RadarPainter(this.pulse, {required this.active}) : super(repaint: pulse);

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final outer = size.shortestSide / 2;
    final color = active ? AppColors.primary : AppColors.textSecondary;

    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = color.withValues(alpha: 0.18);
    for (final share in const [0.45, 0.72, 0.99]) {
      canvas.drawCircle(center, outer * share, ring);
    }
    if (!pulse.isAnimating) return;

    // Three waves, one third apart, that fade as they travel outwards
    for (var wave = 0; wave < 3; wave++) {
      final progress = (pulse.value + wave / 3) % 1;
      canvas.drawCircle(center, outer * (0.28 + 0.72 * progress), Paint()..color = color.withValues(alpha: 0.2 * (1 - progress)));
    }
  }

  @override
  bool shouldRepaint(_RadarPainter old) => old.active != active || old.pulse != pulse;
}
