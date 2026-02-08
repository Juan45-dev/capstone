# Pine-Sight Setup and Architecture

This document summarizes what was built, how it works, and how to run it.

## What We Built

### 1) Mobile App (React Native + Expo)
- **Login + register** using the Node API.
- **Fields + geofencing** stored per user.
- **Scans history** saved locally and synced when online.
- **Offline mode**: fields/scans are queued and synced when internet returns.
- **Cached session**: last session is kept for offline access.
- **Detection toggle** for on-device TensorFlow Lite (scaffold only; real model wiring is pending).

### 2) Node.js Backend (Express + MongoDB)
- **Auth**: register/login with JWT.
- **Fields**: CRUD for geofenced field data.
- **Scans**: store detections and location.
- **Admin panel**: simple web dashboard at `/admin`.
- **Detection proxy**: `/api/detect` forwards to FastAPI detection service.

### 3) Detection API (FastAPI)
- Minimal API for image upload and detection response.
- Used by mobile app through Node proxy (single public URL).

---

## Code Map (Important Files)

### Mobile App
- `frontend/App.js`
  - **Auth UI**: login/register form.
  - **Offline queue**: stores pending fields/scans in `AsyncStorage`.
  - **Sync**: when online, queued items are pushed to the Node API.
  - **Detection**: calls `detectionBase` URL (default uses Node proxy).
  - **TFLite toggle**: scaffold for on-device inference (model not wired yet).

- `frontend/metro.config.js`
  - Enables `.tflite` assets for local model loading.

- `frontend/assets/models/mealybug.tflite`
  - Placeholder file. Replace with real model when ready.

### Node Backend
- `backend-node/index.js`
  - **JWT auth** (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`)
  - **Fields API** (`/api/fields`)
  - **Scans API** (`/api/scans`)
  - **Admin users** (`/api/admin/users`)
  - **Proxy**: `/api/detect` -> `DETECTION_URL`
  - **Admin UI**: `/admin`

- `backend-node/public/`
  - Basic admin UI (HTML/CSS/JS).

### Detection API
- `backend/main.py`
  - `POST /` accepts image file and returns detections.
  - Placeholder output until real model is wired.

- `backend/requirements.txt`
  - FastAPI dependencies.

---

## How the App Works (Flow)

1) **User logs in** (Node API).
2) **Fields created** with center + radius (geofence).
3) **Image upload** for detection:
   - If online: app calls detection API via Node proxy.
   - If offline: scan is stored locally for later sync.
4) **Results saved**:
   - Online: stored in MongoDB.
   - Offline: stored locally, synced later.

---

## Running Locally (Development)

### 1) Start Node Backend
```
cd backend-node
npm install
npm run start
```

### 2) Start Detection API
```
cd backend
venv\Scripts\activate
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 3) Start Mobile App
```
cd frontend
npm install
npm run android
```

### App URLs (Android)
- **Node API**: `http://10.0.2.2:4000`
- **Detection API**: `http://10.0.2.2:4000/api/detect`

If using a physical phone, replace `10.0.2.2` with your PC’s LAN IP.

---

## Public Access (Use App Far From PC)

Expose **Node** with ngrok so the phone can reach it:
```
ngrok http 4000
```

In the app login screen:
- **Node API**: `https://<ngrok>.ngrok-free.app`
- **Detection API**: `https://<ngrok>.ngrok-free.app/api/detect`

---

## Offline Mode (What Works)

✅ **Fields + scans** stored locally and synced later.  
✅ **Cached login session** for offline use.  
✅ **Queued uploads** auto-sync when back online.  

⚠️ **Detection** still requires server unless a TFLite model is fully wired.

---

## TFLite (On-Device Detection) — Pending

To finish TFLite:
1) Export model from Roboflow (**Deploy → Export → TensorFlow Lite**).
2) Replace:
```
frontend/assets/models/mealybug.tflite
```
3) Provide model input/output details so preprocessing + postprocessing can be implemented.

---

## Known Issues / Notes

- `react-native-fast-tflite` requires correct Expo native module alignment.
- After enabling TFLite, rebuild the app:
```
npx expo prebuild --clean
npm run android
```

---

## Quick Debug Commands

Check devices:
```
adb devices
```

Android logcat crash:
```
adb logcat -d | findstr /i "AndroidRuntime ReactNativeJS Expo"
```

