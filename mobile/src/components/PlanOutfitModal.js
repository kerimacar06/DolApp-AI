import { garmentImage } from '../demo';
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
  Modal,
  Platform,
} from 'react-native';
import { X, Sparkles, Check } from 'lucide-react-native';
import { fetchDailyForecast, forecastDayToWeatherData } from '../services/weather';
import { planOutfit, getUpcomingPlans, saveOutfit, getPreferenceSignals } from '../services/supabase';
import { recommendOutfitWithGemini } from '../services/gemini';

const todayLocal = () => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
};

const formatDayLabel = (dateStr) => {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return d.toLocaleDateString('tr-TR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return dateStr;
  }
};

export default function PlanOutfitModal({
  visible,
  onClose,
  outfit,
  clothes = [],
  ensureOutfitSaved,
  onPlanSuccess,
  coords = null, // { latitude, longitude } — yoksa servis varsayılan konumu kullanır
}) {
  const [days, setDays] = useState([]);
  const [existingPlans, setExistingPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [planningDate, setPlanningDate] = useState(null);

  // Belirli bir gün için AI önerisi önizleme durumu
  const [previewDay, setPreviewDay] = useState(null);
  const [previewOutfit, setPreviewOutfit] = useState(null);
  const [generatingForDay, setGeneratingForDay] = useState(null);

  const latitude = coords?.latitude;
  const longitude = coords?.longitude;
  useEffect(() => {
    if (!visible) return;
    let active = true;
    async function loadForecastAndPlans() {
      try {
        const today = todayLocal();
        const [forecastDays, upcoming] = await Promise.all([
          latitude != null ? fetchDailyForecast(latitude, longitude) : fetchDailyForecast(),
          getUpcomingPlans(),
        ]);
        const futureDays = (forecastDays || []).filter((d) => d.date > today);
        if (!active) return;
        setDays(futureDays);
        setExistingPlans(upcoming || []);
      } catch (err) {
        console.warn('Tahmin veya planlar yüklenirken hata:', err.message || err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadForecastAndPlans();
    return () => {
      active = false;
    };
  }, [visible, latitude, longitude]);

  // Mevcut kombini seçilen güne planla
  const handlePlanCurrentOutfit = async (day) => {
    const existing = existingPlans.find((p) => p.planned_on === day.date);
    if (existing) {
      Alert.alert(
        'Plan Değiştirilsin mi?',
        `${formatDayLabel(day.date)} gününe ait mevcut planın değişecek. Devam etmek istiyor musun?`,
        [
          { text: 'Vazgeç', style: 'cancel' },
          {
            text: 'Değiştir',
            onPress: () => executePlan(day.date),
          },
        ],
      );
    } else {
      await executePlan(day.date);
    }
  };

  const executePlan = async (dateStr) => {
    setPlanningDate(dateStr);
    try {
      const outfitId = await ensureOutfitSaved();
      if (!outfitId) {
        throw new Error('Kombin kaydedilemedi');
      }
      await planOutfit(outfitId, dateStr);
      Alert.alert('Planlandı', `${formatDayLabel(dateStr)} için kombinin başarıyla planlandı! 📅`);
      if (typeof onPlanSuccess === 'function') {
        onPlanSuccess();
      }
      onClose();
    } catch (err) {
      Alert.alert('Hata', 'Kombin planlanamadı: ' + (err.message || err));
    } finally {
      setPlanningDate(null);
    }
  };

  // O günün havasına göre özel öneri üret
  const handleGenerateForDay = async (day) => {
    if (clothes.length === 0) {
      Alert.alert('Gardırop Boş', 'Öneri alabilmek için gardırobunda kıyafet olmalıdır.');
      return;
    }
    setGeneratingForDay(day.date);
    try {
      let preferences = null;
      try {
        preferences = await getPreferenceSignals();
      } catch {}

      const weatherForDay = forecastDayToWeatherData(day);
      const generated = await recommendOutfitWithGemini(clothes, weatherForDay, preferences);
      setPreviewDay(day);
      setPreviewOutfit(generated);
    } catch (err) {
      Alert.alert('Hata', 'Öneri oluşturulamadı: ' + (err.message || err));
    } finally {
      setGeneratingForDay(null);
    }
  };

  // Önizlenen özel öneriyi o güne planla
  // Önizlenen kombini planlarken de o günün eski planı varsa onay iste (mevcut kombini planlamakla aynı kural)
  const handlePlanPreviewOutfit = () => {
    if (!previewDay || !previewOutfit) return;
    const existing = existingPlans.find((p) => p.planned_on === previewDay.date);
    if (!existing) {
      executePreviewPlan();
      return;
    }
    Alert.alert(
      'Plan Değiştirilsin mi?',
      `${formatDayLabel(previewDay.date)} gününe ait mevcut planın değişecek. Devam etmek istiyor musun?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Değiştir', onPress: () => executePreviewPlan() },
      ],
    );
  };

  const executePreviewPlan = async () => {
    setPlanningDate(previewDay.date);
    try {
      const weatherForDay = forecastDayToWeatherData(previewDay);
      const saved = await saveOutfit(previewOutfit, weatherForDay);
      if (!saved || !saved.id) {
        throw new Error('Kombin kaydedilemedi');
      }
      await planOutfit(saved.id, previewDay.date);
      Alert.alert(
        'Planlandı',
        `${formatDayLabel(previewDay.date)} için yeni kombin başarıyla planlandı! 🎉`,
      );
      if (typeof onPlanSuccess === 'function') {
        onPlanSuccess();
      }
      onClose();
    } catch (err) {
      Alert.alert('Hata', 'Kombin planlanamadı: ' + (err.message || err));
    } finally {
      setPlanningDate(null);
    }
  };

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>Kombin Planla</Text>
              <Text style={styles.modalSubtitle}>Gelecek 7 gün için hava tahminine göre plan yap</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.modalCloseBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={20} color="#68606B" />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#221C26" />
              <Text style={styles.loadingText}>7 günlük hava durumu alınıyor...</Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* O güne özel üretilen önizleme varsa göster */}
              {previewOutfit && previewDay && (
                <View style={styles.previewBox}>
                  <View style={styles.previewHeader}>
                    <Text style={styles.previewDateTitle}>
                      {formatDayLabel(previewDay.date)} için AI Önerisi:
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        setPreviewOutfit(null);
                        setPreviewDay(null);
                      }}
                    >
                      <X size={16} color="#68606B" />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.previewOutfitTitle}>{previewOutfit.title}</Text>

                  {/* Küçük parça kolajı */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.previewItemsScroll}
                  >
                    {previewOutfit.selectedItems.map((item, idx) => (
                      <View key={item.id || idx} style={styles.previewItemCard}>
                        <Image
                          source={garmentImage(item)}
                          style={styles.previewItemImage}
                          resizeMode="contain"
                        />
                        <Text style={styles.previewItemText} numberOfLines={1}>
                          {item.subcategory || item.category}
                        </Text>
                      </View>
                    ))}
                  </ScrollView>

                  <TouchableOpacity
                    style={styles.planPreviewBtn}
                    onPress={handlePlanPreviewOutfit}
                    disabled={Boolean(planningDate)}
                  >
                    {planningDate === previewDay.date ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Check size={16} color="#FFFFFF" />
                        <Text style={styles.planPreviewBtnText}>Bu Kombini Planla</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}

              {/* Günler Listesi */}
              {days.map((day) => {
                const existing = existingPlans.find((p) => p.planned_on === day.date);
                const isPlanningThis = planningDate === day.date;
                const isGeneratingThis = generatingForDay === day.date;

                return (
                  <View key={day.date} style={styles.dayCard}>
                    <View style={styles.dayInfoCol}>
                      <View style={styles.dayTopRow}>
                        <Text style={styles.dayLabel}>{formatDayLabel(day.date)}</Text>
                        <Text style={styles.weatherSummary}>
                          {day.icon} {day.tempMin}–{day.tempMax}°C
                        </Text>
                      </View>
                      <Text style={styles.weatherConditionText} numberOfLines={1}>
                        {day.label}
                      </Text>
                      {existing && (
                        <View style={styles.existingBadge}>
                          <Text style={styles.existingBadgeText} numberOfLines={1}>
                            Planlı: {existing.outfits?.title || 'Kayıtlı Kombin'}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.dayActionsCol}>
                      <TouchableOpacity
                        style={styles.planCurrentBtn}
                        onPress={() => handlePlanCurrentOutfit(day)}
                        disabled={isPlanningThis || isGeneratingThis}
                      >
                        {isPlanningThis ? (
                          <ActivityIndicator size="small" color="#221C26" />
                        ) : (
                          <Text style={styles.planCurrentBtnText}>
                            {existing ? 'Değiştir' : 'Günün Kombinini Planla'}
                          </Text>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.suggestBtn}
                        onPress={() => handleGenerateForDay(day)}
                        disabled={isPlanningThis || isGeneratingThis}
                      >
                        {isGeneratingThis ? (
                          <ActivityIndicator size="small" color="#6B426F" />
                        ) : (
                          <>
                            <Sparkles size={12} color="#221C26" />
                            <Text style={styles.suggestBtnText}>Bu gün için öner</Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <Text style={styles.quotaNotice}>AI isteği kullanır</Text>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F1F4',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111012',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#68606B',
    marginTop: 2,
  },
  modalCloseBtn: {
    padding: 4,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: '#68606B',
  },
  scrollContent: {
    paddingBottom: 20,
  },
  dayCard: {
    backgroundColor: '#F1F0F1',
    borderRadius: 24,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#ECE8ED',
  },
  dayInfoCol: {
    marginBottom: 8,
  },
  dayTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  dayLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111012',
  },
  weatherSummary: {
    fontSize: 13,
    fontWeight: '600',
    color: '#373039',
  },
  weatherConditionText: {
    fontSize: 12,
    color: '#68606B',
  },
  existingBadge: {
    backgroundColor: '#F9E9FD',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  existingBadgeText: {
    fontSize: 11,
    color: '#221C26',
    fontWeight: '600',
  },
  dayActionsCol: {
    borderTopWidth: 1,
    borderTopColor: '#EEF2F6',
    paddingTop: 8,
    gap: 6,
  },
  planCurrentBtn: {
    backgroundColor: '#F9E9FD',
    borderRadius: 14,
    paddingVertical: 8,
    alignItems: 'center',
  },
  planCurrentBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#221C26',
  },
  suggestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9D3DB',
    borderRadius: 14,
    paddingVertical: 7,
  },
  suggestBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#373039',
  },
  quotaNotice: {
    fontSize: 10,
    color: '#766F79',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  previewBox: {
    backgroundColor: '#F9E9FD',
    borderRadius: 24,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#EAC0F1',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewDateTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#422047',
  },
  previewOutfitTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#201624',
    marginTop: 4,
    marginBottom: 8,
  },
  previewItemsScroll: {
    marginVertical: 4,
  },
  previewItemCard: {
    width: 68,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 6,
    marginRight: 8,
    alignItems: 'center',
  },
  previewItemImage: {
    width: 50,
    height: 50,
  },
  previewItemText: {
    fontSize: 10,
    color: '#373039',
    marginTop: 2,
  },
  planPreviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#10B981',
    paddingVertical: 9,
    borderRadius: 14,
    marginTop: 10,
  },
  planPreviewBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
