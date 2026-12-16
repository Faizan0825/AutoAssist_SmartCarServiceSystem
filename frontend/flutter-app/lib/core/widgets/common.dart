import 'dart:async';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../constants/app_colors.dart';
import '../format.dart';
import '../l10n.dart';
import '../models/models.dart';
import '../network/api_client.dart';
import '../session.dart';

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

void callPhone(String phone) => _open(Uri(scheme: 'tel', path: phone.replaceAll(RegExp(r'[\s-]'), '')),
    tr('Could not open the phone app. Number: {phone}', {'phone': formatPhone(phone)}));

void openDirections(String destination) => _open(
      Uri.https('www.google.com', '/maps/dir/', {'api': '1', 'destination': destination}),
      tr('Could not open the maps app.'),
    );

Future<bool> confirmAction(BuildContext context,
    {required String title, required String message, required String action}) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: Text(tr('Go back'))),
        TextButton(onPressed: () => Navigator.pop(context, true), child: Text(action)),
      ],
    ),
  );
  return confirmed ?? false;
}

/// Asks for a short text, for example the reason of a cancellation. Returns null when the person goes back.
Future<String?> askText(BuildContext context,
    {required String title, required String label, required String action, int minLength = 3, int maxLength = 500}) {
  final controller = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (context) {
      String? error;
      return StatefulBuilder(
        builder: (context, setState) => AlertDialog(
          title: Text(title),
          content: TextField(
            controller: controller,
            autofocus: true,
            minLines: 2,
            maxLines: 4,
            maxLength: maxLength,
            decoration: InputDecoration(labelText: label, errorText: error),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context), child: Text(tr('Go back'))),
            TextButton(
              onPressed: () {
                final text = controller.text.trim();
                if (text.length < minLength) {
                  setState(() => error = tr('Please write at least {n} characters.', {'n': minLength}));
                } else {
                  Navigator.pop(context, text);
                }
              },
              child: Text(action),
            ),
          ],
        ),
      );
    },
  );
}

class AppCard extends StatelessWidget {
  final Widget child;
  final VoidCallback? onTap;
  final bool highlighted;
  final EdgeInsetsGeometry padding;

  const AppCard({super.key, required this.child, this.onTap, this.highlighted = false, this.padding = const EdgeInsets.all(16)});

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(20);
    return DecoratedBox(
      decoration: BoxDecoration(borderRadius: radius, boxShadow: AppColors.cardShadow),
      child: Material(
        color: Colors.white,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: highlighted ? const BorderSide(color: AppColors.primary, width: 2) : BorderSide.none,
        ),
        child: InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
      ),
    );
  }
}

/// A coloured rounded square with an icon, at the start of list rows and cards.
class IconBadge extends StatelessWidget {
  final IconData icon;
  final Color color;
  final Color background;
  final double size;
  const IconBadge(this.icon, {super.key, this.color = AppColors.primary, this.background = AppColors.primarySoft, this.size = 44});

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(size * 0.32)),
        child: Icon(icon, color: color, size: size * 0.52),
      );
}

/// A card that leads to another screen: icon, title, one line of text and an arrow.
class ActionTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  final Color color;
  final Color background;
  const ActionTile({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
    this.color = AppColors.primary,
    this.background = AppColors.primarySoft,
  });

  @override
  Widget build(BuildContext context) => AppCard(
        onTap: onTap,
        padding: const EdgeInsets.all(14),
        child: Row(children: [
          IconBadge(icon, color: color, background: background),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              const SizedBox(height: 2),
              Text(subtitle, style: const TextStyle(color: AppColors.textSecondary, fontSize: 13)),
            ]),
          ),
          const Icon(Icons.chevron_right_rounded, color: AppColors.textSecondary),
        ]),
      );
}

/// Repeats a decoration animation, unless the phone asks for less motion.
void _followMotionSetting(AnimationController controller, BuildContext context) {
  if (MediaQuery.maybeDisableAnimationsOf(context) ?? false) {
    controller.value = 0.5;
  } else if (!controller.isAnimating) {
    controller.repeat();
  }
}

/// A small dot that pulses, for things that are live right now.
class LiveDot extends StatefulWidget {
  final Color color;
  final double size;
  const LiveDot({super.key, this.color = AppColors.accent, this.size = 8});

  @override
  State<LiveDot> createState() => _LiveDotState();
}

class _LiveDotState extends State<LiveDot> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _followMotionSetting(_controller, context);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final size = widget.size;
    return SizedBox(
      width: size * 2.2,
      height: size * 2.2,
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, _) => Stack(alignment: Alignment.center, children: [
          Container(
            width: size * (1 + 1.2 * _controller.value),
            height: size * (1 + 1.2 * _controller.value),
            decoration: BoxDecoration(shape: BoxShape.circle, color: widget.color.withValues(alpha: 0.35 * (1 - _controller.value))),
          ),
          Container(width: size, height: size, decoration: BoxDecoration(shape: BoxShape.circle, color: widget.color)),
        ]),
      ),
    );
  }
}

/// The blue gradient area at the top of the main screens.
class GradientHeader extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  const GradientHeader({super.key, required this.child, this.padding = const EdgeInsets.fromLTRB(20, 12, 12, 28)});

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light, // white status bar icons on the blue
        child: Container(
          decoration: const BoxDecoration(
            gradient: AppColors.brandGradient,
            borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
          ),
          child: SafeArea(bottom: false, child: Padding(padding: padding, child: child)),
        ),
      );
}

class SectionTitle extends StatelessWidget {
  final String text;
  const SectionTitle(this.text, {super.key});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 24, bottom: 10),
        child: Text(tr(text), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, letterSpacing: -0.2)),
      );
}

class ErrorBanner extends StatelessWidget {
  final String message;
  final VoidCallback? onRetry;
  const ErrorBanner(this.message, {super.key, this.onRetry});

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.fromLTRB(14, 12, 8, 12),
        decoration: BoxDecoration(color: AppColors.dangerSoft, borderRadius: BorderRadius.circular(16)),
        child: Row(children: [
          const Icon(Icons.error_outline_rounded, color: AppColors.danger),
          const SizedBox(width: 10),
          Expanded(child: Text(message, style: const TextStyle(color: AppColors.danger, fontWeight: FontWeight.w600))),
          if (onRetry != null) TextButton(onPressed: onRetry, child: Text(tr('Try again'))),
        ]),
      );
}

/// Says what is happening now and what to do next.
class StatusBanner extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  final bool warning;
  const StatusBanner({super.key, required this.icon, required this.title, required this.message, this.warning = false});

  @override
  Widget build(BuildContext context) {
    final color = warning ? AppColors.warningText : AppColors.primaryText;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
          color: warning ? AppColors.warningSoft : AppColors.primarySoft, borderRadius: BorderRadius.circular(18)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon, color: warning ? AppColors.warningText : AppColors.primary, size: 28),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: color)),
            if (message.isNotEmpty) ...[const SizedBox(height: 2), Text(message, style: TextStyle(color: color))],
          ]),
        ),
      ]),
    );
  }
}

class EmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  const EmptyState({super.key, required this.icon, required this.title, this.message = ''});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
        child: Column(children: [
          Container(
            width: 84,
            height: 84,
            decoration: const BoxDecoration(color: AppColors.primarySoft, shape: BoxShape.circle),
            child: Icon(icon, size: 40, color: AppColors.primary),
          ),
          const SizedBox(height: 16),
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          if (message.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(message, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.textSecondary)),
          ],
        ]),
      );
}

/// Card-shaped placeholders with a moving shine while a screen loads.
class Skeleton extends StatefulWidget {
  final int count;
  final double height;
  const Skeleton({super.key, this.count = 3, this.height = 96});

  @override
  State<Skeleton> createState() => _SkeletonState();
}

class _SkeletonState extends State<Skeleton> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 1300));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _followMotionSetting(_controller, context);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _controller,
        builder: (context, _) {
          final t = _controller.value * 3 - 1; // the shine moves from left to right
          final shine = LinearGradient(
            begin: Alignment(t - 1, 0),
            end: Alignment(t + 1, 0),
            colors: const [AppColors.muted, Color(0xFFF8FAFD), AppColors.muted],
          );
          Widget bar(double width, double height) => Container(
                width: width,
                height: height,
                decoration: BoxDecoration(gradient: shine, borderRadius: BorderRadius.circular(6)),
              );
          return Column(children: [
            for (var i = 0; i < widget.count; i++)
              Container(
                height: widget.height,
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), boxShadow: AppColors.cardShadow),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Container(width: 44, height: 44, decoration: BoxDecoration(gradient: shine, borderRadius: BorderRadius.circular(14))),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      bar(140, 14),
                      const SizedBox(height: 10),
                      bar(double.infinity, 10),
                      if (widget.height > 80) ...[const SizedBox(height: 8), bar(90, 10)],
                    ]),
                  ),
                ]),
              ),
          ]);
        },
      );
}

class Pill extends StatelessWidget {
  final String text;
  final Color background;
  final Color color;
  final bool live;
  const Pill(this.text, {super.key, this.background = AppColors.muted, this.color = AppColors.textPrimary, this.live = false});

  const Pill.good(this.text, {super.key})
      : background = AppColors.primarySoft,
        color = AppColors.primaryText,
        live = false;
  const Pill.success(this.text, {super.key})
      : background = AppColors.successSoft,
        color = AppColors.successText,
        live = false;
  const Pill.warning(this.text, {super.key})
      : background = AppColors.warningSoft,
        color = AppColors.warningText,
        live = false;
  const Pill.bad(this.text, {super.key})
      : background = AppColors.dangerSoft,
        color = AppColors.danger,
        live = false;

  /// Something happening now, with a pulsing dot.
  const Pill.live(this.text, {super.key})
      : background = AppColors.accentSoft,
        color = AppColors.accentText,
        live = true;

  @override
  Widget build(BuildContext context) => Container(
        padding: EdgeInsetsDirectional.fromSTEB(live ? 4 : 10, 4, 10, 4),
        decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(20)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (live) ...[LiveDot(color: color, size: 6), const SizedBox(width: 2)],
          Text(text, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700)),
        ]),
      );
}

Widget carStartsPill(String? value) => switch (value) {
      'YES' => Pill.good(tr('Car starts')),
      'SOMETIMES' => Pill.warning(tr('Starts sometimes')),
      'NO' => Pill.bad(tr("Car doesn't start")),
      _ => const SizedBox.shrink(),
    };

Widget requestStatusPill(RepairRequest request) {
  final text = request.isExpired && request.isOpen ? tr('Time ran out') : statusLabel(request.status);
  if (request.isExpired) return Pill(text);
  return switch (request.status) {
    'OPEN' || 'BIDDING' || 'EN_ROUTE' || 'IN_PROGRESS' => Pill.live(text),
    'DISPUTED' => Pill.bad(text),
    'CANCELLED' || 'EXPIRED' || 'REFUNDED' => Pill(text),
    'COMPLETED' || 'CLOSED' => Pill.success(text),
    _ => Pill.good(text),
  };
}

/// A photo, video thumbnail placeholder or document stored privately on the server.
class PrivateImage extends StatefulWidget {
  final String fileId;
  final double size;
  final double radius;
  final bool circle;
  const PrivateImage(this.fileId, {super.key, this.size = 72, this.radius = 12, this.circle = false});

  static final _cache = <String, Future<Uint8List>>{};

  static Future<Uint8List> load(String id) => _cache.putIfAbsent(id, () {
        final future = ApiClient.download(id);
        future.catchError((Object _) {
          _cache.remove(id);
          return Uint8List(0);
        });
        return future;
      });

  @override
  State<PrivateImage> createState() => _PrivateImageState();
}

class _PrivateImageState extends State<PrivateImage> {
  late Future<Uint8List> _bytes = PrivateImage.load(widget.fileId);

  @override
  void didUpdateWidget(PrivateImage old) {
    super.didUpdateWidget(old);
    if (old.fileId != widget.fileId) _bytes = PrivateImage.load(widget.fileId);
  }

  @override
  Widget build(BuildContext context) {
    Widget box(Widget child) => ClipRRect(
          borderRadius: BorderRadius.circular(widget.circle ? widget.size : widget.radius),
          child: SizedBox(width: widget.size, height: widget.size, child: child),
        );
    return FutureBuilder<Uint8List>(
      future: _bytes,
      builder: (context, snapshot) {
        if (snapshot.hasError || (snapshot.hasData && snapshot.data!.isEmpty)) {
          return box(ColoredBox(color: AppColors.muted, child: Icon(Icons.broken_image_outlined, size: widget.size / 3)));
        }
        if (!snapshot.hasData) return box(const ColoredBox(color: AppColors.muted));
        return GestureDetector(
          onTap: () => showDialog<void>(
            context: context,
            builder: (context) => Dialog(
              backgroundColor: Colors.black,
              child: InteractiveViewer(child: Image.memory(snapshot.data!, errorBuilder: (_, __, ___) => const Icon(Icons.description_outlined, color: Colors.white, size: 64))),
            ),
          ),
          child: box(Image.memory(snapshot.data!,
              fit: BoxFit.cover,
              errorBuilder: (_, __, ___) => const ColoredBox(color: AppColors.muted, child: Icon(Icons.description_outlined)))),
        );
      },
    );
  }
}

/// Photos of a job, a request or a chat.
class PhotoWrap extends StatelessWidget {
  final List<String> ids;
  final double size;
  const PhotoWrap(this.ids, {super.key, this.size = 80});

  @override
  Widget build(BuildContext context) =>
      Wrap(spacing: 8, runSpacing: 8, children: [for (final id in ids) PrivateImage(id, size: size)]);
}

final _picker = ImagePicker();

/// Lets the person take or choose pictures. Returns the bytes of up to [max] images.
Future<List<Uint8List>> pickPhotos(BuildContext context, {int max = 6, bool camera = true}) async {
  final source = await showModalBottomSheet<ImageSource>(
    context: context,
    builder: (context) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (camera)
          ListTile(
            leading: const Icon(Icons.photo_camera_rounded),
            title: Text(tr('Take a photo')),
            onTap: () => Navigator.pop(context, ImageSource.camera),
          ),
        ListTile(
          leading: const Icon(Icons.photo_library_rounded),
          title: Text(tr('Choose from the gallery')),
          onTap: () => Navigator.pop(context, ImageSource.gallery),
        ),
      ]),
    ),
  );
  if (source == null) return [];
  try {
    final files = source == ImageSource.camera
        ? [if (await _picker.pickImage(source: source, maxWidth: 1600, imageQuality: 80) case final file?) file]
        : await _picker.pickMultiImage(maxWidth: 1600, imageQuality: 80, limit: max);
    return [for (final file in files.take(max)) await file.readAsBytes()];
  } catch (_) {
    showMessage(tr('The photo could not be added.'));
    return [];
  }
}

class Avatar extends StatelessWidget {
  final String name;
  final String? fileId;
  final double radius;
  const Avatar(this.name, {super.key, this.radius = 22, this.fileId});

  @override
  Widget build(BuildContext context) {
    if (fileId != null) return PrivateImage(fileId!, size: radius * 2, circle: true);
    return Container(
      width: radius * 2,
      height: radius * 2,
      alignment: Alignment.center,
      decoration: const BoxDecoration(shape: BoxShape.circle, gradient: AppColors.brandGradient),
      child: Text(
        name.isEmpty ? '?' : name[0].toUpperCase(),
        style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: radius * 0.8),
      ),
    );
  }
}

class RatingText extends StatelessWidget {
  final AppUser mechanic;
  const RatingText(this.mechanic, {super.key});

  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        const Icon(Icons.star_rounded, size: 18, color: AppColors.star),
        const SizedBox(width: 2),
        Text(
          mechanic.reviewCount > 0 ? '${mechanic.rating.toStringAsFixed(1)} (${mechanic.reviewCount})' : tr('New'),
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
        ),
      ]);
}

class StarPicker extends StatelessWidget {
  final int value;
  final ValueChanged<int> onChanged;
  const StarPicker({super.key, required this.value, required this.onChanged});

  @override
  Widget build(BuildContext context) => Row(children: [
        for (var star = 1; star <= 5; star++)
          IconButton(
            tooltip: tr('{n} stars', {'n': star}),
            onPressed: () => onChanged(star),
            icon: Icon(star <= value ? Icons.star_rounded : Icons.star_outline_rounded, color: AppColors.star, size: 34),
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
          child: Text(text, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: AppColors.textSecondary)),
        ),
      ]);
}

/// A workshop, spare-parts shop or petrol station from OpenStreetMap, shown on the maps.
typedef MapPlace = ({String id, String kind, String type, String name, LatLng point});

/// The kinds of places on the maps: the English label, icon and colour of each.
const Map<String, (String, IconData, Color)> mapPlaceKinds = {
  'WORKSHOP': ('Workshop', Icons.build_rounded, AppColors.primary),
  'PARTS': ('Spare parts', Icons.settings_rounded, AppColors.accent),
  'FUEL': ('Petrol stations', Icons.local_gas_station_rounded, AppColors.success),
};

/// A map that shows only workshops, spare-parts shops and petrol stations, on a plain background without other shops.
/// Tap it to choose a place when [onTap] is given.
class AppMap extends StatefulWidget {
  final LatLng center;
  final double zoom;
  final List<({LatLng point, Color color, IconData icon, String label})> pins;
  final ValueChanged<LatLng>? onTap;
  final double height;

  /// Off where the places would only be in the way.
  final bool showPlaces;

  const AppMap({super.key, required this.center, this.zoom = 14, this.pins = const [], this.onTap, this.height = 220, this.showPlaces = true});

  @override
  State<AppMap> createState() => _AppMapState();
}

class _AppMapState extends State<AppMap> {
  /// Answers by area of about 1 km, kept while the app runs.
  static final Map<String, Future<List<MapPlace>>> _areas = {};

  final Set<String> _hidden = {};
  final Map<String, MapPlace> _places = {};
  Timer? _moved;

  @override
  void initState() {
    super.initState();
    _load(widget.center);
  }

  @override
  void didUpdateWidget(AppMap old) {
    super.didUpdateWidget(old);
    if (old.center != widget.center) _load(widget.center);
  }

  @override
  void dispose() {
    _moved?.cancel();
    super.dispose();
  }

  static Future<List<MapPlace>> _fetch(double lat, double lng) async {
    final data = await ApiClient.get('/places/nearby?lat=$lat&lng=$lng') as List;
    return [
      for (final p in data.cast<Map<String, dynamic>>())
        (
          id: p['id'] as String,
          kind: p['kind'] as String,
          type: p['type'] as String,
          name: p['name'] as String,
          point: LatLng((p['lat'] as num).toDouble(), (p['lng'] as num).toDouble()),
        ),
    ];
  }

  Future<void> _load(LatLng at) async {
    if (!widget.showPlaces || Session.token == null) return;
    final lat = (at.latitude * 100).round() / 100;
    final lng = (at.longitude * 100).round() / 100;
    final key = '$lat,$lng';
    final answer = _areas[key] ??= _fetch(lat, lng);
    try {
      final places = await answer;
      if (!mounted) return;
      setState(() {
        for (final place in places) {
          _places[place.id] = place;
        }
      });
    } catch (_) {
      // The map works without the places; a later visit asks again
      _areas.remove(key);
    }
  }

  @override
  Widget build(BuildContext context) {
    final places = _places.values.where((p) => mapPlaceKinds.containsKey(p.kind) && !_hidden.contains(p.kind)).toList();
    final kindsShown = {for (final p in _places.values) p.kind};
    return ClipRRect(
      borderRadius: BorderRadius.circular(18),
      child: SizedBox(
        height: widget.height,
        child: Stack(children: [
          FlutterMap(
            key: ValueKey('${widget.center.latitude},${widget.center.longitude},${widget.pins.length}'),
            options: MapOptions(
              initialCenter: widget.center,
              initialZoom: widget.zoom,
              onTap: widget.onTap == null ? null : (_, point) => widget.onTap!(point),
              // Moving the map far enough loads the places of the new area
              onPositionChanged: (camera, hasGesture) {
                if (!hasGesture) return;
                _moved?.cancel();
                _moved = Timer(const Duration(milliseconds: 700), () => _load(camera.center));
              },
            ),
            children: [
              // A plain background: streets and areas, without restaurants, banks and other shops
              TileLayer(
                urlTemplate: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
                subdomains: const ['a', 'b', 'c', 'd'],
                retinaMode: RetinaMode.isHighDensity(context),
                userAgentPackageName: 'pk.autoassist.app',
              ),
              MarkerLayer(markers: [
                for (final place in places)
                  Marker(
                    point: place.point,
                    width: 28,
                    height: 28,
                    child: Tooltip(
                      message: place.name == place.type ? tr(place.type) : '${place.name}\n${tr(place.type)}',
                      child: _PlaceDot(mapPlaceKinds[place.kind]!),
                    ),
                  ),
                for (final pin in widget.pins)
                  Marker(
                    point: pin.point,
                    width: 44,
                    height: 44,
                    child: Tooltip(message: pin.label, child: Icon(pin.icon, color: pin.color, size: 40)),
                  ),
              ]),
            ],
          ),
          if (kindsShown.isNotEmpty)
            PositionedDirectional(
              top: 8,
              start: 8,
              end: 8,
              child: Wrap(spacing: 6, runSpacing: 6, children: [
                for (final kind in mapPlaceKinds.keys)
                  if (kindsShown.contains(kind))
                    _PlaceFilter(
                      label: tr(mapPlaceKinds[kind]!.$1),
                      icon: mapPlaceKinds[kind]!.$2,
                      color: mapPlaceKinds[kind]!.$3,
                      on: !_hidden.contains(kind),
                      onTap: () => setState(() => _hidden.contains(kind) ? _hidden.remove(kind) : _hidden.add(kind)),
                    ),
              ]),
            ),
          const PositionedDirectional(
            bottom: 0,
            end: 0,
            child: ColoredBox(
              color: Color(0xCCFFFFFF),
              child: Padding(padding: EdgeInsets.symmetric(horizontal: 4, vertical: 1), child: Text('© OpenStreetMap contributors © CARTO', style: TextStyle(fontSize: 10))),
            ),
          ),
        ]),
      ),
    );
  }
}

class _PlaceDot extends StatelessWidget {
  final (String, IconData, Color) kind;
  const _PlaceDot(this.kind);

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: BoxDecoration(
          color: kind.$3,
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white, width: 2),
          boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 3)],
        ),
        child: Center(child: Icon(kind.$2, color: Colors.white, size: 15)),
      );
}

/// Switches one kind of place on or off.
class _PlaceFilter extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color color;
  final bool on;
  final VoidCallback onTap;
  const _PlaceFilter({required this.label, required this.icon, required this.color, required this.on, required this.onTap});

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        toggled: on,
        child: Material(
          color: on ? Colors.white : const Color(0xE6F1F5F9),
          shape: StadiumBorder(side: BorderSide(color: on ? color : AppColors.border)),
          elevation: on ? 1 : 0,
          child: InkWell(
            customBorder: const StadiumBorder(),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(icon, size: 15, color: on ? color : AppColors.textSecondary),
                const SizedBox(width: 4),
                Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: on ? AppColors.textPrimary : AppColors.textSecondary)),
              ]),
            ),
          ),
        ),
      );
}

/// A repair request in a list, for both customers and mechanics.
class RequestCard extends StatelessWidget {
  final RepairRequest request;
  final VoidCallback onTap;

  /// Shown under the description, for example the status or "Offer sent".
  final List<Widget> badges;
  final bool showCustomer;

  const RequestCard({super.key, required this.request, required this.onTap, this.badges = const [], this.showCustomer = false});

  @override
  Widget build(BuildContext context) {
    final price = request.agreedPrice ?? request.price;
    return AppCard(
      onTap: onTap,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          request.isEmergency
              ? IconBadge(categoryIcon(request.category), color: AppColors.danger, background: AppColors.dangerSoft)
              : IconBadge(categoryIcon(request.category)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(request.carName, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              Text(
                '${request.isEmergency ? '${tr('Emergency')} · ' : ''}${categoryName(request.category)}',
                style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
              ),
            ]),
          ),
          const SizedBox(width: 8),
          if (price != null)
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(rupees(price), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primary)),
              Text(
                request.agreedPrice != null ? tr('Agreed price') : showCustomer ? tr('Customer offers') : tr('Your price'),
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
            IconText(Icons.person_outline_rounded, request.customer?.name ?? tr('Customer')),
            if (request.address.isNotEmpty) IconText(Icons.place_outlined, request.address),
            if (request.distanceKm != null) IconText(Icons.near_me_outlined, '${request.distanceKm} km'),
            if (request.createdAt != null) IconText(Icons.schedule_rounded, timeAgo(request.createdAt!)),
          ]),
        ],
      ]),
    );
  }
}

/// A text field with the app's spacing.
Widget field(
  TextEditingController controller,
  String label, {
  TextInputType? type,
  bool obscure = false,
  int maxLines = 1,
  int? maxLength,
  String? hint,
  String? Function(String?)? validator,
  Widget? suffix,
  Iterable<String>? autofill,
  TextInputAction? action,
  ValueChanged<String>? onChanged,
}) =>
    Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: TextFormField(
        controller: controller,
        keyboardType: type,
        obscureText: obscure,
        maxLines: obscure ? 1 : maxLines,
        maxLength: maxLength,
        autofillHints: autofill,
        textInputAction: action,
        onChanged: onChanged,
        autovalidateMode: AutovalidateMode.onUserInteractionIfError,
        decoration: InputDecoration(labelText: label, hintText: hint, suffixIcon: suffix, counterText: ''),
        validator: validator,
      ),
    );

String? needed(String? value, [String? message]) =>
    value == null || value.trim().isEmpty ? (message ?? tr('This is required.')) : null;
