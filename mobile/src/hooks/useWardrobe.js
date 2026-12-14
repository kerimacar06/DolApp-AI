import AsyncStorage from '@react-native-async-storage/async-storage';
import { useInitialLoad } from '../hooks/useInitialLoad';
import { demoClothes } from '../demo';
import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { isSupabaseConfigured, getClothesWithCache, deleteCloth } from '../services/supabase';

const key = 'dolapp:localWardrobe:1';
export function useWardrobe() {
  const [clothes, setClothes] = useState([]);
  const [loadingClothes, setLoadingClothes] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [savedAt, setSavedAt] = useState(null);

  const loadClothes = async (isPullToRefresh = false) => {
    if (isPullToRefresh) {
      setRefreshing(true);
    }
    try {
      if (!isSupabaseConfigured()) {
        if (isPullToRefresh) return;
        const saved = await AsyncStorage.getItem(key);
        const bundled = new Map(demoClothes.map((item) => [item.id, item.asset]));
        setClothes(
          saved ? JSON.parse(saved).map((c) => ({ ...c, asset: bundled.get(c.id) })) : demoClothes,
        );
        return;
      }
      const res = await getClothesWithCache();
      setClothes(res.clothes || []);
      setIsOffline(Boolean(res.fromCache));
      setSavedAt(res.savedAt || null);
    } catch (err) {
      console.warn('Kıyafet yükleme uyarısı:', err.message);
    } finally {
      setLoadingClothes(false);
      setRefreshing(false);
    }
  };

  const replaceCloth = (updatedCloth) => {
    if (!updatedCloth || !updatedCloth.id) return;
    setClothes((prev) => prev.map((c) => (c.id === updatedCloth.id ? { ...c, ...updatedCloth } : c)));
  };

  const handleDeleteCloth = (item, onClothDeleted) => {
    Alert.alert(
      'Kıyafeti Sil',
      `"${item.subcategory || item.category}" gardırobunuzdan silinsin mi? Bu parçayı içeren kayıtlı kombinlerden de çıkarılacak.`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCloth(item);
              setClothes((prev) => prev.filter((c) => c.id !== item.id));
              if (typeof onClothDeleted === 'function') {
                onClothDeleted(item);
              }
            } catch (err) {
              Alert.alert('Hata', 'Silinemedi: ' + err.message);
            }
          },
        },
      ],
    );
  };

  useInitialLoad(loadClothes);
  useEffect(() => {
    if (isSupabaseConfigured() || loadingClothes) return;
    AsyncStorage.setItem(
      key,
      JSON.stringify(clothes, (k, v) => (k === 'asset' ? undefined : v)),
    ).catch(() => Alert.alert('Gardırop kaydedilemedi'));
  }, [clothes, loadingClothes]);

  return {
    clothes,
    setClothes,
    loadingClothes,
    refreshing,
    isOffline,
    savedAt,
    loadClothes,
    replaceCloth,
    handleDeleteCloth,
  };
}
