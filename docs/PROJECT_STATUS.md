# Pine-Sight Project Status

Quick reference for what was done on Pine-Sight over the past days and what remains.

---

## What we did

- **Repo and build**
  - Cloned [pine-sight](https://github.com/Psych0p0mp565/pine-sight) into the workspace.
  - Switched from Expo Go to a proper installable app: added `frontend/app.json`, `frontend/eas.json`, and npm scripts for `expo run:android` and EAS production builds.

- **Design alignment**
  - Updated `frontend/App.js` to match the capstone Design section: tabs (Home, Diagnose, Fields, History), geotagging/geofencing (fields with center + radius), and history; added `frontend/app.json` location permissions for Android/iOS.

- **Full-stack backend (Node + MongoDB)**
  - New `backend-node`: Express, JWT auth (register/login/me), MongoDB (Mongoose) for users, fields, scans; admin-only route for users; static admin UI under `/admin` in `backend-node/public`.
  - MongoDB Atlas: DB user and `backend-node/.env` with `MONGO_URI` (and later `DETECTION_URL`); password/encoding fixes for Atlas auth.

- **Detection API**
  - Old Python backend removed per “full switch to Node.” A minimal FastAPI app re-added under `backend` (e.g. `backend/main.py`) for image upload and placeholder detection response.

- **Single-URL / proxy**
  - In `backend-node/index.js`: added `http-proxy-middleware`; `/api/detect` proxies to `DETECTION_URL` (FastAPI). The app can use one base URL (e.g. ngrok) for both API and detection.

- **Mobile app: auth and APIs**
  - `frontend/App.js`: login/register against Node; persisted token and user; load/save fields and scans from/to Node; configurable API base and detection URL (emulator vs phone vs ngrok).

- **Offline and sync**
  - NetInfo, AsyncStorage: offline queue for fields and scans; cached login; when back online, sync pending items to Node (`frontend/App.js`).

- **TFLite (scaffold only)**
  - Added `react-native-fast-tflite`, `frontend/metro.config.js` for `.tflite`, placeholder `frontend/assets/models/mealybug.tflite`, and a “use local model” toggle in the Diagnose screen. No real preprocessing/postprocessing yet; native crash (expo-location/TFLite vs Expo modules) led to temporarily removing TFLite, then re-adding it with a note to rebuild.

- **Android run environment**
  - `frontend/android/local.properties` with `sdk.dir` so Gradle finds the Android SDK.
  - User set JAVA_HOME and PATH (JDK 17, platform-tools) so `expo run:android` and device/emulator work.

- **Docs**
  - `docs/SETUP_AND_ARCH.md`: what’s built, code map, run steps, proxy/ngrok, offline, TFLite pending, debug commands.
  - README updated for Node backend, offline, TFLite, EAS build.

---

## What we need to do

- **Run and verify**
  - Start Node and FastAPI; run app on device or emulator (`npm run android` or Android Studio); confirm login, fields, scan flow and that detection URL points at Node proxy (e.g. `.../api/detect`).

- **Stable run without crash**
  - If the app still closes: run `npx expo prebuild --clean` then `npm run android`; if it still crashes, fix Expo/native module alignment (e.g. expo-location vs expo-modules-core versions or TFLite compatibility).

- **Public URL for “far away” use**
  - Run ngrok (or similar) for Node (e.g. `ngrok http 4000`); in app set Node API and Detection API to that single base + `/api/detect`; document in README or SETUP_AND_ARCH.

- **TFLite end-to-end (later)**
  - Export TFLite from Roboflow (Deploy → TensorFlow Lite); replace `frontend/assets/models/mealybug.tflite`; add input preprocessing and output parsing in `frontend/App.js` based on model spec (Netron or Roboflow export notes).

- **Optional**
  - Add app icon/splash in `frontend/app.json`; update `revised MAIN DOCUMENT.txt` with “Mobile build and distribution” if the capstone doc is maintained in repo.

---

For run steps, code map, and debug commands, see **[SETUP_AND_ARCH.md](./SETUP_AND_ARCH.md)**.
