import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { getClothesWithCache, deleteCloth } from '../services/supabase';

export function useWardrobe(onClothDeleted) {
  const [clothes, setClothes] = useState([]);
  const [loadingClothes, setLoadingClothes] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [savedAt, setSavedAt] = useState(null);

  const loadClothes = async (isPullToRefresh = false) => {
    if (isPullToRefresh) {
      setRefreshing(true);
    } else {
      setLoadingClothes(true);
    }
    try {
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
    setClothes((prev) =>
      prev.map((c) => (c.id === updatedCloth.id ? { ...c, ...updatedCloth } : c))
    );
  };

  const handleDeleteCloth = (item) => {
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
      ]
    );
  };

  useEffect(() => {
    loadClothes();
  }, []);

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
