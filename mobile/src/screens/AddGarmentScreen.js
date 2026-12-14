import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  Check,
  Camera,
  Images,
  Layers,
  Square,
  CheckCircle2,
  XCircle,
  Edit3,
  ArrowRight,
  RotateCcw,
} from 'lucide-react-native';

import { addCloth, uploadClothAssets, isSupabaseConfigured } from '../services/supabase';
import { prepareGarment } from '../services/prepareGarment';
import { PIPELINE_STEPS } from '../services/garmentPipeline';
import { INITIAL_GARMENT_FORM } from '../theme';
import GarmentForm, { normalizeGarmentForm } from '../components/GarmentForm';

export default function AddGarmentScreen({ onGarmentAdded, onSuccessNavigate, batchUpload }) {
  const [pickedImage, setPickedImage] = useState(null);
  const [processedImage, setProcessedImage] = useState(null);
  const [isBgRemoved, setIsBgRemoved] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState('');
  const [isTagging, setIsTagging] = useState(false);
  const [needsRetry, setNeedsRetry] = useState(false);
  const [garmentForm, setGarmentForm] = useState(INITIAL_GARMENT_FORM);

  const {
    batchItems = [],
    isBatchProcessing = false,
    batchSummary = null,
    completedCount = 0,
    startBatch,
    stopBatch,
    clearBatch,
    editNeedsReview,
  } = batchUpload || {};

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

    const pickerFn = fromCamera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;

    const result = await pickerFn({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const uri = result.assets[0].uri;
      setPickedImage(uri);
      setProcessedImage(null);
      setIsBgRemoved(true);
      processNewGarment(uri);
    }
  };

  // Toplu Fotoğraf Seçme (Maks. 10 adet)
  const pickBatchImages = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('İzin Gerekli', 'Fotoğrafları seçebilmek için galeri izni vermeniz gerekir.');
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 10,
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const uris = result.assets.map((a) => a.uri).slice(0, 10);
        Alert.alert(
          'Toplu Kıyafet Yükleme',
          `${uris.length} fotoğraf işlenecek. Her biri bir AI isteği kullanır (günlük ücretsiz kota ~20).\n\nDevam etmek istiyor musun?`,
          [
            { text: 'Vazgeç', style: 'cancel' },
            {
              text: 'Başlat',
              onPress: () => {
                if (typeof startBatch === 'function') {
                  startBatch(uris);
                }
              },
            },
          ],
        );
      }
    } catch (err) {
      Alert.alert('Seçim Hatası', 'Fotoğraflar seçilirken bir hata oluştu: ' + err.message);
    }
  };

  const handleEditNeedsReview = (item, index) => {
    if (typeof editNeedsReview === 'function') {
      const data = editNeedsReview(item, index);
      setProcessedImage(data.cleanUri);
      setPickedImage(data.originalUri);
      setIsBgRemoved(data.removed);
      setGarmentForm(INITIAL_GARMENT_FORM);
    }
  };

  const applyTags = (tags) => {
    setIsTagging(false);
    setProcessingStatus('Arka plan temizleniyor...');
    if (!tags) {
      setGarmentForm(INITIAL_GARMENT_FORM);
      setNeedsRetry(true);
      return;
    }
    setGarmentForm({
      category: tags.category || 'top',
      subcategory: tags.subcategory || 'Kıyafet',
      primary_color: tags.primary_color || 'Bilinmiyor',
      color_hex: tags.color_hex || '#3B82F6',
      secondary_color: tags.secondary_color || '',
      secondary_color_hex: tags.secondary_color_hex || '',
      pattern: tags.pattern || 'solid',
      seasons: tags.seasons || INITIAL_GARMENT_FORM.seasons,
      styles: tags.styles || INITIAL_GARMENT_FORM.styles,
      shape: tags.shape,
    });
  };

  // Arka plan silme ve AI analizi birlikte çalışır; hangisi önce biterse ekrana o gelir.
  const processNewGarment = async (uri) => {
    setIsProcessing(true);
    setIsTagging(true);
    setNeedsRetry(false);
    setProcessingStatus('Kıyafet inceleniyor...');
    try {
      await prepareGarment(uri, {
        onTags: applyTags,
        onCleaned: (bg) => {
          setProcessedImage(bg.uri);
          setIsBgRemoved(bg.removed);
        },
      });
    } catch {
      Alert.alert(
        'Analiz Uyarısı',
        'AI analizi sırasında sorun oluştu, bilgileri manuel girebilirsiniz.',
      );
    } finally {
      setIsProcessing(false);
      setIsTagging(false);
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
      const normalized = normalizeGarmentForm(garmentForm);

      if (isSupabaseConfigured()) {
        const assets = await uploadClothAssets({
          cleanUri: finalLocalUri,
          originalUri: pickedImage,
        });

        const newClothData = {
          image_url: assets.image_url,
          thumb_url: assets.thumb_url,
          original_url: assets.original_url,
          ...normalized,
        };

        const savedItem = await addCloth(newClothData);
        if (typeof onGarmentAdded === 'function') {
          onGarmentAdded(savedItem);
        }
      } else {
        // Supabase yoksa yerel state'e ekle
        const permanentUri =
          FileSystem.documentDirectory + 'garment-' + Date.now() + '.' + (isBgRemoved ? 'png' : 'jpg');
        await FileSystem.copyAsync({ from: finalLocalUri, to: permanentUri });
        const mockItem = {
          image_url: permanentUri,
          thumb_url: permanentUri,
          original_url: permanentUri,
          ...normalized,
          shape: garmentForm.shape,
          id: String(Date.now()),
          created_at: new Date().toISOString(),
        };
        if (typeof onGarmentAdded === 'function') {
          onGarmentAdded(mockItem);
        }
      }

      Alert.alert('Başarılı', 'Kıyafet gardırobunuza başarıyla eklendi! 🎉');

      // Önbellekteki nobg_*.png dosyasını sil
      if (processedImage && processedImage.startsWith(FileSystem.cacheDirectory)) {
        try {
          await FileSystem.deleteAsync(processedImage, { idempotent: true });
        } catch {
          // Sessizce atla
        }
      }

      // Formu sıfırla ve gerekirse gardırop sekmesine geç
      setPickedImage(null);
      setProcessedImage(null);
      setIsBgRemoved(true);
      setNeedsRetry(false);
      setGarmentForm(INITIAL_GARMENT_FORM);
      if (batchItems.length === 0 && typeof onSuccessNavigate === 'function') {
        onSuccessNavigate();
      }
    } catch (err) {
      Alert.alert('Kayıt Hatası', err.message);
    } finally {
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  // Toplu Yükleme Kuyruğu Görünümü
  if (batchItems.length > 0) {
    const cancelledCount = batchItems.filter((i) => i.step === 'cancelled').length;

    return (
      <ScrollView contentContainerStyle={styles.addScrollContent}>
        <View style={styles.batchHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.formTitle}>Toplu Yükleme Kuyruğu</Text>
            <Text style={styles.formSubtitle}>
              {completedCount} / {batchItems.length} işlendi
            </Text>
          </View>

          {isBatchProcessing ? (
            <TouchableOpacity style={styles.stopBatchBtn} onPress={stopBatch}>
              <Square size={14} color="#EF4444" fill="#EF4444" />
              <Text style={styles.stopBatchBtnText}>Durdur</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.clearBatchBtn} onPress={clearBatch}>
              <RotateCcw size={14} color="#68606B" />
              <Text style={styles.clearBatchBtnText}>Kapat</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Özet Paneli */}
        {batchSummary && (
          <View style={styles.batchSummaryCard}>
            <Text style={styles.batchSummaryTitle}>İşlem Tamamlandı</Text>
            <Text style={styles.batchSummaryDesc}>
              {batchSummary.saved} kaydedildi · {batchSummary.needsReview} elle düzenlenmeli ·{' '}
              {batchSummary.failed} başarısız
              {cancelledCount > 0
                ? ` · ${cancelledCount} durduruldu`
                : batchSummary.cancelled
                  ? ' (Durduruldu)'
                  : ''}
            </Text>
          </View>
        )}

        {/* Kuyruk Listesi */}
        <View style={styles.batchListContainer}>
          {batchItems.map((item, index) => {
            const isWorking =
              item.step === 'background' || item.step === 'analyzing' || item.step === 'uploading';

            return (
              <View key={index} style={styles.batchItemCard}>
                <Image
                  source={{ uri: item.result?.cleanUri || item.uri }}
                  style={styles.batchThumb}
                  resizeMode="contain"
                />

                <View style={styles.batchItemInfo}>
                  <Text style={styles.batchItemStepText}>{PIPELINE_STEPS[item.step] || item.step}</Text>
                  {item.step === 'failed' && (
                    <Text style={styles.batchErrorText} numberOfLines={2}>
                      {item.result?.error || 'Kayıt başarısız oldu.'}
                    </Text>
                  )}
                  {item.step === 'needs_review' && (
                    <Text style={styles.batchReviewHint}>
                      AI kıyafeti tanıyamadı, bilgileri elle girin.
                    </Text>
                  )}
                </View>

                {/* Sağ Durum / Eylem */}
                <View style={styles.batchActionCol}>
                  {item.step === 'queued' && (
                    <View style={styles.statusBadgeQueued}>
                      <Text style={styles.statusBadgeQueuedText}>Sırada</Text>
                    </View>
                  )}

                  {item.step === 'cancelled' && (
                    <View style={styles.statusBadgeCancelled}>
                      <Text style={styles.statusBadgeCancelledText}>Durduruldu</Text>
                    </View>
                  )}

                  {isWorking && (
                    <View style={styles.statusBadgeWorking}>
                      <ActivityIndicator size="small" color="#5B3169" />
                    </View>
                  )}

                  {item.step === 'saved' && (
                    <View style={styles.statusBadgeSaved}>
                      <CheckCircle2 size={20} color="#059669" />
                    </View>
                  )}

                  {item.step === 'needs_review' && (
                    <TouchableOpacity
                      style={styles.editReviewBtn}
                      onPress={() => handleEditNeedsReview(item, index)}
                    >
                      <Edit3 size={13} color="#D97706" />
                      <Text style={styles.editReviewBtnText}>Düzenle</Text>
                    </TouchableOpacity>
                  )}

                  {item.step === 'failed' && (
                    <View style={styles.statusBadgeFailed}>
                      <XCircle size={20} color="#DC2626" />
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        {/* Bitiş Aksiyon Butonları */}
        {!isBatchProcessing && (
          <View style={styles.batchBottomActions}>
            <TouchableOpacity
              style={styles.finishPrimaryBtn}
              onPress={() => {
                if (typeof clearBatch === 'function') clearBatch();
                if (typeof onSuccessNavigate === 'function') {
                  onSuccessNavigate();
                }
              }}
            >
              <Text style={styles.finishPrimaryBtnText}>Gardıroba Git</Text>
              <ArrowRight size={18} color="#FFFFFF" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.finishSecondaryBtn} onPress={clearBatch}>
              <Text style={styles.finishSecondaryBtnText}>Yeni Yükleme Yap</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.addScrollContent}>
      {/* Fotoğraf Butonları */}
      <View style={styles.imagePickerRow}>
        <TouchableOpacity
          style={styles.pickerActionBtn}
          onPress={() => pickImage(true)}
          disabled={isProcessing}
        >
          <Camera size={28} color="white" />
          <Text style={styles.pickerActionBtnText}>Fotoğraf çek</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.pickerActionBtn, styles.pickerActionBtnAlt]}
          onPress={() => pickImage(false)}
          disabled={isProcessing}
        >
          <Images size={28} color="black" />
          <Text style={[styles.pickerActionBtnText, { color: '#111012' }]}>Galeriden seç</Text>
        </TouchableOpacity>
      </View>

      {isSupabaseConfigured() && (
        <>
          {/* Toplu Yükleme Butonu */}
          <TouchableOpacity
            style={styles.batchPickerBtn}
            onPress={pickBatchImages}
            disabled={isProcessing}
          >
            <Layers size={18} color="#221C26" />
            <Text style={styles.batchPickerBtnText}>Toplu ekle · En fazla 10 fotoğraf</Text>
          </TouchableOpacity>
        </>
      )}
      {/* İşleniyor İlerleme Göstergesi */}
      {isProcessing && (
        <View style={styles.processingBanner}>
          <ActivityIndicator color="#221C26" />
          <Text style={styles.processingText}>{processingStatus}</Text>
        </View>
      )}

      {needsRetry && !isProcessing && (
        <TouchableOpacity style={styles.processingBanner} onPress={() => processNewGarment(pickedImage)}>
          <RotateCcw size={18} color="#221C26" />
          <Text style={styles.processingText}>AI kıyafeti tanıyamadı. Yeniden dene ya da elle doldur.</Text>
        </TouchableOpacity>
      )}

      {/* Önizleme Alanı */}
      {(processedImage || pickedImage) && (
        <View style={styles.previewContainer}>
          {isBgRemoved ? (
            <Text style={styles.previewLabel}>{processedImage ? 'Arka plan silindi' : 'Fotoğrafın'}</Text>
          ) : (
            <Text style={styles.previewWarningLabel}>
              Arka plan silinemedi — orijinal fotoğraf kullanılacak
            </Text>
          )}
          <View style={styles.previewImageWrapper}>
            <Image
              source={{ uri: processedImage || pickedImage }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          </View>
        </View>
      )}

      {/* Ortak Kıyafet Formu */}
      <View style={styles.inputsSection}>
        <GarmentForm value={garmentForm} onChange={setGarmentForm} disabled={isTagging || (isProcessing && Boolean(processedImage))} />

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
  );
}

const styles = StyleSheet.create({
  addScrollContent: {
    padding: 16,
    paddingBottom: 50,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111012',
  },
  formSubtitle: {
    fontSize: 13,
    color: '#68606B',
    marginTop: 4,
    marginBottom: 16,
  },
  imagePickerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  pickerActionBtn: {
    gap: 6,
    flex: 1,
    backgroundColor: '#111012',
    paddingVertical: 15,
    borderRadius: 20,
    alignItems: 'center',
    marginRight: 6,
  },
  pickerActionBtnAlt: {
    backgroundColor: '#EDB9FA',
    marginRight: 0,
    marginLeft: 6,
  },
  pickerActionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  batchPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F9E9FD',
    borderWidth: 1,
    borderColor: '#EAC0F1',
    paddingVertical: 12,
    borderRadius: 20,
    marginBottom: 16,
    gap: 8,
  },
  batchPickerBtnText: {
    color: '#221C26',
    fontSize: 13,
    fontWeight: '700',
  },
  batchHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  stopBatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  stopBatchBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EF4444',
  },
  clearBatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3F1F4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  clearBatchBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#68606B',
  },
  batchSummaryCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 20,
    padding: 12,
    marginBottom: 16,
  },
  batchSummaryTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#15803D',
    marginBottom: 2,
  },
  batchSummaryDesc: {
    fontSize: 12,
    color: '#166534',
  },
  batchListContainer: {
    gap: 10,
    marginBottom: 20,
  },
  batchItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 10,
    borderWidth: 1,
    borderColor: '#ECE8ED',
    gap: 6,
  },
  batchThumb: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#F1F0F1',
    borderWidth: 1,
    borderColor: '#ECE8ED',
  },
  batchItemInfo: {
    flex: 1,
  },
  batchItemStepText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#211C24',
  },
  batchErrorText: {
    fontSize: 11,
    color: '#DC2626',
    marginTop: 2,
  },
  batchReviewHint: {
    fontSize: 11,
    color: '#D97706',
    marginTop: 2,
  },
  batchActionCol: {
    alignItems: 'flex-end',
  },
  statusBadgeQueued: {
    backgroundColor: '#F3F1F4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusBadgeQueuedText: {
    fontSize: 11,
    color: '#766F79',
    fontWeight: '600',
  },
  statusBadgeCancelled: {
    backgroundColor: '#F3F1F4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusBadgeCancelledText: {
    fontSize: 11,
    color: '#68606B',
    fontWeight: '600',
  },
  statusBadgeWorking: {
    padding: 4,
  },
  statusBadgeSaved: {
    padding: 2,
  },
  statusBadgeFailed: {
    padding: 2,
  },
  editReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE047',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  editReviewBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  batchBottomActions: {
    gap: 10,
    marginTop: 10,
  },
  finishPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#221C26',
    paddingVertical: 14,
    borderRadius: 20,
  },
  finishPrimaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  finishSecondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9D3DB',
    paddingVertical: 12,
    borderRadius: 20,
  },
  finishSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#554D59',
  },
  processingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9E9FD',
    padding: 12,
    borderRadius: 17,
    marginBottom: 16,
  },
  processingText: {
    fontSize: 12,
    color: '#221C26',
    fontWeight: '600',
    marginLeft: 10,
  },
  previewContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ECE8ED',
    alignItems: 'center',
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#68606B',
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
    backgroundColor: '#F1F0F1',
    borderRadius: 20,
    padding: 8,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  inputsSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#ECE8ED',
  },
  saveGarmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111012',
    paddingVertical: 17,
    borderRadius: 20,
    marginTop: 20,
  },
  saveGarmentBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 6,
  },
});
