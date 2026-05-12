import React, { useState, useEffect } from "react";
import { Text, View, Button, Image, StyleSheet, Alert, ActivityIndicator, Dimensions } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as FileSystem from "expo-file-system/legacy";
import MapView, { Marker, Region, UrlTile } from "react-native-maps";
import { decode } from "base64-arraybuffer";
import { supabase } from "../../utils/supabase";

type Coordinates = {
  latitude: number;
  longitude: number;
};

const { height } = Dimensions.get("window");

export default function Index() {
  const [image, setImage] = useState<string | null>(null);
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Ambil Lokasi GPS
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

  useEffect(() => {
    getLocation();
  }, []);

  const openCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission Required", "Camera permission is required!");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.5, // Kurangi kualitas agar upload lebih cepat
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  // Upload ke Supabase
  const saveToSupabase = async () => {
    if (!image) {
      Alert.alert("Peringatan", "Silakan ambil gambar terlebih dahulu!");
      return;
    }
    if (!location) {
      Alert.alert("Peringatan", "Lokasi belum ditemukan, silakan refresh lokasi!");
      return;
    }

    try {
      setIsUploading(true);

      const base64 = await FileSystem.readAsStringAsync(image, {
        encoding: 'base64',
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

      Alert.alert("Berhasil!", "Gambar dan Geolokasi berhasil disimpan ke Supabase.");
      setImage(null); // Reset gambar setelah berhasil upload
    } catch (error: any) {
      console.error(error);
      Alert.alert("Gagal Upload", error.message || "Terjadi kesalahan saat upload.");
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
      {/* Map View */}
      <View style={styles.mapContainer}>
        {!location ? (
          <View style={styles.center}>
             <ActivityIndicator size="large" />
             <Text>Mencari lokasi...</Text>
          </View>
        ) : (
          <MapView style={styles.map} initialRegion={region}>
            <UrlTile urlTemplate="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maximumZ={19} />
            <Marker coordinate={location} title="My Location" />
          </MapView>
        )}
      </View>

      {/* Info & Controls */}
      <View style={styles.controlContainer}>
        <Text style={styles.textData}>
          Lat: {location?.latitude?.toFixed(5)} | Lng: {location?.longitude?.toFixed(5)}
        </Text>
        
        <View style={styles.buttonRow}>
          <Button title="Refresh Lokasi" onPress={getLocation} color="#6c757d" />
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
    backgroundColor: '#fff',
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
    borderColor: '#ddd',
  },
});