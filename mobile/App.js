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
  SafeAreaView,
  StatusBar,
  Dimensions,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Sparkles, Shirt, PlusCircle, Trash2, RefreshCw, Sun, CloudRain, Wind, Droplets, Check, Palette } from 'lucide-react-native';

import { getClothes, addCloth, deleteCloth, uploadClothImage, isSupabaseConfigured } from './src/services/supabase';
import { fetchWeatherData } from './src/services/weather';
import { removeBackground } from './src/services/removeBg';
import { analyzeGarmentWithGemini, recommendOutfitWithGemini } from './src/services/gemini';

const { width } = Dimensions.get('window');

const CATEGORIES = [
  { id: 'all', label: 'Tümü' },
  { id: 'top', label: 'Üst Giyim' },
  { id: 'bottom', label: 'Alt Giyim' },
  { id: 'outerwear', label: 'Dış Giyim' },
  { id: 'shoes', label: 'Ayakkabı' },
];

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

  // Kıyafet ekleme formu
  const [pickedImage, setPickedImage] = useState(null);
  const [processedImage, setProcessedImage] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState('');
  const [garmentForm, setGarmentForm] = useState({
    category: 'top',
    subcategory: '',
    primary_color: '',
    color_hex: '#3B82F6',
    season: 'all_season',
    style: 'casual',
  });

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

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({});
        lat = loc.coords.latitude;
        lon = loc.coords.longitude;
      }
      const data = await fetchWeatherData(lat, lon);
      setWeather(data);
    } catch (err) {
      console.warn('Konum veya hava durumu hatası:', err);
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
    try {
      const currentWeather = weather || (await fetchWeatherData());
      const outfit = await recommendOutfitWithGemini(listToUse, currentWeather);
      setRecommendedOutfit(outfit);
    } catch (err) {
      Alert.alert('Hata', 'Kombin oluşturulurken bir sorun çıktı: ' + err.message);
    } finally {
      setLoadingOutfit(false);
    }
  };

  // Otomatik kombin ilk yüklendiğinde tetiklensin
  useEffect(() => {
    if (clothes.length > 0 && weather && !recommendedOutfit) {
      handleGenerateOutfit();
    }
  }, [clothes.length, weather]);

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
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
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
      setProcessingStatus('1/2: Arka plan temizleniyor (remove.bg / AI)...');
      const cleanUri = await removeBackground(uri);
      setProcessedImage(cleanUri);

      // 2. Adım: Gemini ile kıyafeti tanı
      setProcessingStatus('2/2: Gemini AI kıyafeti ve renkleri inceliyor...');
      const tags = await analyzeGarmentWithGemini(cleanUri);

      setGarmentForm({
        category: tags.category || 'top',
        subcategory: tags.subcategory || 'Kıyafet',
        primary_color: tags.primary_color || 'Bilinmiyor',
        color_hex: tags.color_hex || '#3B82F6',
        season: tags.season || 'all_season',
        style: tags.style || 'casual',
      });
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
    setProcessingStatus('Görsel buluta yükleniyor...');
    try {
      const finalLocalUri = processedImage || pickedImage;
      const cloudImageUrl = await uploadClothImage(finalLocalUri);

      const newClothData = {
        image_url: cloudImageUrl,
        category: garmentForm.category,
        subcategory: garmentForm.subcategory || 'Genel Parça',
        primary_color: garmentForm.primary_color || 'Standart',
        color_hex: garmentForm.color_hex || '#4B5563',
        season: garmentForm.season,
        style: garmentForm.style,
      };

      if (isSupabaseConfigured()) {
        const savedItem = await addCloth(newClothData);
        setClothes((prev) => [savedItem, ...prev]);
      } else {
        // Supabase yoksa yerel state'e ekle
        const mockItem = { ...newClothData, id: String(Date.now()), created_at: new Date().toISOString() };
        setClothes((prev) => [mockItem, ...prev]);
      }

      Alert.alert('Başarılı', 'Kıyafet gardırobunuza başarıyla eklendi! 🎉');
      // Formu sıfırla ve gardırop sekmesine geç
      setPickedImage(null);
      setProcessedImage(null);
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
      `"${item.subcategory || item.category}" gardırobunuzdan silinsin mi?`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCloth(item.id);
              setClothes((prev) => prev.filter((c) => c.id !== item.id));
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

  return (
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
                <Text>Hava durumu alınamadı.</Text>
              )}
            </View>

            {/* Günün AI Kombini Başlığı */}
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Sparkles size={20} color="#6366F1" />
                <Text style={styles.sectionTitle}>Günün Akıllı Kombini</Text>
              </View>
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={() => handleGenerateOutfit()}
                disabled={loadingOutfit || clothes.length === 0}
              >
                <RefreshCw size={16} color="#4F46E5" />
                <Text style={styles.refreshButtonText}>Yeniden Öner</Text>
              </TouchableOpacity>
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

                {/* Kombin Kıyafetleri Görsel Kolajı */}
                <View style={styles.outfitCollage}>
                  {recommendedOutfit.selectedItems.map((item, index) => (
                    <View key={item.id || index} style={styles.outfitItemCard}>
                      <Image source={{ uri: item.image_url }} style={styles.outfitItemImage} resizeMode="contain" />
                      <View style={styles.outfitItemBadge}>
                        <View style={[styles.colorDot, { backgroundColor: item.color_hex || '#6366F1' }]} />
                        <Text style={styles.outfitItemBadgeText} numberOfLines={1}>{item.subcategory || item.category}</Text>
                      </View>
                    </View>
                  ))}
                </View>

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
            {/* Kategori Filtre Butonları */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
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
                      <Image source={{ uri: item.image_url }} style={styles.clothImage} resizeMode="contain" />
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
            <Text style={styles.formSubtitle}>Fotoğrafı çekin; remove.bg arka planı silsin, Gemini AI otomatik etiketlesin.</Text>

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
                <Text style={styles.previewLabel}>Temizlenmiş Önizleme (PNG):</Text>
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
                {['top', 'bottom', 'outerwear', 'shoes'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.radioPill, garmentForm.category === cat && styles.radioPillActive]}
                    onPress={() => setGarmentForm({ ...garmentForm, category: cat })}
                  >
                    <Text style={[styles.radioPillText, garmentForm.category === cat && styles.radioPillTextActive]}>
                      {cat === 'top' ? 'Üst' : cat === 'bottom' ? 'Alt' : cat === 'outerwear' ? 'Dış Giyim' : 'Ayakkabı'}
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
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? 40 : 10,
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
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginLeft: 6,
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
  categoryScroll: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexGrow: 0,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  categoryPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    marginRight: 8,
  },
  categoryPillActive: {
    backgroundColor: '#4F46E5',
  },
  categoryPillText: {
    fontSize: 13,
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
    paddingHorizontal: 12,
    paddingVertical: 6,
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
});
