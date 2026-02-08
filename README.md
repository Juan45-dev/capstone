# 🍍 Pine-Sight

Pine-Sight is a mobile AI-powered detection system that uses YOLOv8 and geospatial technology to identify mealybug infestations in pineapple plants. It integrates a React Native frontend (via Expo) with a FastAPI backend to provide real-time pest detection and mapping support for farmers.

---

## 📱 Features

- 🧠 **YOLOv8-based object detection** for identifying mealybugs in pineapple plant images.
- 📲 **React Native mobile app** (Expo) for real-time photo capture and detection.
- 🌐 **Node.js backend** for auth, fields, scans, and admin.
- 🧠 **FastAPI inference service** for YOLOv8 image analysis.
- 📡 **Ngrok tunnel support** for mobile-backend connectivity.
- 🗺️ (Coming Soon) Geotagging and mapping of pest hotspots.
- 🖼️ (Coming Soon) Visualization of bounding boxes on detected insects.

---

## 🛠 Technologies Used

| Component         | Stack                     |
|------------------|---------------------------|
| Mobile Frontend  | React Native + Expo       |
| Backend API      | Node.js + Express + MongoDB |
| Detection API    | Python + FastAPI + Uvicorn|
| Object Detection | YOLOv8 (Ultralytics)      |
| Image Handling   | expo-image-picker         |
| Dev Tools        | ngrok, Git, VSCode        |

---

## 🚀 Getting Started

### Prerequisites

- Python 3.11+
- Node.js + npm
- Expo CLI
- Ngrok (for public backend access)

---

### 🔧 Backend Setup (FastAPI)

```bash
cd backend
python -m venv venv
venv\Scripts\activate  # or source venv/bin/activate
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

---

### 🔧 Backend Setup (Node.js + MongoDB)

```bash
cd backend-node
cp .env.example .env
npm install
npm run start
```

Admin panel (local): `http://localhost:4000/admin`

---

## 📦 Mobile App (Proper Build, no Expo Go)

The mobile app can be built as a standalone installable app using EAS Build.

### ✅ Prerequisites
- Expo CLI (comes with the `expo` package)
- EAS CLI (`npm install -g eas-cli`)

### 🔧 Setup
```bash
cd frontend
npm install
```

### 🔌 Configure API Endpoints (Local Only)

- Node API: `http://10.0.2.2:4000` (Android emulator)
- Detection API: `http://10.0.2.2:8000`

If using a physical device, replace `10.0.2.2` with your PC's LAN IP.

### ✅ Offline Mode (Local Queue)

- Fields/scans created offline are saved locally and sync later.
- Login session is cached for offline access.
- When back online, pending items auto-sync.

### 🧠 On-device Detection (TensorFlow Lite)

The app can load a local TFLite model for offline inference.

1) Place your model at:
```
frontend/assets/models/mealybug.tflite
```
2) Enable the toggle in the Diagnose screen.

Note: model input preprocessing is not included yet — add it based on your model's input shape.

### 🚀 Build a Standalone App
```bash
cd frontend
eas build -p android --profile production
# or
eas build -p ios --profile production
```

This will produce installable artifacts (APK/AAB for Android and an IPA for iOS).
