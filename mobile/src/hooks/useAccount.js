import { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { useInitialLoad } from './useInitialLoad';
import { shrinkPhoto } from '../services/imageUtils';

const key = 'dolapp:account:1';
const fallback = require('../../assets/style/avatar.png');

// Kullanıcının adı ve fotoğrafı. Yalnızca bu cihazda saklanır.
// Fotoğrafın tam yolu değil dosya adı kaydedilir: iOS'ta uygulama klasörünün yolu değişebilir.
export function useAccount() {
  const [account, setAccount] = useState({ name: '', photo: null });

  useInitialLoad(async () => {
    try {
      const raw = await AsyncStorage.getItem(key);
      if (raw) setAccount(JSON.parse(raw));
    } catch {
      // Okunamazsa varsayılan ad ve fotoğraf kalır
    }
  });

  // newPhoto: galeriden yeni seçilen fotoğrafın adresi; değişmediyse boş
  const saveAccount = async (name, newPhoto) => {
    const next = { name: name.trim(), photo: account.photo };
    if (newPhoto) {
      next.photo = 'profile-' + Date.now() + '.jpg';
      const small = await shrinkPhoto(newPhoto, 512);
      await FileSystem.copyAsync({ from: small, to: FileSystem.documentDirectory + next.photo });
    }
    await AsyncStorage.setItem(key, JSON.stringify(next));
    setAccount(next);
    if (newPhoto && account.photo)
      FileSystem.deleteAsync(FileSystem.documentDirectory + account.photo, { idempotent: true }).catch(
        () => {},
      );
  };

  return {
    name: account.name,
    image: account.photo ? { uri: FileSystem.documentDirectory + account.photo } : fallback,
    saveAccount,
  };
}
