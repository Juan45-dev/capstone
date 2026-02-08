import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Button,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
  TouchableOpacity,
  TextInput,
  ScrollView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { loadTensorflowModel } from 'react-native-fast-tflite';

const TABS = ['Home', 'Diagnose', 'Fields', 'History'];
const DEFAULT_API_BASE = 'http://10.0.2.2:4000';
const DEFAULT_DETECTION_URL = 'http://10.0.2.2:4000/api/detect';
const STORAGE_KEYS = {
  token: 'pinesight_token',
  user: 'pinesight_user',
  fields: 'pinesight_fields',
  history: 'pinesight_history',
  pendingFields: 'pinesight_pending_fields',
  pendingScans: 'pinesight_pending_scans',
  localDetection: 'pinesight_local_detection',
  apiBase: 'pinesight_api_base',
  detectionBase: 'pinesight_detection_base',
};
const LOCAL_MODEL_ASSET = require('./assets/models/mealybug.tflite');

const getDistanceMeters = (a, b) => {
  const toRad = (value) => (value * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const hav =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(hav));
};

export default function App() {
  const localModelRef = useRef(null);
  const [activeTab, setActiveTab] = useState('Diagnose');
  const [imageUri, setImageUri] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [detections, setDetections] = useState([]);
  const [history, setHistory] = useState([]);
  const [fields, setFields] = useState([]);
  const [pendingFields, setPendingFields] = useState([]);
  const [pendingScans, setPendingScans] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [localDetectionEnabled, setLocalDetectionEnabled] = useState(false);
  const [localModelReady, setLocalModelReady] = useState(false);
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [apiBase, setApiBase] = useState(DEFAULT_API_BASE);
  const [detectionBase, setDetectionBase] = useState(DEFAULT_DETECTION_URL);
  const [fieldName, setFieldName] = useState('');
  const [fieldRadius, setFieldRadius] = useState('150');
  const [newFieldCenter, setNewFieldCenter] = useState(null);
  const [lastLocation, setLastLocation] = useState(null);

  useEffect(() => {
    const bootstrap = async () => {
      const netState = await NetInfo.fetch();
      const online = Boolean(netState.isConnected && netState.isInternetReachable !== false);
      setIsOnline(online);
      const savedToken = await AsyncStorage.getItem(STORAGE_KEYS.token);
      const savedUser = await AsyncStorage.getItem(STORAGE_KEYS.user);
      const savedFields = await AsyncStorage.getItem(STORAGE_KEYS.fields);
      const savedHistory = await AsyncStorage.getItem(STORAGE_KEYS.history);
      const savedPendingFields = await AsyncStorage.getItem(STORAGE_KEYS.pendingFields);
      const savedPendingScans = await AsyncStorage.getItem(STORAGE_KEYS.pendingScans);
      const savedLocalDetection = await AsyncStorage.getItem(STORAGE_KEYS.localDetection);
      const savedApiBase = await AsyncStorage.getItem(STORAGE_KEYS.apiBase);
      const savedDetectionBase = await AsyncStorage.getItem(STORAGE_KEYS.detectionBase);

      if (savedApiBase) setApiBase(savedApiBase);
      if (savedDetectionBase) setDetectionBase(savedDetectionBase);
      if (savedUser) setUser(JSON.parse(savedUser));
      if (savedFields) setFields(JSON.parse(savedFields));
      if (savedHistory) setHistory(JSON.parse(savedHistory));
      if (savedPendingFields) setPendingFields(JSON.parse(savedPendingFields));
      if (savedPendingScans) setPendingScans(JSON.parse(savedPendingScans));
      if (savedLocalDetection) setLocalDetectionEnabled(savedLocalDetection === 'true');
      if (savedToken) {
        setToken(savedToken);
        if (online) {
          await loadProfile(savedToken, savedApiBase || apiBase);
        }
      }
    };
    bootstrap();
  }, []);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.fields, JSON.stringify(fields));
  }, [fields]);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.pendingFields, JSON.stringify(pendingFields));
  }, [pendingFields]);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.pendingScans, JSON.stringify(pendingScans));
  }, [pendingScans]);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.localDetection, String(localDetectionEnabled));
  }, [localDetectionEnabled]);

  useEffect(() => {
    const loadModel = async () => {
      if (!localDetectionEnabled) {
        localModelRef.current = null;
        setLocalModelReady(false);
        return;
      }
      try {
        const model = await loadTensorflowModel(LOCAL_MODEL_ASSET);
        localModelRef.current = model;
        setLocalModelReady(true);
      } catch (error) {
        localModelRef.current = null;
        setLocalModelReady(false);
      }
    };
    loadModel();
  }, [localDetectionEnabled]);

  useEffect(() => {
    if (isOnline && token && !isSyncing) {
      syncPending();
    }
  }, [isOnline, token]);

  const saveApiBases = async (nextApiBase, nextDetectionBase) => {
    await AsyncStorage.setItem(STORAGE_KEYS.apiBase, nextApiBase);
    await AsyncStorage.setItem(STORAGE_KEYS.detectionBase, nextDetectionBase);
  };

  const apiFetch = async (path, options = {}, overrideToken = token, base = apiBase) => {
    const response = await fetch(`${base}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${overrideToken}`,
        ...(options.headers || {}),
      },
    });
    if (!response.ok) {
      const message = await response.text();
      throw new Error(message || 'Request failed');
    }
    return response.json();
  };

  const loadProfile = async (activeToken, baseOverride) => {
    try {
      const profile = await apiFetch('/api/auth/me', {}, activeToken, baseOverride);
      setUser(profile);
      await AsyncStorage.setItem(STORAGE_KEYS.user, JSON.stringify(profile));
      await loadFields(activeToken, baseOverride);
      await loadScans(activeToken, baseOverride);
    } catch (error) {
      if (!isOnline) {
        return;
      }
      await handleLogout();
    }
  };

  const handleLogout = async () => {
    setToken(null);
    setUser(null);
    setHistory([]);
    setFields([]);
    setPendingFields([]);
    setPendingScans([]);
    await AsyncStorage.removeItem(STORAGE_KEYS.token);
    await AsyncStorage.removeItem(STORAGE_KEYS.user);
  };

  const handleAuth = async () => {
    try {
      if (!authEmail || !authPassword || (authMode === 'register' && !authName)) {
        Alert.alert('Missing info', 'Please fill out all required fields.');
        return;
      }
      await saveApiBases(apiBase.trim(), detectionBase.trim());
      const payload =
        authMode === 'register'
          ? { name: authName.trim(), email: authEmail.trim(), password: authPassword }
          : { email: authEmail.trim(), password: authPassword };
      const response = await fetch(`${apiBase}/api/auth/${authMode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Authentication failed.');
      }
      setToken(data.token);
      await AsyncStorage.setItem(STORAGE_KEYS.token, data.token);
      setUser(data.user);
      await AsyncStorage.setItem(STORAGE_KEYS.user, JSON.stringify(data.user));
      await loadFields(data.token, apiBase);
      await loadScans(data.token, apiBase);
      if (isOnline) {
        syncPending();
      }
    } catch (error) {
      Alert.alert('Auth Error', error.message);
    }
  };

  const loadFields = async (activeToken = token, base = apiBase) => {
    if (!activeToken) return;
    const data = await apiFetch('/api/fields', {}, activeToken, base);
    setFields(data);
  };

  const loadScans = async (activeToken = token, base = apiBase) => {
    if (!activeToken) return;
    const data = await apiFetch('/api/scans', {}, activeToken, base);
    const formatted = data.map((scan) => ({
      id: scan._id,
      imageUri: scan.imageUri,
      detections: scan.detections || [],
      timestamp: scan.createdAt,
      location: scan.location,
      fieldId: scan.fieldId,
    }));
    setHistory(formatted);
  };

  const ensureLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'We need location access to geotag detections.');
      return null;
    }
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    setLastLocation(location.coords);
    return location.coords;
  };

  const syncPending = async () => {
    if (!token || !isOnline) return;
    setIsSyncing(true);
    try {
      if (pendingFields.length > 0) {
        const syncedFields = [...pendingFields];
        for (const pending of syncedFields) {
          const created = await apiFetch('/api/fields', {
            method: 'POST',
            body: JSON.stringify({
              name: pending.name,
              center: pending.center,
              radiusMeters: pending.radiusMeters,
            }),
          });
          setFields((prev) =>
            prev.map((field) => (field._id === pending._id ? created : field))
          );
          setPendingFields((prev) => prev.filter((item) => item._id !== pending._id));
        }
      }

      if (pendingScans.length > 0) {
        const syncedScans = [...pendingScans];
        for (const pending of syncedScans) {
          await apiFetch('/api/scans', {
            method: 'POST',
            body: JSON.stringify({
              imageUri: pending.imageUri,
              detections: pending.detections,
              location: pending.location,
              fieldId: pending.fieldId,
            }),
          });
          setHistory((prev) =>
            prev.map((scan) =>
              scan.id === pending.id ? { ...scan, status: 'synced' } : scan
            )
          );
          setPendingScans((prev) => prev.filter((item) => item.id !== pending.id));
        }
        await loadScans();
      }
    } catch (error) {
      // Keep pending items to retry later.
    } finally {
      setIsSyncing(false);
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'We need permission to access your photos.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaType.IMAGE,
      allowsEditing: true,
      quality: 1,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setImageUri(result.assets[0].uri);
      await ensureLocation();
    }
  };

  const getFieldForLocation = (coords) => {
    if (!coords) return null;
    return (
      fields.find((field) => {
        const distance = getDistanceMeters(coords, field.center);
        return distance <= field.radiusMeters;
      }) || null
    );
  };

  const uploadImage = async () => {
    if (!imageUri) return;

    setIsLoading(true);
    const formData = new FormData();

    const filename = imageUri.split('/').pop();
    const match = /\.(\w+)$/.exec(filename ?? '');
    const ext = match ? match[1].toLowerCase() : 'jpg';
    const mimeType =
      ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'png'
        ? 'image/png'
        : 'application/octet-stream';

    formData.append('file', {
      uri: Platform.OS === 'android' ? imageUri : imageUri.replace('file://', ''),
      name: filename,
      type: mimeType,
    });

    try {
      const coords = lastLocation || (await ensureLocation());
      const field = getFieldForLocation(coords);
      let detectionsList = [];
      let usedLocalDetection = false;

      if (localDetectionEnabled && localModelReady && localModelRef.current) {
        try {
          // TODO: Replace placeholder input with real preprocessing.
          await localModelRef.current.run([]);
          detectionsList = [];
          usedLocalDetection = true;
        } catch (error) {
          usedLocalDetection = false;
        }
      }

      if (!usedLocalDetection && isOnline) {
        const response = await fetch(detectionBase.trim(), {
          method: 'POST',
          headers: {
            'Content-Type': 'multipart/form-data',
          },
          body: formData,
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.detail || 'Detection failed');
        }
        detectionsList = data.detections || [];
      }

      setDetections(detectionsList);

      if (token && isOnline) {
        await apiFetch('/api/scans', {
          method: 'POST',
          body: JSON.stringify({
            imageUri,
            detections: detectionsList,
            location: coords,
            fieldId: field?._id || null,
          }),
        });
        await loadScans();
      } else {
        const pendingScan = {
          id: `local-${Date.now()}`,
          imageUri,
          detections: detectionsList,
          timestamp: new Date().toISOString(),
          location: coords,
          fieldId: field?._id || null,
          status: 'pending',
        };
        setHistory((prev) => [pendingScan, ...prev]);
        setPendingScans((prev) => [pendingScan, ...prev]);
      }
    } catch (error) {
      Alert.alert('Detection Error', error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const addField = async () => {
    if (!fieldName.trim()) {
      Alert.alert('Field name required', 'Please enter a field name.');
      return;
    }
    if (!newFieldCenter) {
      Alert.alert('Location required', 'Set a field center using your current location.');
      return;
    }
    const radiusMeters = Number(fieldRadius);
    if (!radiusMeters || radiusMeters <= 0) {
      Alert.alert('Invalid radius', 'Enter a valid radius in meters.');
      return;
    }
    if (!token) {
      Alert.alert('Login required', 'Please sign in to save fields.');
      return;
    }
    const localField = {
      _id: `local-${Date.now()}`,
      name: fieldName.trim(),
      center: newFieldCenter,
      radiusMeters,
      status: isOnline ? 'synced' : 'pending',
    };
    setFields((prev) => [localField, ...prev]);
    setFieldName('');
    setFieldRadius('150');
    setNewFieldCenter(null);

    if (!isOnline) {
      setPendingFields((prev) => [localField, ...prev]);
      return;
    }

    try {
      const newField = await apiFetch('/api/fields', {
        method: 'POST',
        body: JSON.stringify({
          name: localField.name,
          center: localField.center,
          radiusMeters: localField.radiusMeters,
        }),
      });
      setFields((prev) => prev.map((field) => (field._id === localField._id ? newField : field)));
    } catch (error) {
      setPendingFields((prev) => [localField, ...prev]);
      Alert.alert('Field Error', 'Saved offline. Will sync when online.');
    }
  };

  const totals = useMemo(() => {
    const totalDetections = history.reduce((sum, item) => sum + item.detections.length, 0);
    return {
      fields: fields.length,
      scans: history.length,
      detections: totalDetections,
    };
  }, [fields.length, history]);

  const renderHome = () => (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Pine-Sight Overview</Text>
      {!isOnline && <Text style={styles.offlineBadge}>Offline mode</Text>}
      {isSyncing && <Text style={styles.helperText}>Syncing pending items...</Text>}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Fields</Text>
        <Text style={styles.cardValue}>{totals.fields}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Scans</Text>
        <Text style={styles.cardValue}>{totals.scans}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Detections</Text>
        <Text style={styles.cardValue}>{totals.detections}</Text>
      </View>
      <Text style={styles.sectionTitle}>Recent Scans</Text>
      {history.slice(0, 3).map((item) => (
        <View key={item.id} style={styles.listItem}>
          <Text style={styles.listTitle}>
            {new Date(item.timestamp).toLocaleString()}
          </Text>
          <Text style={styles.listSubtitle}>
            {item.detections.length} detection(s)
          </Text>
        </View>
      ))}
    </ScrollView>
  );

  const renderDiagnose = () => (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Diagnosis</Text>
      <Text style={styles.helperText}>Detection API: {detectionBase}</Text>
      <View style={styles.row}>
        <TouchableOpacity onPress={() => setLocalDetectionEnabled((prev) => !prev)}>
          <Text style={styles.linkText}>
            {localDetectionEnabled ? 'Disable' : 'Enable'} on-device (TFLite) detection
          </Text>
        </TouchableOpacity>
      </View>
      {localDetectionEnabled && (
        <Text style={styles.helperText}>
          Local model: {localModelReady ? 'ready' : 'not loaded'}
        </Text>
      )}
      <Button title="Pick an Image" onPress={pickImage} />
      {imageUri && (
        <>
          <Image source={{ uri: imageUri }} style={styles.preview} />
          <Button title="Detect Mealybug" onPress={uploadImage} />
        </>
      )}

      {isLoading && <ActivityIndicator size="large" color="#00ff00" style={{ marginTop: 20 }} />}

      {detections.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Detections</Text>
          {detections.map((det, index) => (
            <Text key={`${det.class}-${index}`}>
              🐛 {det.class} - {Math.round(det.confidence * 100)}% confidence
            </Text>
          ))}
        </View>
      )}
    </ScrollView>
  );

  const renderFields = () => (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Fields & Geofencing</Text>
      {!isOnline && <Text style={styles.offlineBadge}>Offline mode</Text>}
      <TextInput
        style={styles.input}
        placeholder="Field name"
        value={fieldName}
        onChangeText={setFieldName}
      />
      <TextInput
        style={styles.input}
        placeholder="Geofence radius (meters)"
        value={fieldRadius}
        onChangeText={setFieldRadius}
        keyboardType="numeric"
      />
      <View style={styles.row}>
        <Button
          title="Use my location as center"
          onPress={async () => {
            const coords = await ensureLocation();
            if (coords) {
              setNewFieldCenter(coords);
            }
          }}
        />
      </View>
      {newFieldCenter && (
        <Text style={styles.helperText}>
          Center: {newFieldCenter.latitude.toFixed(5)}, {newFieldCenter.longitude.toFixed(5)}
        </Text>
      )}
      <View style={styles.row}>
        <Button title="Add Field" onPress={addField} />
      </View>

      <Text style={styles.sectionTitle}>Saved Fields</Text>
      {fields.length === 0 && <Text>No fields added yet.</Text>}
      {fields.map((field) => (
        <View key={field._id} style={styles.listItem}>
          <Text style={styles.listTitle}>{field.name}</Text>
          <Text style={styles.listSubtitle}>
            {field.center.latitude.toFixed(5)}, {field.center.longitude.toFixed(5)}
          </Text>
          <Text style={styles.listSubtitle}>Radius: {field.radiusMeters} m</Text>
          {field.status === 'pending' && (
            <Text style={styles.pendingText}>Pending sync</Text>
          )}
        </View>
      ))}
    </ScrollView>
  );

  const renderHistory = () => (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>History</Text>
      {!isOnline && <Text style={styles.offlineBadge}>Offline mode</Text>}
      {history.length === 0 && <Text>No scans yet.</Text>}
      {history.map((item) => {
        const fieldName = fields.find((field) => field._id === item.fieldId)?.name;
        return (
          <View key={item.id} style={styles.listItem}>
            <Text style={styles.listTitle}>
              {new Date(item.timestamp).toLocaleString()}
            </Text>
            <Text style={styles.listSubtitle}>
              {item.detections.length} detection(s)
            </Text>
            {fieldName && <Text style={styles.listSubtitle}>Field: {fieldName}</Text>}
            {item.location && (
              <Text style={styles.listSubtitle}>
                {item.location.latitude.toFixed(5)}, {item.location.longitude.toFixed(5)}
              </Text>
            )}
            {item.status === 'pending' && (
              <Text style={styles.pendingText}>Pending sync</Text>
            )}
          </View>
        );
      })}
    </ScrollView>
  );

  const screen = (() => {
    switch (activeTab) {
      case 'Home':
        return renderHome();
      case 'Fields':
        return renderFields();
      case 'History':
        return renderHistory();
      default:
        return renderDiagnose();
    }
  })();

  const renderAuth = () => (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Sign in to Pine-Sight</Text>
      {!isOnline && (
        <Text style={styles.offlineBadge}>Offline mode - using cached session</Text>
      )}
      <TextInput
        style={styles.input}
        placeholder="API Base URL (Node)"
        value={apiBase}
        onChangeText={setApiBase}
      />
      <TextInput
        style={styles.input}
        placeholder="Detection API URL (FastAPI)"
        value={detectionBase}
        onChangeText={setDetectionBase}
      />
      {authMode === 'register' && (
        <TextInput
          style={styles.input}
          placeholder="Full name"
          value={authName}
          onChangeText={setAuthName}
        />
      )}
      <TextInput
        style={styles.input}
        placeholder="Email"
        value={authEmail}
        onChangeText={setAuthEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        value={authPassword}
        onChangeText={setAuthPassword}
        secureTextEntry
      />
      <View style={styles.row}>
        <Button title={authMode === 'login' ? 'Login' : 'Register'} onPress={handleAuth} />
      </View>
      <View style={styles.row}>
        <TouchableOpacity
          onPress={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
        >
          <Text style={styles.linkText}>
            {authMode === 'login' ? 'Need an account? Register' : 'Have an account? Login'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  return (
    <View style={styles.root}>
      {!isOnline && <View style={styles.offlineBar}><Text style={styles.offlineBarText}>Offline - changes will sync when online</Text></View>}
      <View style={styles.content}>
        {token ? screen : renderAuth()}
      </View>
      {token && (
        <View style={styles.tabBar}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tabButton, activeTab === tab && styles.tabButtonActive]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={styles.tabText}>{tab}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {token && (
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Signed in as {user?.name || user?.email || 'User'}
          </Text>
          <TouchableOpacity onPress={handleLogout}>
            <Text style={styles.linkText}>Sign out</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = {
  root: {
    flex: 1,
    backgroundColor: '#f7f7f7',
  },
  content: {
    flex: 1,
  },
  container: {
    padding: 20,
    paddingBottom: 80,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 16,
  },
  section: {
    marginTop: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 8,
  },
  preview: {
    width: '100%',
    height: 280,
    marginVertical: 12,
    borderRadius: 12,
  },
  row: {
    marginTop: 10,
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  helperText: {
    marginTop: 6,
    color: '#555',
  },
  offlineBadge: {
    color: '#c25600',
    fontWeight: '600',
    marginBottom: 8,
  },
  pendingText: {
    color: '#c25600',
    marginTop: 6,
    fontWeight: '600',
  },
  linkText: {
    color: '#276ef1',
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  cardLabel: {
    color: '#777',
  },
  cardValue: {
    fontSize: 20,
    fontWeight: '600',
  },
  listItem: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 10,
    marginBottom: 10,
  },
  listTitle: {
    fontWeight: '600',
  },
  listSubtitle: {
    color: '#555',
    marginTop: 4,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    backgroundColor: '#fff',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabButtonActive: {
    backgroundColor: '#f2f2f2',
  },
  tabText: {
    fontWeight: '600',
  },
  footer: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    backgroundColor: '#fff',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: {
    color: '#555',
  },
  offlineBar: {
    backgroundColor: '#fff1df',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  offlineBarText: {
    color: '#8a4b00',
    fontWeight: '600',
    textAlign: 'center',
  },
};
