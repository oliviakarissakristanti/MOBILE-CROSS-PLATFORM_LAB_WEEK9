import { decode } from "base64-arraybuffer";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Button,
  Dimensions,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MapView, { Marker, Region, UrlTile } from "react-native-maps";
import { supabase } from "../../utils/supabase";

// Import Redux Hooks & Actions
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { incrementFailed, incrementSuccess } from "../../store/uploadSlice";

type Coordinates = {
  latitude: number;
  longitude: number;
};

const { height } = Dimensions.get("window");

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function sendPushNotification(
  expoPushToken: string,
  title: string,
  body: string,
  lat: string,
  lng: string,
) {
  const message = {
    to: expoPushToken,
    sound: "default",
    title: title,
    body: body,
    data: { latitude: lat, longitude: lng },
  };

  await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(message),
  });
}

function handleRegistrationError(errorMessage: string) {
  alert(errorMessage);
  throw new Error(errorMessage);
}

async function registerForPushNotificationsAsync() {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF231F7C",
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    handleRegistrationError(
      "Permission not granted to get push token for push notification!",
    );
    return;
  }

  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ??
    Constants?.easConfig?.projectId;
  if (!projectId) {
    handleRegistrationError("Project ID not found");
  }

  try {
    const pushTokenString = (
      await Notifications.getExpoPushTokenAsync({
        projectId,
      })
    ).data;
    return pushTokenString;
  } catch (e: unknown) {
    handleRegistrationError(String(e));
  }
}

export default function Index() {
  const [image, setImage] = useState<string | null>(null);
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [expoPushToken, setExpoPushToken] = useState("");

  // Redux Initialization
  const dispatch = useAppDispatch();
  const { successCount, failedCount } = useAppSelector((state) => state.upload);

  useEffect(() => {
    const getLocation = async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission denied", "Please allow location access.");
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLocation({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
    };

    getLocation();

    registerForPushNotificationsAsync()
      .then((token) => setExpoPushToken(token ?? ""))
      .catch((error: any) => setExpoPushToken(`${error}`));
  }, []);

  const openCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission Required", "Camera permission is required!");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.5,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const saveToSupabase = async () => {
    if (!image) {
      Alert.alert("Peringatan", "Silakan ambil gambar terlebih dahulu!");
      return;
    }
    if (!location) {
      Alert.alert(
        "Peringatan",
        "Lokasi belum ditemukan, silakan refresh lokasi!",
      );
      return;
    }

    try {
      setIsUploading(true);

      const base64 = await FileSystem.readAsStringAsync(image, {
        encoding: "base64",
      });

      const fileName = `photo-${Date.now()}.jpeg`;

      const { data: storageData, error: storageError } = await supabase.storage
        .from("camera")
        .upload(fileName, decode(base64), {
          contentType: "image/jpeg",
        });

      if (storageError) throw storageError;

      const { data: publicUrlData } = supabase.storage
        .from("camera")
        .getPublicUrl(fileName);

      const imageUrl = publicUrlData.publicUrl;

      const { error: dbError } = await supabase.from("photo").insert([
        {
          latitude: String(location.latitude),
          longitude: String(location.longitude),
          image_url: imageUrl,
        },
      ]);

      if (dbError) throw dbError;

      // redux tambah state success
      dispatch(incrementSuccess());

      // kirim notif Menggunakan format status dari Redux
      await sendPushNotification(
        expoPushToken,
        "Supabase share: Sent files",
        `${successCount + 1} successful, ${failedCount} unsuccessful.`,
        String(location.latitude),
        String(location.longitude),
      );

      Alert.alert("Berhasil!", "Gambar berhasil disimpan.");
      setImage(null);
    } catch (error: any) {
      console.error(error);

      // redux tambah state failed
      dispatch(incrementFailed());

      // kirim notif menggunakan format status gagal dari Redux
      await sendPushNotification(
        expoPushToken,
        "Supabase share: Failed files",
        `${successCount} successful, ${failedCount + 1} unsuccessful.`,
        String(location.latitude),
        String(location.longitude),
      );

      Alert.alert(
        "Gagal Upload",
        error.message || "Terjadi kesalahan saat upload.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const region: Region | undefined = location
    ? {
        latitude: location.latitude,
        longitude: location.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }
    : undefined;

  return (
    <View style={styles.container}>
      <View style={styles.mapContainer}>
        {!location ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" />
            <Text>Mencari lokasi...</Text>
          </View>
        ) : (
          <MapView style={styles.map} initialRegion={region}>
            <UrlTile
              urlTemplate="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              maximumZ={19}
            />
            <Marker coordinate={location} title="My Location" />
          </MapView>
        )}
      </View>

      <View style={styles.controlContainer}>
        {/* Tampilan Status Redux di Layar */}
        <Text style={styles.statsText}>
          ✅ {successCount} Success | ❌ {failedCount} Failed
        </Text>

        <Text style={styles.textData}>
          Lat: {location?.latitude?.toFixed(5)} | Lng:{" "}
          {location?.longitude?.toFixed(5)}
        </Text>

        <View style={styles.buttonRow}>
          <Button title="Buka Kamera" onPress={openCamera} />
        </View>

        {image && (
          <View style={styles.previewContainer}>
            <Image source={{ uri: image }} style={styles.imagePreview} />
            <View style={{ marginTop: 10 }}>
              <Button
                title={isUploading ? "Mengunggah..." : "Upload ke Supabase"}
                onPress={saveToSupabase}
                color="#28a745"
                disabled={isUploading}
              />
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  mapContainer: {
    height: height * 0.4,
    width: "100%",
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  controlContainer: {
    flex: 1,
    padding: 20,
    alignItems: "center",
  },
  statsText: {
    fontWeight: "bold",
    fontSize: 18,
    color: "#007BFF",
    marginBottom: 5,
  },
  textData: {
    fontWeight: "bold",
    fontSize: 16,
    marginBottom: 15,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 15,
  },
  previewContainer: {
    alignItems: "center",
    marginTop: 10,
  },
  imagePreview: {
    width: 200,
    height: 150,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ddd",
  },
});
