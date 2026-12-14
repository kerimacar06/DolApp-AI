import { useInitialLoad } from '../hooks/useInitialLoad';
import { garmentImage } from '../demo';
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { CalendarCheck, Star, Trash2, BarChart3, CalendarPlus } from 'lucide-react-native';
import {
  isSupabaseConfigured,
  getWearHistory,
  getFavoriteOutfits,
  getUpcomingPlans,
  unplanOutfit,
  updateOutfit,
  unmarkOutfitWorn,
  todayLocal,
} from '../services/supabase';
import StatsScreen from './StatsScreen';

export default function HistoryScreen({ clothes = [], onOutfitChanged, onReuse }) {
  const demo = !isSupabaseConfigured();
  const [subTab, setSubTab] = useState('wears'); // 'wears' | 'favorites' | 'plans' | 'stats'
  const [wearList, setWearList] = useState([]);
  const [favoriteList, setFavoriteList] = useState([]);
  const [planList, setPlanList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const toggleExpand = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const loadHistoryData = async (isPullToRefresh = false) => {
    if (isPullToRefresh) {
      setRefreshing(true);
    }
    try {
      const [wears, favorites, plans] = await Promise.all([
        getWearHistory(),
        getFavoriteOutfits(),
        getUpcomingPlans(),
      ]);
      setWearList(wears);
      setFavoriteList(favorites);
      setPlanList(plans);
    } catch (err) {
      console.warn('Geçmiş verileri yüklenirken hata:', err.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useInitialLoad(loadHistoryData);

  const handleDeletePlan = (plan) => {
    Alert.alert(
      'Planı Kaldır',
      `${formatTurkishDate(plan.planned_on)} tarihli kombin planı silinsin mi? Kombin gardırobunda ve kayıtlarında kalır.`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Kaldır',
          style: 'destructive',
          onPress: async () => {
            try {
              await unplanOutfit(plan.id);
              setPlanList((prev) => prev.filter((p) => p.id !== plan.id));
              if (typeof onOutfitChanged === 'function') {
                onOutfitChanged(plan.outfit_id);
              }
            } catch (err) {
              Alert.alert('Hata', 'Plan silinirken sorun oluştu: ' + err.message);
            }
          },
        },
      ],
    );
  };

  const handleRemoveFavorite = async (outfitId) => {
    try {
      await updateOutfit(outfitId, { is_favorite: false });
      setFavoriteList((prev) => prev.filter((o) => o.id !== outfitId));
      if (typeof onOutfitChanged === 'function') {
        onOutfitChanged(outfitId);
      }
    } catch (err) {
      Alert.alert('Hata', 'Favorilerden çıkarılırken sorun oluştu: ' + err.message);
    }
  };

  const handleDeleteWear = (wear) => {
    Alert.alert(
      'Kaydı Kaldır',
      `${formatTurkishDate(wear.worn_on)} tarihli giyim kaydı silinsin mi? Kombin favorilerindeyse orada kalır.`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Kaldır',
          style: 'destructive',
          onPress: async () => {
            try {
              await unmarkOutfitWorn(wear.outfit_id, wear.worn_on);
              setWearList((prev) => prev.filter((w) => w.id !== wear.id));
              if (typeof onOutfitChanged === 'function') {
                onOutfitChanged(wear.outfit_id);
              }
            } catch (err) {
              Alert.alert('Hata', 'Giyim kaydı silinirken sorun oluştu: ' + err.message);
            }
          },
        },
      ],
    );
  };

  const formatTurkishDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      // YYYY-MM-DD formatını yerel saat diliminde ayrıştır
      const parts = dateStr.split('T')[0].split('-');
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const d = new Date(year, month, day);
        return d.toLocaleDateString('tr-TR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          weekday: 'long',
        });
      }
      return new Date(dateStr).toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        weekday: 'long',
      });
    } catch {
      return dateStr;
    }
  };

  // item_ids listesini elimizdeki clothes verisi ile eşleştir
  const getItemsForIds = (itemIds = []) => {
    if (!Array.isArray(itemIds) || !Array.isArray(clothes)) return [];
    return itemIds.map((id) => clothes.find((c) => c.id === id)).filter(Boolean);
  };

  return (
    <View style={styles.container}>
      {/* Alt Sekme Başlıkları */}
      <View style={styles.tabHeader}>
        <TouchableOpacity
          style={[styles.tabButton, subTab === 'wears' && styles.tabButtonActive]}
          onPress={() => {
            setSubTab('wears');
            setExpandedId(null);
          }}
        >
          <CalendarCheck size={18} color={subTab === 'wears' ? '#221C26' : '#68606B'} />
          <Text
            style={[styles.tabButtonText, subTab === 'wears' && styles.tabButtonTextActive]}
            numberOfLines={1}
          >
            Giydiklerim
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, subTab === 'favorites' && styles.tabButtonActive]}
          onPress={() => {
            setSubTab('favorites');
            setExpandedId(null);
          }}
        >
          <Star size={18} color={subTab === 'favorites' ? '#EAB308' : '#68606B'} />
          <Text
            style={[styles.tabButtonText, subTab === 'favorites' && styles.tabButtonTextActive]}
            numberOfLines={1}
          >
            Favoriler
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, subTab === 'plans' && styles.tabButtonActive]}
          onPress={() => {
            setSubTab('plans');
            setExpandedId(null);
          }}
        >
          <CalendarPlus size={18} color={subTab === 'plans' ? '#221C26' : '#68606B'} />
          <Text
            style={[styles.tabButtonText, subTab === 'plans' && styles.tabButtonTextActive]}
            numberOfLines={1}
          >
            Planlarım
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, subTab === 'stats' && styles.tabButtonActive]}
          onPress={() => {
            setSubTab('stats');
            setExpandedId(null);
          }}
        >
          <BarChart3 size={18} color={subTab === 'stats' ? '#221C26' : '#68606B'} />
          <Text
            style={[styles.tabButtonText, subTab === 'stats' && styles.tabButtonTextActive]}
            numberOfLines={1}
          >
            İstatistik
          </Text>
        </TouchableOpacity>
      </View>

      {subTab === 'stats' ? (
        <StatsScreen clothes={clothes} />
      ) : loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#221C26" />
          <Text style={styles.loadingText}>Geçmiş yükleniyor...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadHistoryData(true)}
              colors={['#221C26']}
              tintColor="#221C26"
            />
          }
        >
          {subTab === 'wears' ? (
            wearList.length === 0 ? (
              <View style={styles.emptyContainer}>
                <CalendarCheck size={48} color="#D9D3DB" />
                <Text style={styles.emptyTitle}>Henüz giydiğin bir kombin yok.</Text>
                <Text style={styles.emptySubtitle}>
                  {'Günün kombinini giydiğinde “Bugün Giydim” butonuna basarak buraya kaydedebilirsin.'}
                </Text>
              </View>
            ) : (
              wearList.map((wear) => {
                const outfit = wear.outfits || {};
                const matchedClothes = getItemsForIds(outfit.item_ids);
                const isExpanded = expandedId === wear.id;

                return (
                  <View key={wear.id} style={styles.card}>
                    <View style={styles.wearHeaderRow}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={{ flex: 1 }}
                        onPress={() => toggleExpand(wear.id)}
                      >
                        <View style={styles.dateBadge}>
                          <Text style={styles.dateText}>{formatTurkishDate(wear.worn_on)}</Text>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDeleteWear(wear)}
                        style={styles.deleteWearBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Trash2 size={16} color="#766F79" />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity activeOpacity={0.8} onPress={() => toggleExpand(wear.id)}>
                      <Text style={styles.outfitTitle}>{outfit.title || 'Günün Kombini'}</Text>
                      {outfit.source === 'edited' && (
                        <View style={styles.sourceBadge}>
                          <Text style={styles.sourceBadgeText}>Düzenlendi</Text>
                        </View>
                      )}
                      {outfit.source === 'rules' && (
                        <View style={styles.sourceBadge}>
                          <Text style={styles.sourceBadgeText}>Basit öneri</Text>
                        </View>
                      )}
                      {outfit.reasoning ? (
                        <Text style={styles.outfitReasoning} numberOfLines={isExpanded ? undefined : 2}>
                          {outfit.reasoning}
                        </Text>
                      ) : null}

                      {isExpanded ? (
                        <>
                          {outfit.color_reasoning ? (
                            <View style={styles.expandedDetailSection}>
                              <Text style={styles.expandedDetailTitle}>Renk uyumu:</Text>
                              <Text style={styles.expandedDetailText}>{outfit.color_reasoning}</Text>
                            </View>
                          ) : null}
                          {outfit.styling_tips ? (
                            <View style={styles.expandedDetailSection}>
                              <Text style={styles.expandedDetailTitle}>İpucu:</Text>
                              <Text style={styles.expandedDetailText}>{outfit.styling_tips}</Text>
                            </View>
                          ) : null}
                          <Text style={styles.expandToggleText}>Daha az göster</Text>
                        </>
                      ) : (
                        <Text style={styles.expandToggleText}>Devamını gör</Text>
                      )}

                      {/* Kıyafet Küçük Görselleri */}
                      <View style={styles.itemsRow}>
                        {matchedClothes.map((cloth, idx) => (
                          <View key={cloth.id || idx} style={styles.thumbWrapper}>
                            <Image
                              source={garmentImage(cloth)}
                              style={styles.thumbImage}
                              resizeMode="contain"
                            />
                            <View
                              style={[styles.colorDot, { backgroundColor: cloth.color_hex || '#221C26' }]}
                            />
                          </View>
                        ))}
                      </View>
                    </TouchableOpacity>
                    {matchedClothes.length > 0 && (
                      <TouchableOpacity
                        style={{
                          alignItems: 'center',
                          padding: 13,
                          backgroundColor: '#F5DEFC',
                          borderRadius: 26,
                          marginTop: 12,
                        }}
                        onPress={() => onReuse(outfit)}
                      >
                        <Text style={{ fontWeight: '700' }}>Avatarımda dene</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })
            )
          ) : subTab === 'favorites' ? (
            favoriteList.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Star size={48} color="#D9D3DB" />
                <Text style={styles.emptyTitle}>Henüz favori kombinin yok.</Text>
                <Text style={styles.emptySubtitle}>
                  {'Kombin ekranında yer imine dokunarak favorilerine ekleyebilirsin.'}
                </Text>
              </View>
            ) : (
              favoriteList.map((fav) => {
                const matchedClothes = getItemsForIds(fav.item_ids);
                const isExpanded = expandedId === fav.id;

                return (
                  <View key={fav.id} style={styles.card}>
                    <View style={styles.favHeaderRow}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={{ flex: 1, marginRight: 8 }}
                        onPress={() => toggleExpand(fav.id)}
                      >
                        <Text style={styles.outfitTitle}>{fav.title || 'Favori Kombin'}</Text>
                        {fav.source === 'edited' && (
                          <View style={styles.sourceBadge}>
                            <Text style={styles.sourceBadgeText}>Düzenlendi</Text>
                          </View>
                        )}
                        {fav.source === 'rules' && (
                          <View style={styles.sourceBadge}>
                            <Text style={styles.sourceBadgeText}>Basit öneri</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleRemoveFavorite(fav.id)}
                        style={styles.starActiveBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Star size={20} color="#EAB308" fill="#EAB308" />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity activeOpacity={0.8} onPress={() => toggleExpand(fav.id)}>
                      {fav.reasoning ? (
                        <Text style={styles.outfitReasoning} numberOfLines={isExpanded ? undefined : 2}>
                          {fav.reasoning}
                        </Text>
                      ) : null}

                      {isExpanded ? (
                        <>
                          {fav.color_reasoning ? (
                            <View style={styles.expandedDetailSection}>
                              <Text style={styles.expandedDetailTitle}>Renk uyumu:</Text>
                              <Text style={styles.expandedDetailText}>{fav.color_reasoning}</Text>
                            </View>
                          ) : null}
                          {fav.styling_tips ? (
                            <View style={styles.expandedDetailSection}>
                              <Text style={styles.expandedDetailTitle}>İpucu:</Text>
                              <Text style={styles.expandedDetailText}>{fav.styling_tips}</Text>
                            </View>
                          ) : null}
                          <Text style={styles.expandToggleText}>Daha az göster</Text>
                        </>
                      ) : (
                        <Text style={styles.expandToggleText}>Devamını gör</Text>
                      )}

                      <View style={styles.itemsRow}>
                        {matchedClothes.map((cloth, idx) => (
                          <View key={cloth.id || idx} style={styles.thumbWrapper}>
                            <Image
                              source={garmentImage(cloth)}
                              style={styles.thumbImage}
                              resizeMode="contain"
                            />
                            <View
                              style={[styles.colorDot, { backgroundColor: cloth.color_hex || '#221C26' }]}
                            />
                          </View>
                        ))}
                      </View>
                    </TouchableOpacity>
                    {matchedClothes.length > 0 && (
                      <TouchableOpacity
                        style={{
                          alignItems: 'center',
                          padding: 13,
                          backgroundColor: '#F5DEFC',
                          borderRadius: 26,
                          marginTop: 12,
                        }}
                        onPress={() => onReuse(fav)}
                      >
                        <Text style={{ fontWeight: '700' }}>Avatarımda dene</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })
            )
          ) : planList.length === 0 ? (
            <View style={styles.emptyContainer}>
              <CalendarPlus size={48} color="#D9D3DB" />
              <Text style={styles.emptyTitle}>Henüz planlanmış bir kombin yok.</Text>
              <Text style={styles.emptySubtitle}>
                {demo
                  ? 'İleri tarihli planlar için bulut bağlantısı gerekir.'
                  : 'Günün Kombini ekranındaki “Planla” butonunu kullanarak önümüzdeki günlere kombin planlayabilirsin.'}
              </Text>
            </View>
          ) : (
            planList.map((plan) => {
              const outfit = plan.outfits || {};
              const matchedClothes = getItemsForIds(outfit.item_ids);
              const isExpanded = expandedId === plan.id;
              const isToday = plan.planned_on === (typeof todayLocal === 'function' ? todayLocal() : '');

              return (
                <View key={plan.id} style={styles.card}>
                  <View style={styles.wearHeaderRow}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={{ flex: 1 }}
                      onPress={() => toggleExpand(plan.id)}
                    >
                      <View style={styles.dateBadge}>
                        <Text style={styles.dateText}>{formatTurkishDate(plan.planned_on)}</Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDeletePlan(plan)}
                      style={styles.deleteWearBtn}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Trash2 size={16} color="#766F79" />
                    </TouchableOpacity>
                  </View>

                  {isToday && (
                    <View style={styles.todayPlanBadge}>
                      <CalendarPlus size={12} color="#422047" />
                      <Text style={styles.todayPlanBadgeText}>Bugün için planladığın kombin</Text>
                    </View>
                  )}

                  <TouchableOpacity activeOpacity={0.8} onPress={() => toggleExpand(plan.id)}>
                    <Text style={styles.outfitTitle}>{outfit.title || 'Planlanan Kombin'}</Text>
                    {outfit.source === 'edited' && (
                      <View style={styles.sourceBadge}>
                        <Text style={styles.sourceBadgeText}>Düzenlendi</Text>
                      </View>
                    )}
                    {outfit.source === 'rules' && (
                      <View style={styles.sourceBadge}>
                        <Text style={styles.sourceBadgeText}>Basit öneri</Text>
                      </View>
                    )}
                    {outfit.reasoning ? (
                      <Text style={styles.outfitReasoning} numberOfLines={isExpanded ? undefined : 2}>
                        {outfit.reasoning}
                      </Text>
                    ) : null}

                    {isExpanded ? (
                      <>
                        {outfit.color_reasoning ? (
                          <View style={styles.expandedDetailSection}>
                            <Text style={styles.expandedDetailTitle}>Renk uyumu:</Text>
                            <Text style={styles.expandedDetailText}>{outfit.color_reasoning}</Text>
                          </View>
                        ) : null}
                        {outfit.styling_tips ? (
                          <View style={styles.expandedDetailSection}>
                            <Text style={styles.expandedDetailTitle}>İpucu:</Text>
                            <Text style={styles.expandedDetailText}>{outfit.styling_tips}</Text>
                          </View>
                        ) : null}
                        <Text style={styles.expandToggleText}>Daha az göster</Text>
                      </>
                    ) : (
                      <Text style={styles.expandToggleText}>Devamını gör</Text>
                    )}

                    <View style={styles.itemsRow}>
                      {matchedClothes.map((cloth, idx) => (
                        <View key={cloth.id || idx} style={styles.thumbWrapper}>
                          <Image
                            source={garmentImage(cloth)}
                            style={styles.thumbImage}
                            resizeMode="contain"
                          />
                          <View
                            style={[styles.colorDot, { backgroundColor: cloth.color_hex || '#221C26' }]}
                          />
                        </View>
                      ))}
                    </View>
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F0F1',
  },
  tabHeader: {
    marginHorizontal: 12,
    borderRadius: 24,
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#ECE8ED',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 8,
    borderRadius: 17,
    backgroundColor: '#F3F1F4',
  },
  tabButtonActive: {
    backgroundColor: '#EDB9FA',
    borderWidth: 1,
    borderColor: '#EAC0F1',
  },
  tabButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#68606B',
  },
  tabButtonTextActive: {
    color: '#221C26',
    fontWeight: '700',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#68606B',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ECE8ED',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  wearHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  deleteWearBtn: {
    padding: 4,
  },
  dateBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F3F1F4',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#554D59',
  },
  outfitTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111012',
    marginBottom: 4,
    flex: 1,
  },
  favHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  starActiveBtn: {
    padding: 4,
  },
  outfitReasoning: {
    fontSize: 13,
    color: '#68606B',
    lineHeight: 18,
    marginBottom: 4,
  },
  expandToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B426F',
    marginTop: 2,
    marginBottom: 8,
  },
  expandedDetailSection: {
    marginTop: 6,
    marginBottom: 4,
  },
  expandedDetailTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#554D59',
    marginBottom: 2,
  },
  expandedDetailText: {
    fontSize: 13,
    color: '#68606B',
    lineHeight: 18,
  },
  itemsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  thumbWrapper: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: '#F1F0F1',
    borderWidth: 1,
    borderColor: '#ECE8ED',
    padding: 4,
    position: 'relative',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  colorDot: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#373039',
    marginTop: 16,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#766F79',
    textAlign: 'center',
    lineHeight: 19,
  },
  sourceBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F3F1F4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 6,
  },
  sourceBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#68606B',
  },
  todayPlanBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#F9E9FD',
    borderWidth: 1,
    borderColor: '#EAC0F1',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  todayPlanBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#422047',
  },
});
