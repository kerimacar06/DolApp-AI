import 'react-native-url-polyfill/auto';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Alert,
  TextInput,
  StatusBar,
  Dimensions,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';
import {
  Sparkles,
  Shirt,
  PlusCircle,
  Trash2,
  RefreshCw,
  Sun,
  CloudRain,
  Wind,
  Droplets,
  Check,
  Palette,
  CalendarDays,
  ThumbsUp,
  ThumbsDown,
  Star,
  CalendarCheck,
  X,
  ChevronRight,
  Plus,
} from 'lucide-react-native';

import {
  getClothes,
  addCloth,
  deleteCloth,
  uploadClothImage,
  uploadClothAssets,
  isSupabaseConfigured,
  saveOutfit,
  updateOutfit,
  markOutfitWorn,
  unmarkOutfitWorn,
  getPreferenceSignals,
  getOutfitState,
} from './src/services/supabase';
import { fetchWeatherData } from './src/services/weather';
import { removeBackground } from './src/services/removeBg';
import { analyzeGarmentWithGemini, recommendOutfitWithGemini } from './src/services/gemini';
import HistoryScreen from './src/screens/HistoryScreen';

const { width } = Dimensions.get('window');

const INITIAL_GARMENT_FORM = {
  category: 'top',
  subcategory: '',
  primary_color: '',
  color_hex: '#3B82F6',
  season: 'all_season',
  style: 'casual',
};

const CATEGORIES = [
  { id: 'all', label: 'Tümü' },
  { id: 'top', label: 'Üst Giyim' },
  { id: 'bottom', label: 'Alt Giyim' },
  { id: 'outerwear', label: 'Dış Giyim' },
  { id: 'shoes', label: 'Ayakkabı' },
  { id: 'accessory', label: 'Aksesuar' },
];

const CATEGORY_LABELS = {
  top: 'Üst Giyim',
  bottom: 'Alt Giyim',
  outerwear: 'Dış Giyim',
  shoes: 'Ayakkabı',
  accessory: 'Aksesuar',
  other: 'Kıyafet',
};

export default function App() {
  const [activeTab, setActiveTab] = useState('outfit'); // 'outfit' | 'wardrobe' | 'add'

  // Hava durumu durumu
  const [weather, setWeather] = useState(null);
  const [loadingWeather, setLoadingWeather] = useState(true);

  // Gardırop durumu
  const [clothes, setClothes] = useState([]);
  const [loadingClothes, setLoadingClothes] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Günün kombini durumu
  const [recommendedOutfit, setRecommendedOutfit] = useState(null);
  const [loadingOutfit, setLoadingOutfit] = useState(false);

  // Kombin eylemleri durumu
  const [savedOutfitId, setSavedOutfitId] = useState(null);
  const [outfitFeedback, setOutfitFeedback] = useState(null); // 'liked' | 'disliked' | null
  const [isOutfitFavorite, setIsOutfitFavorite] = useState(false);
  const [wornToday, setWornToday] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Parça seçici modal durumu
  const [pickerModalVisible, setPickerModalVisible] = useState(false);
  const [pickerItemIndex, setPickerItemIndex] = useState(null);
  const [pickerMode, setPickerMode] = useState('swap'); // 'swap' | 'add'
  const [pickerCategory, setPickerCategory] = useState(null);

  // Kıyafet ekleme formu
  const [pickedImage, setPickedImage] = useState(null);
  const [processedImage, setProcessedImage] = useState(null);
  const [isBgRemoved, setIsBgRemoved] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState('');
  const [garmentForm, setGarmentForm] = useState(INITIAL_GARMENT_FORM);


  // İlk yüklemede Hava Durumu ve Gardırobu çek
  useEffect(() => {
    initApp();
  }, []);

  const initApp = async () => {
    await loadWeather();
    await loadClothes();
  };

  const loadWeather = async () => {
    setLoadingWeather(true);
    try {
      let lat = 41.0082;
      let lon = 28.9784;
      let cityName = 'İstanbul (varsayılan)';

      // Konum alınamazsa (kapalı, izin yok, zaman aşımı) varsayılan konumla devam et
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          let timer;
          const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Konum zaman aşımı (5s)')), 5000);
          });
          try {
            const loc =
              (await Location.getLastKnownPositionAsync()) ||
              (await Promise.race([
                Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
                timeoutPromise,
              ]));
            if (loc) {
              lat = loc.coords.latitude;
              lon = loc.coords.longitude;
              // Gerçek konum alındı; şehir adı çözülemezse "İstanbul" yazmak yanlış olur
              cityName = 'Konumun';
              try {
                const geoRes = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
                if (Array.isArray(geoRes) && geoRes.length > 0) {
                  const geo = geoRes[0];
                  const name = geo.city || geo.subregion || geo.region;
                  if (name) cityName = name;
                }
              } catch (geoErr) {
                // Ters coğrafi kodlama hata verirse sessizce atla
              }
            }
          } finally {
            if (timer) clearTimeout(timer);
          }
        }
      } catch (locErr) {
        console.warn('Konum alınamadı, varsayılan konum kullanılıyor:', locErr.message || locErr);
      }
      const data = await fetchWeatherData(lat, lon);
      if (data) {
        setWeather({ ...data, city: cityName });
      } else {
        setWeather(null);
      }
    } catch (err) {
      console.warn('Konum veya hava durumu hatası:', err);
      setWeather(null);
    } finally {
      setLoadingWeather(false);
    }
  };

  const loadClothes = async () => {
    setLoadingClothes(true);
    try {
      const items = await getClothes();
      setClothes(items);
    } catch (err) {
      console.warn('Kıyafet yükleme uyarısı:', err.message);
    } finally {
      setLoadingClothes(false);
    }
  };

  // Kombin Önerisi Oluştur
  const handleGenerateOutfit = async (customClothesList = null) => {
    const listToUse = customClothesList || clothes;
    if (listToUse.length === 0) {
      Alert.alert('Gardırobunuz Boş', 'Kombin önerebilmemiz için önce birkaç kıyafet eklemelisiniz.');
      return;
    }
    setLoadingOutfit(true);
    // Yeni kombin gelince eylem durumlarını sıfırla
    setSavedOutfitId(null);
    setOutfitFeedback(null);
    setIsOutfitFavorite(false);
    setWornToday(false);

    try {
      let preferences = null;
      try {
        preferences = await getPreferenceSignals();
      } catch (e) {
        console.warn('Tercih sinyalleri alınamadı:', e);
      }

      const currentWeather = weather;
      const outfit = await recommendOutfitWithGemini(listToUse, currentWeather, preferences);
      setRecommendedOutfit(outfit);
    } catch (err) {
      Alert.alert('Hata', 'Kombin oluşturulurken bir sorun çıktı: ' + err.message);
    } finally {
      setLoadingOutfit(false);
    }
  };

  // İlk eylemde kombini veritabanına kaydet
  const ensureOutfitSaved = async () => {
    if (savedOutfitId) return savedOutfitId;
    if (!recommendedOutfit) return null;
    try {
      const saved = await saveOutfit(recommendedOutfit, weather);
      if (saved && saved.id) {
        setSavedOutfitId(saved.id);
        return saved.id;
      }
    } catch (err) {
      console.warn('Kombin ilk kaydı başarısız:', err);
      throw err;
    }
    return null;
  };

  const handleFeedback = async (type) => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const outfitId = await ensureOutfitSaved();
      if (!outfitId) return;

      const newFeedback = outfitFeedback === type ? null : type;
      await updateOutfit(outfitId, { feedback: newFeedback });
      setOutfitFeedback(newFeedback);
    } catch (err) {
      Alert.alert('Hata', 'Geri bildirim kaydedilemedi: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const outfitId = await ensureOutfitSaved();
      if (!outfitId) return;

      const newFav = !isOutfitFavorite;
      await updateOutfit(outfitId, { is_favorite: newFav });
      setIsOutfitFavorite(newFav);
    } catch (err) {
      Alert.alert('Hata', 'Favori durumu kaydedilemedi: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleWornToday = async () => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const outfitId = await ensureOutfitSaved();
      if (!outfitId) return;

      if (wornToday) {
        await unmarkOutfitWorn(outfitId);
        setWornToday(false);
      } else {
        await markOutfitWorn(outfitId);
        setWornToday(true);
      }
    } catch (err) {
      Alert.alert('Hata', 'Giyim durumu kaydedilemedi: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Geçmiş sekmesinden bir değişiklik (favoriden çıkarma veya giyim silme) olduğunda yerel state'i güncelle
  const handleOutfitChanged = async (changedOutfitId) => {
    if (savedOutfitId && changedOutfitId === savedOutfitId) {
      try {
        const state = await getOutfitState(savedOutfitId);
        if (state) {
          setOutfitFeedback(state.feedback);
          setIsOutfitFavorite(state.isFavorite);
          setWornToday(state.wornToday);
        }
      } catch (err) {
        console.warn('Kombin durumu yenilenirken hata:', err.message || err);
      }
    }
  };

  // Başka sekmeden (ör. Geçmiş) günün kombini sekmesine dönüldüğünde son durumu veritabanından yenile
  useEffect(() => {
    if (activeTab === 'outfit' && savedOutfitId) {
      getOutfitState(savedOutfitId)
        .then((state) => {
          if (state) {
            setOutfitFeedback(state.feedback);
            setIsOutfitFavorite(state.isFavorite);
            setWornToday(state.wornToday);
          }
        })
        .catch((err) => {
          console.warn('Kombin durumu yenilenirken hata:', err.message || err);
        });
    }
  }, [activeTab, savedOutfitId]);

  // Parça güncellemesini veritabanına ve state'e uygula (G19, G21, G25, G27)
  const applyItemsUpdate = async (newSelectedItems) => {
    if (savedOutfitId) {
      setActionLoading(true);
      try {
        const newItemIds = newSelectedItems.map((i) => i.id);
        await updateOutfit(savedOutfitId, {
          item_ids: newItemIds,
          feedback: null,
          source: 'edited',
        });
        setOutfitFeedback(null);
        setRecommendedOutfit((prev) => ({
          ...prev,
          selectedItems: newSelectedItems,
          isEdited: true,
          source: 'edited',
        }));
      } catch (err) {
        Alert.alert('Hata', 'Kombin güncellenirken sorun oluştu: ' + err.message);
      } finally {
        setActionLoading(false);
      }
    } else {
      setRecommendedOutfit((prev) => ({
        ...prev,
        selectedItems: newSelectedItems,
        isEdited: true,
        source: 'edited',
      }));
    }
  };

  // Parça seçici modalı aç (Değiştirme modu)
  const openItemPicker = (index) => {
    setPickerMode('swap');
    setPickerItemIndex(index);
    if (recommendedOutfit?.selectedItems?.[index]) {
      setPickerCategory(recommendedOutfit.selectedItems[index].category);
    }
    setPickerModalVisible(true);
  };

  // Kombine eklenebilir kategoriler listesi (Dış giyim/ayakkabı en fazla 1, aksesuar çoklu)
  const getAddableCategories = () => {
    if (!recommendedOutfit?.selectedItems) return [];
    const hasOuterwear = recommendedOutfit.selectedItems.some((i) => i.category === 'outerwear');
    const hasShoes = recommendedOutfit.selectedItems.some((i) => i.category === 'shoes');
    const addable = [];
    if (!hasOuterwear) addable.push({ id: 'outerwear', label: 'Dış Giyim' });
    if (!hasShoes) addable.push({ id: 'shoes', label: 'Ayakkabı' });
    addable.push({ id: 'accessory', label: 'Aksesuar' });
    return addable;
  };

  // Parça ekleme modalını aç (Ekleme modu)
  const openAddPicker = () => {
    const addable = getAddableCategories();
    setPickerMode('add');
    setPickerItemIndex(null);
    if (addable.length === 1) {
      setPickerCategory(addable[0].id);
    } else {
      setPickerCategory(null);
    }
    setPickerModalVisible(true);
  };

  // Kombinden parça çıkar (Dış giyim, ayakkabı ve aksesuar için; üst ve alt çıkarılamaz)
  const handleRemoveOutfitItem = async (index) => {
    if (!recommendedOutfit?.selectedItems) return;
    const itemToRemove = recommendedOutfit.selectedItems[index];
    if (!itemToRemove) return;
    if (itemToRemove.category === 'top' || itemToRemove.category === 'bottom') return;

    const newSelectedItems = recommendedOutfit.selectedItems.filter((_, i) => i !== index);
    await applyItemsUpdate(newSelectedItems);
  };

  // Modaldan seçilen kıyafeti kombine uygula
  const handleSelectItem = async (selectedCloth) => {
    if (!recommendedOutfit || !recommendedOutfit.selectedItems) {
      setPickerModalVisible(false);
      return;
    }

    if (pickerMode === 'swap') {
      if (pickerItemIndex === null) {
        setPickerModalVisible(false);
        return;
      }

      const currentItem = recommendedOutfit.selectedItems[pickerItemIndex];
      // Şu anki parçaya dokunulursa sadece pencere kapansın, değişiklik yapılmasın
      if (currentItem && currentItem.id === selectedCloth.id) {
        setPickerModalVisible(false);
        return;
      }

      setPickerModalVisible(false);
      const newSelectedItems = [...recommendedOutfit.selectedItems];
      newSelectedItems[pickerItemIndex] = selectedCloth;
      await applyItemsUpdate(newSelectedItems);
    } else {
      // Ekleme modu: seçilen kıyafet selectedItems'ın sonuna eklenir
      setPickerModalVisible(false);
      const newSelectedItems = [...recommendedOutfit.selectedItems, selectedCloth];
      await applyItemsUpdate(newSelectedItems);
    }
  };

  // Otomatik kombin ilk yüklendiğinde tetiklensin
  // Hava yüklemesi bitince (hava alınamasa da) bir kez öner; hava yoksa AI mevsime göre seçer
  useEffect(() => {
    if (clothes.length > 0 && !loadingWeather && !recommendedOutfit) {
      handleGenerateOutfit();
    }
  }, [clothes.length, loadingWeather]);

  // Fotoğraf Seçme (Kamera veya Galeri)
  const pickImage = async (fromCamera = false) => {
    const permFn = fromCamera
      ? ImagePicker.requestCameraPermissionsAsync
      : ImagePicker.requestMediaLibraryPermissionsAsync;

    const { status } = await permFn();
    if (status !== 'granted') {
      Alert.alert('İzin Gerekli', 'Kıyafet eklemek için kamera/galeri izni vermeniz gerekir.');
      return;
    }

    const pickerFn = fromCamera
      ? ImagePicker.launchCameraAsync
      : ImagePicker.launchImageLibraryAsync;

    const result = await pickerFn({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const uri = result.assets[0].uri;
      setPickedImage(uri);
      processNewGarment(uri);
    }
  };

  // Arka plan silme ve Gemini ile analiz süreci
  const processNewGarment = async (uri) => {
    setIsProcessing(true);
    try {
      // 1. Adım: Arka planı temizle
      setProcessingStatus('1/2: Arka plan temizleniyor...');
      const bgRes = await removeBackground(uri);
      const cleanUri = bgRes?.uri || bgRes;
      const removed = bgRes && typeof bgRes === 'object' ? Boolean(bgRes.removed) : true;
      setProcessedImage(cleanUri);
      setIsBgRemoved(removed);

      // 2. Adım: Gemini ile kıyafeti tanı
      setProcessingStatus('2/2: Gemini AI kıyafeti ve renkleri inceliyor...');
      const tags = await analyzeGarmentWithGemini(cleanUri);

      if (!tags) {
        setGarmentForm(INITIAL_GARMENT_FORM);
        Alert.alert('AI Analizi Yapılamadı', 'Kıyafet bilgilerini aşağıdan elle girebilirsin.');
      } else {
        setGarmentForm({
          category: tags.category || 'top',
          subcategory: tags.subcategory || 'Kıyafet',
          primary_color: tags.primary_color || 'Bilinmiyor',
          color_hex: tags.color_hex || '#3B82F6',
          season: tags.season || 'all_season',
          style: tags.style || 'casual',
        });
      }
    } catch (err) {
      Alert.alert('Analiz Uyarısı', 'AI analizi sırasında sorun oluştu, bilgileri manuel girebilirsiniz.');
    } finally {
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  // Kıyafeti Supabase'e Kaydet
  const handleSaveGarment = async () => {
    if (!processedImage && !pickedImage) {
      Alert.alert('Görsel Eksik', 'Lütfen önce bir kıyafet fotoğrafı seçin.');
      return;
    }

    setIsProcessing(true);
    setProcessingStatus('Görsel buluta yükleniyor (önizleme hazırlanıyor)...');
    try {
      const finalLocalUri = processedImage || pickedImage;

      if (isSupabaseConfigured()) {
        const assets = await uploadClothAssets({
          cleanUri: finalLocalUri,
          originalUri: pickedImage,
        });

        const newClothData = {
          image_url: assets.image_url,
          thumb_url: assets.thumb_url,
          original_url: assets.original_url,
          category: garmentForm.category,
          subcategory: garmentForm.subcategory || 'Genel Parça',
          primary_color: garmentForm.primary_color || 'Standart',
          color_hex: garmentForm.color_hex || '#4B5563',
          season: garmentForm.season,
          style: garmentForm.style,
        };

        const savedItem = await addCloth(newClothData);
        setClothes((prev) => [savedItem, ...prev]);
      } else {
        // Supabase yoksa yerel state'e ekle
        const mockItem = {
          image_url: finalLocalUri,
          thumb_url: finalLocalUri,
          original_url: pickedImage,
          category: garmentForm.category,
          subcategory: garmentForm.subcategory || 'Genel Parça',
          primary_color: garmentForm.primary_color || 'Standart',
          color_hex: garmentForm.color_hex || '#4B5563',
          season: garmentForm.season,
          style: garmentForm.style,
          id: String(Date.now()),
          created_at: new Date().toISOString(),
        };
        setClothes((prev) => [mockItem, ...prev]);
      }

      Alert.alert('Başarılı', 'Kıyafet gardırobunuza başarıyla eklendi! 🎉');

      // Önbellekteki nobg_*.png dosyasını sil
      if (processedImage && processedImage.startsWith(FileSystem.cacheDirectory)) {
        try {
          await FileSystem.deleteAsync(processedImage, { idempotent: true });
        } catch (delErr) {
          // Sessizce atla
        }
      }

      // Formu sıfırla ve gardırop sekmesine geç
      setPickedImage(null);
      setProcessedImage(null);
      setIsBgRemoved(true);
      setGarmentForm(INITIAL_GARMENT_FORM);
      setActiveTab('wardrobe');
    } catch (err) {
      Alert.alert('Kayıt Hatası', err.message);
    } finally {
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  // Kıyafet Silme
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
              // Silinen parça o an Günün Kombini'ndeyse selectedItems'tan da çıkar
              if (recommendedOutfit?.selectedItems?.some((i) => i.id === item.id)) {
                setRecommendedOutfit((prev) => ({
                  ...prev,
                  selectedItems: (prev.selectedItems || []).filter((i) => i.id !== item.id),
                }));
              }
            } catch (err) {
              Alert.alert('Hata', 'Silinemedi: ' + err.message);
            }
          },
        },
      ]
    );
  };

  // Filtrelenmiş gardırop listesi
  const filteredClothes = selectedCategory === 'all'
    ? clothes
    : clothes.filter((c) => c.category === selectedCategory);

  // Parça seçici modal için aktif parça ve uygun kıyafetler (G21, G25)
  const currentPickingItem =
    pickerMode === 'swap' && pickerItemIndex !== null && recommendedOutfit?.selectedItems
      ? recommendedOutfit.selectedItems[pickerItemIndex]
      : null;

  const currentPickingCategory = currentPickingItem?.category;
  const activeCategory = pickerMode === 'swap' ? currentPickingCategory : pickerCategory;
  const pickerCategoryTitle = activeCategory
    ? CATEGORY_LABELS[activeCategory] || 'Kıyafet'
    : 'Kıyafet';

  const currentOutfitItemIds = new Set(
    recommendedOutfit?.selectedItems ? recommendedOutfit.selectedItems.map((i) => i.id) : []
  );

  const otherOutfitItemIds = new Set(
    recommendedOutfit?.selectedItems
      ? recommendedOutfit.selectedItems
          .filter((_, i) => i !== pickerItemIndex)
          .map((i) => i.id)
      : []
  );

  const categoryAvailableClothes = activeCategory
    ? clothes.filter((c) => {
        if (c.category !== activeCategory) return false;
        if (pickerMode === 'add') {
          return !currentOutfitItemIds.has(c.id);
        }
        return !otherOutfitItemIds.has(c.id);
      })
    : [];

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

      {/* Üst Başlık (Header) */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brandTitle}>DolApp <Text style={styles.brandAi}>AI</Text></Text>
          <Text style={styles.brandSubtitle}>Akıllı Gardırop & İklim Duyarlı Stil</Text>
        </View>
        {!isSupabaseConfigured() && (
          <View style={styles.demoBadge}>
            <Text style={styles.demoBadgeText}>Demo Modu</Text>
          </View>
        )}
      </View>

      {/* Sekme İçerikleri */}
      <View style={styles.content}>
        {activeTab === 'outfit' && (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Canlı Hava Durumu Kartı */}
            <View style={styles.weatherCard}>
              {loadingWeather ? (
                <ActivityIndicator color="#2563EB" />
              ) : weather ? (
                <>
                  <View style={styles.weatherTopRow}>
                    <View style={styles.weatherTempSection}>
                      <Text style={styles.weatherEmoji}>{weather.icon}</Text>
                      <View>
                        <Text style={styles.weatherTemp}>{weather.temperature}°C</Text>
                        <Text style={styles.weatherLabel}>{weather.label}</Text>
                        {weather.city ? (
                          <Text style={styles.weatherCityText}>📍 {weather.city}</Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={styles.weatherDetails}>
                      <View style={styles.weatherDetailItem}>
                        <Droplets size={14} color="#64748B" />
                        <Text style={styles.weatherDetailText}>%{weather.humidity} Nem</Text>
                      </View>
                      <View style={styles.weatherDetailItem}>
                        <Wind size={14} color="#64748B" />
                        <Text style={styles.weatherDetailText}>{weather.windSpeed} km/s</Text>
                      </View>
                    </View>
                  </View>
                  <Text style={styles.weatherAdvice}>💡 {weather.recommendation}</Text>
                </>
              ) : (
                <View style={styles.weatherErrorRow}>
                  <Text style={styles.weatherErrorText}>Hava durumu alınamadı.</Text>
                  <TouchableOpacity
                    style={styles.weatherRetryBtn}
                    onPress={loadWeather}
                    disabled={loadingWeather}
                  >
                    <RefreshCw size={13} color="#2563EB" />
                    <Text style={styles.weatherRetryText}>Tekrar dene</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Günün AI Kombini Başlığı */}
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Sparkles size={20} color="#6366F1" />
                <Text style={styles.sectionTitle} numberOfLines={1}>Günün Akıllı Kombini</Text>
              </View>
              <View style={styles.sectionActionsRow}>
                {recommendedOutfit && (
                  <TouchableOpacity
                    style={styles.addPieceIconButton}
                    onPress={openAddPicker}
                    disabled={loadingOutfit || actionLoading}
                    accessibilityLabel="Kombine parça ekle"
                  >
                    <Plus size={18} color="#4F46E5" />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.refreshButton}
                  onPress={() => handleGenerateOutfit()}
                  disabled={loadingOutfit || clothes.length === 0}
                >
                  <RefreshCw size={16} color="#4F46E5" />
                  <Text style={styles.refreshButtonText}>Yeniden Öner</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Kombin Kartı */}
            {loadingOutfit ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#4F46E5" />
                <Text style={styles.loadingText}>Gemini AI gardırobunuzu ve hava durumunu eşleştiriyor...</Text>
              </View>
            ) : recommendedOutfit ? (
              <View style={styles.outfitContainer}>
                <Text style={styles.outfitTitle}>{recommendedOutfit.title}</Text>
                {recommendedOutfit.source === 'rules' && (
                  <Text style={styles.rulesNotice}>
                    AI şu an kullanılamıyor, basit kurallarla önerildi.
                  </Text>
                )}
                {recommendedOutfit.isEdited && (
                  <Text style={styles.rulesNotice}>
                    Bu kombini sen düzenledin.
                  </Text>
                )}

                {/* Kombin Kıyafetleri Görsel Kolajı */}
                <View style={styles.outfitCollage}>
                  {recommendedOutfit.selectedItems.map((item, index) => {
                    const canRemove = item.category === 'outerwear' || item.category === 'shoes' || item.category === 'accessory';

                    return (
                      <View key={item.id || index} style={styles.outfitItemCard}>
                        {/* Çıkar Butonu (Dış giyim, ayakkabı ve aksesuar için; sol üst köşe) */}
                        {canRemove && (
                          <TouchableOpacity
                            style={styles.removeItemBtn}
                            onPress={() => handleRemoveOutfitItem(index)}
                            disabled={actionLoading}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <X size={14} color="#EF4444" />
                          </TouchableOpacity>
                        )}

                        <Image source={{ uri: item.thumb_url || item.image_url }} style={styles.outfitItemImage} resizeMode="contain" />

                        {/* Değiştir Butonu (Sağ üst köşe) */}
                        <TouchableOpacity
                          style={styles.swapItemBtn}
                          onPress={() => openItemPicker(index)}
                          disabled={actionLoading}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <RefreshCw size={14} color="#4F46E5" />
                        </TouchableOpacity>

                        <View style={styles.outfitItemBadge}>
                          <View style={[styles.colorDot, { backgroundColor: item.color_hex || '#6366F1' }]} />
                          <Text style={styles.outfitItemBadgeText} numberOfLines={1}>{item.subcategory || item.category}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* Kombin Eylemleri (Beğendim, Beğenmedim, Favori, Bugün Giydim) */}
                {isSupabaseConfigured() && (
                  <View style={styles.outfitActionsRow}>
                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        outfitFeedback === 'liked' && styles.actionButtonActiveLike,
                      ]}
                      onPress={() => handleFeedback('liked')}
                      disabled={actionLoading}
                    >
                      <ThumbsUp
                        size={16}
                        color={outfitFeedback === 'liked' ? '#2563EB' : '#64748B'}
                        fill={outfitFeedback === 'liked' ? '#2563EB' : 'none'}
                      />
                      <Text
                        style={[
                          styles.actionButtonText,
                          outfitFeedback === 'liked' && styles.actionButtonTextActiveLike,
                        ]}
                      >
                        Beğendim
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        outfitFeedback === 'disliked' && styles.actionButtonActiveDislike,
                      ]}
                      onPress={() => handleFeedback('disliked')}
                      disabled={actionLoading}
                    >
                      <ThumbsDown
                        size={16}
                        color={outfitFeedback === 'disliked' ? '#EF4444' : '#64748B'}
                        fill={outfitFeedback === 'disliked' ? '#EF4444' : 'none'}
                      />
                      <Text
                        style={[
                          styles.actionButtonText,
                          outfitFeedback === 'disliked' && styles.actionButtonTextActiveDislike,
                        ]}
                      >
                        Beğenmedim
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        isOutfitFavorite && styles.actionButtonActiveFav,
                      ]}
                      onPress={handleToggleFavorite}
                      disabled={actionLoading}
                    >
                      <Star
                        size={16}
                        color={isOutfitFavorite ? '#EAB308' : '#64748B'}
                        fill={isOutfitFavorite ? '#EAB308' : 'none'}
                      />
                      <Text
                        style={[
                          styles.actionButtonText,
                          isOutfitFavorite && styles.actionButtonTextActiveFav,
                        ]}
                      >
                        Favori
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        wornToday && styles.actionButtonActiveWorn,
                      ]}
                      onPress={handleToggleWornToday}
                      disabled={actionLoading}
                    >
                      <CalendarCheck
                        size={16}
                        color={wornToday ? '#10B981' : '#64748B'}
                      />
                      <Text
                        style={[
                          styles.actionButtonText,
                          wornToday && styles.actionButtonTextActiveWorn,
                        ]}
                      >
                        Bugün Giydim
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Stil ve İklim Nedenleri (AI Gerekçeleri) */}
                <View style={styles.reasoningCard}>
                  <Text style={styles.reasoningHeader}>Neden Bu Kombin?</Text>

                  <View style={styles.reasoningItem}>
                    <Sun size={16} color="#EAB308" style={styles.reasoningIcon} />
                    <View style={styles.reasoningTextWrapper}>
                      <Text style={styles.reasoningSubtitle}>Hava Durumu Uyumu</Text>
                      <Text style={styles.reasoningBody}>{recommendedOutfit.weather_reasoning}</Text>
                    </View>
                  </View>

                  <View style={styles.reasoningItem}>
                    <Palette size={16} color="#EC4899" style={styles.reasoningIcon} />
                    <View style={styles.reasoningTextWrapper}>
                      <Text style={styles.reasoningSubtitle}>Renk Teorisi & Estetik</Text>
                      <Text style={styles.reasoningBody}>{recommendedOutfit.color_reasoning}</Text>
                    </View>
                  </View>

                  {recommendedOutfit.styling_tips && (
                    <View style={styles.stylingTipBanner}>
                      <Text style={styles.stylingTipText}>✨ {recommendedOutfit.styling_tips}</Text>
                    </View>
                  )}
                </View>
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Shirt size={48} color="#94A3B8" />
                <Text style={styles.emptyStateTitle}>Henüz Kıyafet Eklenmedi</Text>
                <Text style={styles.emptyStateDesc}>Kombin önerisi alabilmek için gardırobunuza en az 2-3 parça kıyafet yükleyin.</Text>
                <TouchableOpacity style={styles.addPrimaryBtn} onPress={() => setActiveTab('add')}>
                  <Text style={styles.addPrimaryBtnText}>+ Kıyafet Ekle</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        )}

        {/* Gardırobum Sekmesi */}
        {activeTab === 'wardrobe' && (
          <View style={styles.wardrobeContainer}>
            {/* Kategori Filtre Butonları (G24: Kesilme düzeltmesi) */}
            <View style={styles.categoryBar}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={styles.categoryScrollContent}
              >
                {CATEGORIES.map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.categoryPill, selectedCategory === cat.id && styles.categoryPillActive]}
                    onPress={() => setSelectedCategory(cat.id)}
                  >
                    <Text style={[styles.categoryPillText, selectedCategory === cat.id && styles.categoryPillTextActive]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.wardrobeInfoRow}>
              <Text style={styles.wardrobeCountText}>Toplam {filteredClothes.length} parça</Text>
            </View>

            {loadingClothes ? (
              <ActivityIndicator size="large" color="#4F46E5" style={{ marginTop: 40 }} />
            ) : filteredClothes.length === 0 ? (
              <View style={styles.emptyState}>
                <Shirt size={40} color="#CBD5E1" />
                <Text style={styles.emptyStateTitle}>Bu kategoride kıyafet yok</Text>
                <TouchableOpacity style={styles.addSmallBtn} onPress={() => setActiveTab('add')}>
                  <Text style={styles.addSmallBtnText}>Yeni Ekle</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.wardrobeGrid}>
                {filteredClothes.map((item) => (
                  <View key={item.id} style={styles.clothCard}>
                    <View style={styles.clothImageContainer}>
                      <Image source={{ uri: item.thumb_url || item.image_url }} style={styles.clothImage} resizeMode="contain" />
                      <TouchableOpacity style={styles.deleteButton} onPress={() => handleDeleteCloth(item)}>
                        <Trash2 size={16} color="#EF4444" />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.clothDetails}>
                      <Text style={styles.clothSubcategory} numberOfLines={1}>{item.subcategory || item.category}</Text>
                      <View style={styles.colorRow}>
                        <View style={[styles.colorCircle, { backgroundColor: item.color_hex || '#94A3B8' }]} />
                        <Text style={styles.colorName}>{item.primary_color || 'Renk'}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        {/* Kıyafet Ekle Sekmesi */}
        {activeTab === 'add' && (
          <ScrollView contentContainerStyle={styles.addScrollContent}>
            <Text style={styles.formTitle}>Yeni Kıyafet Yükle</Text>
            <Text style={styles.formSubtitle}>Fotoğrafı çekin; yapay zeka arka planı silsin, Gemini AI otomatik etiketlesin.</Text>

            {/* Fotoğraf Butonları */}
            <View style={styles.imagePickerRow}>
              <TouchableOpacity style={styles.pickerActionBtn} onPress={() => pickImage(true)}>
                <Text style={styles.pickerActionBtnText}>📷 Fotoğraf Çek</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.pickerActionBtn, styles.pickerActionBtnAlt]} onPress={() => pickImage(false)}>
                <Text style={[styles.pickerActionBtnText, { color: '#0F172A' }]}>🖼️ Galeriden Seç</Text>
              </TouchableOpacity>
            </View>

            {/* İşleniyor İlerleme Göstergesi */}
            {isProcessing && (
              <View style={styles.processingBanner}>
                <ActivityIndicator color="#4F46E5" />
                <Text style={styles.processingText}>{processingStatus}</Text>
              </View>
            )}

            {/* Önizleme Alanı */}
            {(processedImage || pickedImage) && (
              <View style={styles.previewContainer}>
                {isBgRemoved ? (
                  <Text style={styles.previewLabel}>Temizlenmiş Önizleme (PNG):</Text>
                ) : (
                  <Text style={styles.previewWarningLabel}>Arka plan silinemedi — orijinal fotoğraf kullanılacak</Text>
                )}
                <View style={styles.previewImageWrapper}>
                  <Image source={{ uri: processedImage || pickedImage }} style={styles.previewImage} resizeMode="contain" />
                </View>
              </View>
            )}

            {/* Otomatik Etiket Düzenleme Alanları */}
            <View style={styles.inputsSection}>
              <Text style={styles.inputLabel}>Kıyafet Türü / Tanımı</Text>
              <TextInput
                style={styles.textInput}
                value={garmentForm.subcategory}
                onChangeText={(t) => setGarmentForm({ ...garmentForm, subcategory: t })}
                placeholder="Örn: Lacivert Triko Kazak"
              />

              <Text style={styles.inputLabel}>Kategori</Text>
              <View style={styles.categoryRadioGroup}>
                {['top', 'bottom', 'outerwear', 'shoes', 'accessory'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.radioPill, garmentForm.category === cat && styles.radioPillActive]}
                    onPress={() => setGarmentForm({ ...garmentForm, category: cat })}
                  >
                    <Text style={[styles.radioPillText, garmentForm.category === cat && styles.radioPillTextActive]}>
                      {cat === 'top' ? 'Üst' : cat === 'bottom' ? 'Alt' : cat === 'outerwear' ? 'Dış Giyim' : cat === 'shoes' ? 'Ayakkabı' : 'Aksesuar'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.inputRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.inputLabel}>Ana Renk</Text>
                  <TextInput
                    style={styles.textInput}
                    value={garmentForm.primary_color}
                    onChangeText={(t) => setGarmentForm({ ...garmentForm, primary_color: t })}
                    placeholder="Örn: Lacivert"
                  />
                </View>
                <View style={{ width: 100 }}>
                  <Text style={styles.inputLabel}>Hex Kodu</Text>
                  <TextInput
                    style={styles.textInput}
                    value={garmentForm.color_hex}
                    onChangeText={(t) => setGarmentForm({ ...garmentForm, color_hex: t })}
                    placeholder="#1B2A4A"
                  />
                </View>
              </View>

              <TouchableOpacity
                style={[styles.saveGarmentBtn, isProcessing && { opacity: 0.6 }]}
                onPress={handleSaveGarment}
                disabled={isProcessing}
              >
                <Check size={20} color="#FFFFFF" />
                <Text style={styles.saveGarmentBtnText}>Gardıroba Kaydet</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}

        {/* Geçmiş Sekmesi */}
        {activeTab === 'history' && (
          <HistoryScreen clothes={clothes} onOutfitChanged={handleOutfitChanged} />
        )}
      </View>

      {/* Alt Gezinme Çubuğu (Bottom Navigation Bar) */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={[styles.navTab, activeTab === 'outfit' && styles.navTabActive]}
          onPress={() => setActiveTab('outfit')}
        >
          <Sparkles size={22} color={activeTab === 'outfit' ? '#4F46E5' : '#94A3B8'} />
          <Text style={[styles.navLabel, activeTab === 'outfit' && styles.navLabelActive]}>Günün Kombini</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navTab, activeTab === 'wardrobe' && styles.navTabActive]}
          onPress={() => setActiveTab('wardrobe')}
        >
          <Shirt size={22} color={activeTab === 'wardrobe' ? '#4F46E5' : '#94A3B8'} />
          <Text style={[styles.navLabel, activeTab === 'wardrobe' && styles.navLabelActive]}>Gardırobum</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navTab, activeTab === 'add' && styles.navTabActive]}
          onPress={() => setActiveTab('add')}
        >
          <PlusCircle size={22} color={activeTab === 'add' ? '#4F46E5' : '#94A3B8'} />
          <Text style={[styles.navLabel, activeTab === 'add' && styles.navLabelActive]}>Kıyafet Ekle</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navTab, activeTab === 'history' && styles.navTabActive]}
          onPress={() => setActiveTab('history')}
        >
          <CalendarDays size={22} color={activeTab === 'history' ? '#4F46E5' : '#94A3B8'} />
          <Text style={[styles.navLabel, activeTab === 'history' && styles.navLabelActive]}>Geçmiş</Text>
        </TouchableOpacity>
      </View>

      {/* Parça Seçici Modal */}
      <Modal
        visible={pickerModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setPickerModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          {/* Arka plana dokununca kapanır; liste ayrı katmanda olduğu için kaydırma engellenmez */}
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setPickerModalVisible(false)}
          />
          <View style={styles.modalSheet}>
            {/* Modal Başlığı */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {pickerMode === 'add' && !pickerCategory
                  ? 'Kategori Seç'
                  : `${pickerCategoryTitle} ${pickerMode === 'add' ? 'Ekle' : 'Seç'}`}
              </Text>
              <TouchableOpacity
                onPress={() => setPickerModalVisible(false)}
                style={styles.modalCloseBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Ekleme Modunda Kategori Seçimi (Kategori henüz seçilmediyse) */}
            {pickerMode === 'add' && !pickerCategory ? (
              <View style={styles.categorySelectList}>
                {getAddableCategories().map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    style={styles.categorySelectItem}
                    onPress={() => setPickerCategory(cat.id)}
                  >
                    <Text style={styles.categorySelectItemText}>{cat.label}</Text>
                    <ChevronRight size={18} color="#94A3B8" />
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <>
                {/* Ekleme modunda birden fazla eklenebilir kategori varsa üst filtre şeridi */}
                {pickerMode === 'add' && getAddableCategories().length > 1 && (
                  <View style={styles.modalCategoryFilterRow}>
                    {getAddableCategories().map((cat) => (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          styles.modalCatPill,
                          pickerCategory === cat.id && styles.modalCatPillActive,
                        ]}
                        onPress={() => setPickerCategory(cat.id)}
                      >
                        <Text
                          style={[
                            styles.modalCatPillText,
                            pickerCategory === cat.id && styles.modalCatPillTextActive,
                          ]}
                        >
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* 3 Sütunlu Kıyafet Listesi */}
                <ScrollView
                  contentContainerStyle={styles.modalGrid}
                  showsVerticalScrollIndicator={false}
                >
                  {categoryAvailableClothes.map((item) => {
                    const isCurrent = pickerMode === 'swap' && item.id === currentPickingItem?.id;

                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.pickerCard,
                          isCurrent && styles.pickerCardCurrent,
                        ]}
                        onPress={() => handleSelectItem(item)}
                      >
                        {isCurrent && (
                          <View style={styles.currentBadge}>
                            <Text style={styles.currentBadgeText}>Şu an</Text>
                          </View>
                        )}
                        <Image
                          source={{ uri: item.thumb_url || item.image_url }}
                          style={styles.pickerImage}
                          resizeMode="contain"
                        />
                        <View style={styles.pickerInfoRow}>
                          <View
                            style={[
                              styles.colorDot,
                              { backgroundColor: item.color_hex || '#4F46E5' },
                            ]}
                          />
                          <Text
                            style={styles.pickerSubcategoryText}
                            numberOfLines={1}
                          >
                            {item.subcategory || item.category}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Kategoride başka seçenek yoksa not */}
                {pickerMode === 'swap' && categoryAvailableClothes.length <= 1 && (
                  <Text style={styles.modalEmptyNotice}>
                    Bu kategoride başka kıyafetin yok.
                  </Text>
                )}
                {pickerMode === 'add' && categoryAvailableClothes.length === 0 && (
                  <Text style={styles.modalEmptyNotice}>
                    Bu kategoride eklenecek kıyafetin yok.
                  </Text>
                )}
              </>
            )}

            {/* Vazgeç Butonu */}
            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={() => setPickerModalVisible(false)}
            >
              <Text style={styles.modalCancelBtnText}>Vazgeç</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  brandAi: {
    color: '#4F46E5',
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  demoBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  demoBadgeText: {
    fontSize: 11,
    color: '#D97706',
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 30,
  },

  // Hava Durumu Kartı
  weatherCard: {
    backgroundColor: '#EEF2FF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E0E7FF',
    marginBottom: 20,
  },
  weatherTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weatherTempSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  weatherEmoji: {
    fontSize: 36,
    marginRight: 12,
  },
  weatherTemp: {
    fontSize: 24,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  weatherLabel: {
    fontSize: 13,
    color: '#4338CA',
    fontWeight: '500',
  },
  weatherDetails: {
    alignItems: 'flex-end',
  },
  weatherDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  weatherDetailText: {
    fontSize: 12,
    color: '#64748B',
    marginLeft: 4,
  },
  weatherAdvice: {
    marginTop: 12,
    fontSize: 13,
    color: '#3730A3',
    lineHeight: 18,
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 10,
  },
  weatherCityText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  weatherErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  weatherErrorText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  weatherRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  weatherRetryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
  },

  // Bölüm Başlığı
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginLeft: 6,
    flexShrink: 1,
  },
  sectionActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addPieceIconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  refreshButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4F46E5',
    marginLeft: 4,
  },

  // Kombin Kartı
  outfitContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  outfitTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 14,
  },
  rulesNotice: {
    fontSize: 12,
    color: '#64748B',
    marginTop: -8,
    marginBottom: 12,
    fontStyle: 'italic',
  },
  outfitCollage: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  outfitItemCard: {
    width: (width - 76) / 2,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    position: 'relative',
  },
  removeItemBtn: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    zIndex: 10,
  },
  swapItemBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    zIndex: 10,
  },
  outfitItemImage: {
    width: '100%',
    height: 120,
  },
  outfitItemBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  outfitItemBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },

  // Açıklama / Gerekçe Kutuları
  reasoningCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
  },
  reasoningHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  reasoningItem: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  reasoningIcon: {
    marginTop: 2,
    marginRight: 8,
  },
  reasoningTextWrapper: {
    flex: 1,
  },
  reasoningSubtitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  reasoningBody: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
    lineHeight: 18,
  },
  stylingTipBanner: {
    backgroundColor: '#EFF6FF',
    padding: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  stylingTipText: {
    fontSize: 12,
    color: '#1D4ED8',
    fontWeight: '500',
  },

  // Yükleniyor / Boş Durumlar
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  emptyState: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#334155',
    marginTop: 12,
  },
  emptyStateDesc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  addPrimaryBtn: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 16,
  },
  addPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },

  // Gardırop Ekranı Stilleri
  wardrobeContainer: {
    flex: 1,
  },
  categoryBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  categoryScrollContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  categoryPill: {
    justifyContent: 'center',
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    marginRight: 8,
  },
  categoryPillActive: {
    backgroundColor: '#4F46E5',
  },
  categoryPillText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#475569',
    fontWeight: '500',
  },
  categoryPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  wardrobeInfoRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  wardrobeCountText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  wardrobeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingBottom: 40,
    justifyContent: 'space-between',
  },
  clothCard: {
    width: (width - 44) / 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  clothImageContainer: {
    position: 'relative',
    height: 140,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    overflow: 'hidden',
  },
  clothImage: {
    width: '100%',
    height: '100%',
  },
  deleteButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 4,
    elevation: 2,
  },
  clothDetails: {
    marginTop: 8,
  },
  clothSubcategory: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  colorCircle: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 6,
  },
  colorName: {
    fontSize: 12,
    color: '#64748B',
  },
  addSmallBtn: {
    marginTop: 12,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addSmallBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4F46E5',
  },

  // Kıyafet Ekle Stilleri
  addScrollContent: {
    padding: 16,
    paddingBottom: 50,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  formSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 16,
  },
  imagePickerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  pickerActionBtn: {
    flex: 1,
    backgroundColor: '#4F46E5',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginRight: 8,
  },
  pickerActionBtnAlt: {
    backgroundColor: '#E2E8F0',
    marginRight: 0,
    marginLeft: 8,
  },
  pickerActionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  processingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
  },
  processingText: {
    fontSize: 12,
    color: '#4F46E5',
    fontWeight: '600',
    marginLeft: 10,
  },
  previewContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  previewWarningLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D97706',
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  previewImageWrapper: {
    width: 200,
    height: 200,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 8,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  inputsSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
    marginTop: 10,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  categoryRadioGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4,
  },
  radioPill: {
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginRight: 6,
    marginBottom: 6,
  },
  radioPillActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  radioPillText: {
    fontSize: 12,
    lineHeight: 16,
    color: '#475569',
  },
  radioPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
  },
  saveGarmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 20,
  },
  saveGarmentBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 6,
  },

  // Kombin Eylem Butonları (Beğendim, Beğenmedim, Favori, Bugün Giydim)
  outfitActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 14,
    marginBottom: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 2,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionButtonActiveLike: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  actionButtonActiveDislike: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  actionButtonActiveFav: {
    backgroundColor: '#FEFCE8',
    borderColor: '#FDE047',
  },
  actionButtonActiveWorn: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  actionButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  actionButtonTextActiveLike: {
    color: '#2563EB',
    fontWeight: '700',
  },
  actionButtonTextActiveDislike: {
    color: '#EF4444',
    fontWeight: '700',
  },
  actionButtonTextActiveFav: {
    color: '#CA8A04',
    fontWeight: '700',
  },
  actionButtonTextActiveWorn: {
    color: '#059669',
    fontWeight: '700',
  },

  // Alt Gezinme Çubuğu (Bottom Navigation)
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingVertical: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
  },
  navTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTabActive: {},
  navLabel: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
    fontWeight: '500',
  },
  navLabelActive: {
    color: '#4F46E5',
    fontWeight: '700',
  },

  // Parça Seçici Modal Stilleri
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 10,
  },
  pickerCard: {
    width: (width - 40 - 20) / 3,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    position: 'relative',
    marginBottom: 4,
  },
  pickerCardCurrent: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  currentBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#4F46E5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    zIndex: 5,
  },
  currentBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  pickerImage: {
    width: '100%',
    height: 70,
    marginTop: 6,
  },
  pickerInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    width: '100%',
    justifyContent: 'center',
  },
  pickerSubcategoryText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
    flexShrink: 1,
  },
  modalEmptyNotice: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 12,
    fontStyle: 'italic',
  },
  categorySelectList: {
    paddingVertical: 10,
  },
  categorySelectItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  categorySelectItemText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  modalCategoryFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  modalCatPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  modalCatPillActive: {
    backgroundColor: '#4F46E5',
  },
  modalCatPillText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  modalCatPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  modalCancelBtn: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
});
