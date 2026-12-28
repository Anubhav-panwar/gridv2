# Grid app icons

## Expo app (apps/mobile)
1. Copy everything in `Expo app assets` into `apps/mobile/assets`, replacing `icon.png` and `adaptive-icon.png`.
2. In `app.json`, add the monochrome image (Android themed icons):

```json
"adaptiveIcon": {
  "foregroundImage": "./assets/adaptive-icon.png",
  "monochromeImage": "./assets/adaptive-icon-monochrome.png",
  "backgroundColor": "#FFFFFF"
}
```

3. In the `expo-notifications` plugin, change the icon. Android needs a white shape on a transparent background there; the full-colour icon shows as a solid block.

```json
["expo-notifications", { "icon": "./assets/notification-icon.png", "color": "#0F4A3A" }]
```

4. Make a new native build. Icons do not change through an over-the-air update.

## Store listings
- `App Store 1024.png`: App Store Connect
- `Play Store 512.png`: Google Play Console

Upload both square. Apple and Google round the corners themselves.

## Native projects (only if not using Expo)
- iOS: put `AppIcon.appiconset` in `Assets.xcassets`.
- Android: merge `res` into `app/src/main/res`.

Green: #0F4A3A. Lettering: Inter Bold.
