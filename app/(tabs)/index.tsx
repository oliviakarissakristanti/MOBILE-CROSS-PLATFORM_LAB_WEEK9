import { Text, View, Button, Image, StyleSheet, Alert } from "react-native";
import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { Camera } from "expo-camera";
import * as FileSystem from "expo-file-system/legacy"; 
import * as MediaLibrary from "expo-media-library";

export default function Index() {
  const [image, setImage] = useState<string | null>(null);

  // OPEN CAMERA
  const openCamera = async () => {
    const permission = await Camera.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission Required", "Camera permission is required!");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'], 
      quality: 1,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  // OPEN GALLERY
  const openGallery = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission Required", "Gallery permission is required!");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], 
      quality: 1,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  // SAVE IMAGE
  const saveImage = async () => {
    if (!image) {
      Alert.alert("Peringatan", "Tidak ada gambar yang bisa disimpan. Silakan ambil atau pilih gambar terlebih dahulu.");
      return;
    }

    try {
      const permission = await MediaLibrary.requestPermissionsAsync(true);
      if (!permission.granted) {
        Alert.alert("Permission Required", "Izin untuk menyimpan ke galeri dibutuhkan!");
        return;
      }

      const filename = image.split("/").pop();

      if (!FileSystem.documentDirectory || !filename) {
        Alert.alert("Error", "Sistem file tidak tersedia atau nama file tidak valid.");
        return;
      }

      const newPath = FileSystem.documentDirectory + filename;

      await FileSystem.copyAsync({
        from: image,
        to: newPath,
      });

      await MediaLibrary.saveToLibraryAsync(newPath);

      Alert.alert("Berhasil!", "Gambar sudah tersimpan di galeri kamu.");
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Gagal menyimpan gambar.");
    }
  };

  return (
    <View style={styles.container}>
      {/* Identitas Mahasiswa */}
      <Text style={styles.text}>
        Olivia Karissa Kristanti - 00000093508
      </Text>

      <View style={styles.button}>
        <Button title="OPEN CAMERA" onPress={openCamera} />
      </View>

      <View style={styles.button}>
        <Button title="OPEN GALLERY" onPress={openGallery} />
      </View>

      {/* Button untuk menyimpan gambar */}
      <View style={styles.button}>
        <Button title="SAVE IMAGE" onPress={saveImage} color="#28a745" />
      </View>

      {/* Menampilkan Preview Gambar */}
      {image && (
        <Image source={{ uri: image }} style={styles.image} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    marginBottom: 10,
    fontWeight: "bold",
    fontSize: 16,
  },
  button: {
    marginVertical: 5,
    width: 150,
  },
  image: {
    width: 250,
    height: 200,
    marginTop: 20,
    borderRadius: 8,
  },
});