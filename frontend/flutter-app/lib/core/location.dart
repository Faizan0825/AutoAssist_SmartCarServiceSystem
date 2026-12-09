import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'l10n.dart';
import 'widgets/common.dart';

/// The phone's position, or null with a message that says what to do.
Future<LatLng?> currentPosition() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) {
      showMessage(tr('Please turn on the location of your phone.'));
      return null;
    }
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
    if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
      showMessage(tr('Please allow AutoAssist to use your location, or choose the place on the map.'));
      return null;
    }
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 12)),
    );
    return LatLng(position.latitude, position.longitude);
  } catch (_) {
    showMessage(tr('Your position could not be found. Please choose the place on the map.'));
    return null;
  }
}
