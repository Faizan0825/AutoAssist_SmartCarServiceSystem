# AutoAssist Flutter Mobile Client

Cross-platform mobile application for the AutoAssist Smart Car Service System.
Supports both iOS and Android.

## Features
- **Vehicle Garage**: Register, manage, and track vehicle specs & mileage.
- **Service Booking**: Select service packages (Oil change, brake inspection, routine maintenance) and choose preferred date & time.
- **Live Service Progress**: Real-time stage tracking (Inspection -> Bay -> In-Progress -> QA -> Ready).
- **Emergency Roadside Assistance**: One-tap SOS request.

## Directory Structure
```
lib/
├── core/
│   ├── constants/    # App colors, strings, API URLs
│   ├── network/      # HTTP client and endpoints
│   ├── theme/        # Material 3 theme configuration
│   └── utils/        # Formatters and validators
├── features/
│   ├── auth/         # Login, Register screens
│   ├── home/         # Primary dashboard & navigation
│   ├── vehicles/     # Vehicle garage management
│   ├── booking/      # Service appointment wizard
│   └── tracking/     # Live vehicle repair progress & Socket.io
├── app.dart          # MaterialApp root
└── main.dart         # Flutter main entry point
```

## Running the App
Ensure Flutter SDK is installed and added to your PATH:
```bash
flutter pub get
flutter run
```
