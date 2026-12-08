# AutoAssist mobile app

Flutter app for Android and iPhone. Customers and mechanics use the same app and get their own screens after signing in.

- **Customer**: describe the problem, say whether the car starts, choose the car, set a price, compare live offers and mechanic profiles, accept one, follow the repair, leave a review.
- **Mechanic**: browse open requests, accept the customer's price or send another one, chat, call, get directions, start and complete the repair.

## Run it

You need the [Flutter SDK](https://docs.flutter.dev/get-started/install) and Android Studio (or a Mac with Xcode for iPhone).

1. Start the API in `backend/express-api` (`npm run dev`, port 5000).
2. In this folder run `flutter pub get`.
3. Start the app:

```bash
# Android emulator
flutter run

# Real phone on the same Wi-Fi: use your computer's IP address
flutter run --dart-define=API_URL=http://192.168.1.10:5000

# iPhone simulator
flutter run --dart-define=API_URL=http://localhost:5000
```

Plain `http://` is only for testing on your own network. Use an `https://` API for a release build:

```bash
flutter build apk --dart-define=API_URL=https://your-api.example.com
```

## Code

```
lib/
  app.dart, main.dart   Start-up, and which screens to show for the signed-in user
  core/                 Session, API client, live updates, models, theme, shared widgets
  features/
    auth/               Sign in and register
    customer/           Home, new request, offers, mechanic profile
    mechanic/           Jobs, my offers, job screen
    chat/               Messages
    account/            Profile, availability, sign out
```