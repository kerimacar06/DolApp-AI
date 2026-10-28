import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Dimensions,
  RefreshControl,
} from 'react-native';
import {
  Sparkles,
  Shirt,
  RefreshCw,
  Sun,
  Wind,
  Droplets,
  Palette,
  ThumbsUp,
  ThumbsDown,
  Star,
  CalendarCheck,
  CalendarPlus,
  X,
  Plus,
} from 'lucide-react-native';

import { getPlanForDate } from '../services/supabase';
import PlanOutfitModal from '../components/PlanOutfitModal';
import ColorDot from '../components/ColorDot';

const { width } = Dimensions.get('window');

const todayLocal = () => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
};

export default function OutfitScreen({
  weather,
  loadingWeather,
  onRetryWeather,
  recommendedOutfit,
  loadingOutfit,
  clothes = [],
  actionLoading = false,
  isConfigured = true,
  savedOutfitId = null,
  outfitFeedback = null,
  isOutfitFavorite = false,
  wornToday = false,
  onGenerateOutfit,
  onFeedback,
  onToggleFavorite,
  onToggleWornToday,
  onOpenItemPicker,
  onOpenAddPicker,
  onRemoveItem,
  onNavigateToAdd,
  ensureOutfitSaved,
  onLoadPlannedOutfit,
  explanationUpdating = false,
}) {
  const [planModalVisible, setPlanModalVisible] = useState(false);
  const [todayPlan, setTodayPlan] = useState(null);

  useEffect(() => {
    let isMounted = true;
    getPlanForDate(todayLocal())
      .then((plan) => {
        if (isMounted) setTodayPlan(plan);
      })
      .catch((e) => console.warn('Bugünün planı alınamadı:', e));
    return () => {
      isMounted = false;
    };
  }, [savedOutfitId]);
  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={loadingWeather}
          onRefresh={onRetryWeather}
          colors={['#2563EB']}
          tintColor="#2563EB"
        />
      }
    >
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
            {weather.laterToday?.summary && (
              <View style={styles.laterTodayNotice}>
                <Text style={styles.laterTodayText}>
                  {weather.laterToday.rain ? '☔' : '🧥'} {weather.laterToday.summary}
                </Text>
              </View>
            )}
          </>
        ) : (
          <View style={styles.weatherErrorRow}>
            <Text style={styles.weatherErrorText}>Hava durumu alınamadı.</Text>
            <TouchableOpacity
              style={styles.weatherRetryBtn}
              onPress={onRetryWeather}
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
              onPress={onOpenAddPicker}
              disabled={loadingOutfit || actionLoading}
              accessibilityLabel="Kombine parça ekle"
            >
              <Plus size={18} color="#4F46E5" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={onGenerateOutfit}
            disabled={loadingOutfit || clothes.length === 0}
          >
            <RefreshCw size={16} color="#4F46E5" />
            <Text style={styles.refreshButtonText}>Yeniden Öner</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Bugün için planlanmış kombin ince şeridi */}
      {todayPlan && todayPlan.outfit_id !== savedOutfitId && (
        <View style={styles.plannedNoticeRow}>
          <View style={styles.plannedNoticeLeft}>
            <CalendarPlus size={16} color="#4F46E5" />
            <Text style={styles.plannedNoticeText} numberOfLines={1}>
              Bugün için planladığın bir kombin var ({todayPlan.outfits?.title || 'Kayıtlı Kombin'})
            </Text>
          </View>
          <TouchableOpacity
            style={styles.plannedShowBtn}
            onPress={() => {
              if (typeof onLoadPlannedOutfit === 'function') {
                onLoadPlannedOutfit(todayPlan);
              }
            }}
          >
            <Text style={styles.plannedShowBtnText}>Göster</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Kombin Kartı */}
      {loadingOutfit ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4F46E5" />
          <Text style={styles.loadingText}>Gemini AI gardırobunuzu ve hava durumunu eşleştiriyor...</Text>
        </View>
      ) : recommendedOutfit ? (
        <View style={styles.outfitContainer}>
          <Text style={[styles.outfitTitle, explanationUpdating && styles.dimmed]}>{recommendedOutfit.title}</Text>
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
                      onPress={() => onRemoveItem(index)}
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
                    onPress={() => onOpenItemPicker(index)}
                    disabled={actionLoading}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <RefreshCw size={14} color="#4F46E5" />
                  </TouchableOpacity>

                  <View style={styles.outfitItemBadge}>
                    <ColorDot
                      primaryHex={item.color_hex || '#6366F1'}
                      secondaryHex={item.secondary_color_hex}
                      size={8}
                      style={{ marginRight: 6 }}
                    />
                    <Text style={styles.outfitItemBadgeText} numberOfLines={1}>{item.subcategory || item.category}</Text>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Kombin Eylemleri: 1. Satır: Beğendim · Beğenmedim · Favori, 2. Satır: Bugün Giydim · Planla */}
          {isConfigured && (
            <View style={styles.outfitActionsWrapper}>
              <View style={styles.outfitActionsRow}>
                <TouchableOpacity
                  style={[
                    styles.actionButton,
                    outfitFeedback === 'liked' && styles.actionButtonActiveLike,
                  ]}
                  onPress={() => onFeedback('liked')}
                  disabled={actionLoading}
                >
                  <ThumbsUp
                    size={16}
                    color={outfitFeedback === 'liked' ? '#2563EB' : '#64748B'}
                    fill={outfitFeedback === 'liked' ? '#2563EB' : 'none'}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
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
                  onPress={() => onFeedback('disliked')}
                  disabled={actionLoading}
                >
                  <ThumbsDown
                    size={16}
                    color={outfitFeedback === 'disliked' ? '#EF4444' : '#64748B'}
                    fill={outfitFeedback === 'disliked' ? '#EF4444' : 'none'}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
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
                  onPress={onToggleFavorite}
                  disabled={actionLoading}
                >
                  <Star
                    size={16}
                    color={isOutfitFavorite ? '#EAB308' : '#64748B'}
                    fill={isOutfitFavorite ? '#EAB308' : 'none'}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={[
                      styles.actionButtonText,
                      isOutfitFavorite && styles.actionButtonTextActiveFav,
                    ]}
                  >
                    Favori
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.outfitActionsRow}>
                <TouchableOpacity
                  style={[
                    styles.actionButton,
                    wornToday && styles.actionButtonActiveWorn,
                  ]}
                  onPress={onToggleWornToday}
                  disabled={actionLoading}
                >
                  <CalendarCheck
                    size={16}
                    color={wornToday ? '#10B981' : '#64748B'}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={[
                      styles.actionButtonText,
                      wornToday && styles.actionButtonTextActiveWorn,
                    ]}
                  >
                    Bugün Giydim
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={() => setPlanModalVisible(true)}
                  disabled={actionLoading}
                >
                  <CalendarPlus size={16} color="#64748B" />
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.actionButtonText}>
                    Planla
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Stil ve İklim Nedenleri (AI Gerekçeleri) */}
          <View style={styles.reasoningCard}>
            <View style={styles.reasoningHeaderRow}>
              <Text style={styles.reasoningHeader}>Neden Bu Kombin?</Text>
              {explanationUpdating && (
                <View style={styles.updatingBadge}>
                  <ActivityIndicator size="small" color="#4F46E5" />
                  <Text style={styles.updatingBadgeText}>Yeni kombine göre güncelleniyor…</Text>
                </View>
              )}
            </View>

            <View style={explanationUpdating ? styles.dimmed : null}>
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
        </View>
      ) : (
        <View style={styles.emptyState}>
          <Shirt size={48} color="#94A3B8" />
          <Text style={styles.emptyStateTitle}>Henüz Kıyafet Eklenmedi</Text>
          <Text style={styles.emptyStateDesc}>Kombin önerisi alabilmek için gardırobunuza en az 2-3 parça kıyafet yükleyin.</Text>
          <TouchableOpacity style={styles.addPrimaryBtn} onPress={onNavigateToAdd}>
            <Text style={styles.addPrimaryBtnText}>+ Kıyafet Ekle</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Kombin Planlama Modalı */}
      <PlanOutfitModal
        visible={planModalVisible}
        onClose={() => setPlanModalVisible(false)}
        outfit={recommendedOutfit}
        clothes={clothes}
        ensureOutfitSaved={ensureOutfitSaved}
        coords={weather?.latitude != null ? { latitude: weather.latitude, longitude: weather.longitude } : null}
        onPlanSuccess={() => {
          getPlanForDate(todayLocal()).then(setTodayPlan).catch(() => {});
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 30,
  },
  plannedNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 8,
  },
  plannedNoticeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 6,
  },
  plannedNoticeText: {
    fontSize: 12,
    color: '#3730A3',
    fontWeight: '600',
    flexShrink: 1,
  },
  plannedShowBtn: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  plannedShowBtnText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: '700',
  },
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
  weatherCityText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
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
  laterTodayNotice: {
    marginTop: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  laterTodayText: {
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
    lineHeight: 16,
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
  outfitActionsWrapper: {
    marginTop: 14,
    marginBottom: 10,
    gap: 8,
  },
  outfitActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 4,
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
    flexShrink: 1, // büyük yazı tipinde ikonu kutudan itmesin, gerekirse küçülsün
    fontSize: 11.5,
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
  reasoningCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
  },
  reasoningHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  reasoningHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  updatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  updatingBadgeText: {
    fontSize: 11,
    color: '#4F46E5',
    fontWeight: '500',
  },
  dimmed: {
    opacity: 0.5,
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
});
