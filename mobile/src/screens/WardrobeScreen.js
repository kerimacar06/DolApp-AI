import React, { useState } from 'react';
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
  TextInput,
} from 'react-native';
import { Trash2, Shirt, WifiOff, Search, X, RotateCcw } from 'lucide-react-native';
import { CATEGORIES, PATTERN_LABELS } from '../theme';
import EditGarmentModal from '../components/EditGarmentModal';
import ColorDot from '../components/ColorDot';
import { SEASON_OPTIONS, STYLE_OPTIONS } from '../components/GarmentForm';
import { getSeasons, getStyles } from '../services/garmentTags';

const { width } = Dimensions.get('window');

const formatSavedAt = (isoString) => {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day}.${month} ${hours}:${minutes}`;
  } catch (e) {
    return '';
  }
};

export default function WardrobeScreen({
  clothes = [],
  loadingClothes = false,
  refreshing = false,
  isOffline = false,
  savedAt = null,
  selectedCategory = 'all',
  onSelectCategory,
  onDeleteCloth,
  onUpdateCloth,
  onRefresh,
  onNavigateToAdd,
}) {
  const [editingCloth, setEditingCloth] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState('all');
  const [selectedStyle, setSelectedStyle] = useState('all');

  // Filtreler (Kategori VE Mevsim VE Tarz VE Arama)
  const filteredClothes = clothes.filter((c) => {
    if (selectedCategory !== 'all' && c.category !== selectedCategory) {
      return false;
    }
    if (selectedSeason !== 'all' && !getSeasons(c).includes(selectedSeason)) {
      return false;
    }
    if (selectedStyle !== 'all' && !getStyles(c).includes(selectedStyle)) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
      const sub = (c.subcategory || '').toLocaleLowerCase('tr-TR');
      const color = (c.primary_color || '').toLocaleLowerCase('tr-TR');
      const secColor = (c.secondary_color || '').toLocaleLowerCase('tr-TR');
      const patternLabel = (PATTERN_LABELS[c.pattern] || '').toLocaleLowerCase('tr-TR');
      if (
        !sub.includes(q) &&
        !color.includes(q) &&
        !secColor.includes(q) &&
        !patternLabel.includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedSeason !== 'all' ||
    selectedStyle !== 'all' ||
    selectedCategory !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSeason('all');
    setSelectedStyle('all');
    onSelectCategory('all');
  };

  return (
    <View style={styles.wardrobeContainer}>
      {/* Çevrimdışı Sarı Bilgi Şeridi */}
      {isOffline && (
        <View style={styles.offlineBanner}>
          <WifiOff size={14} color="#B45309" />
          <Text style={styles.offlineBannerText}>
            İnternet yok — son kaydedilen gardırop gösteriliyor ({formatSavedAt(savedAt)})
          </Text>
        </View>
      )}

      {/* Arama Kutusu (Kategori şeridinin üstünde) */}
      <View style={styles.searchBarContainer}>
        <View style={styles.searchBox}>
          <Search size={16} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Kıyafet veya renk ara..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={16} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Kategori Filtre Butonları */}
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
              onPress={() => onSelectCategory(cat.id)}
            >
              <Text style={[styles.categoryPillText, selectedCategory === cat.id && styles.categoryPillTextActive]}>
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Mevsim ve Tarz Alt Filtre Satırları */}
      <View style={styles.subFilterBar}>
        {/* Mevsim Filtreleri */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={styles.subFilterScroll}
        >
          <Text style={styles.subFilterLabel}>Mevsim:</Text>
          <TouchableOpacity
            style={[styles.subFilterPill, selectedSeason === 'all' && styles.subFilterPillActive]}
            onPress={() => setSelectedSeason('all')}
          >
            <Text style={[styles.subFilterPillText, selectedSeason === 'all' && styles.subFilterPillTextActive]}>
              Tümü
            </Text>
          </TouchableOpacity>
          {SEASON_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.id}
              style={[styles.subFilterPill, selectedSeason === opt.id && styles.subFilterPillActive]}
              onPress={() => setSelectedSeason(opt.id)}
            >
              <Text style={[styles.subFilterPillText, selectedSeason === opt.id && styles.subFilterPillTextActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Tarz Filtreleri */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={styles.subFilterScroll}
        >
          <Text style={styles.subFilterLabel}>Tarz:</Text>
          <TouchableOpacity
            style={[styles.subFilterPill, selectedStyle === 'all' && styles.subFilterPillActive]}
            onPress={() => setSelectedStyle('all')}
          >
            <Text style={[styles.subFilterPillText, selectedStyle === 'all' && styles.subFilterPillTextActive]}>
              Tümü
            </Text>
          </TouchableOpacity>
          {STYLE_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.id}
              style={[styles.subFilterPill, selectedStyle === opt.id && styles.subFilterPillActive]}
              onPress={() => setSelectedStyle(opt.id)}
            >
              <Text style={[styles.subFilterPillText, selectedStyle === opt.id && styles.subFilterPillTextActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={styles.wardrobeInfoRow}>
        <Text style={styles.wardrobeCountText}>Toplam {filteredClothes.length} parça</Text>
        {hasActiveFilters && (
          <TouchableOpacity style={styles.clearFiltersInline} onPress={resetFilters}>
            <RotateCcw size={12} color="#4F46E5" />
            <Text style={styles.clearFiltersInlineText}>Filtreleri Temizle</Text>
          </TouchableOpacity>
        )}
      </View>

      {loadingClothes && !refreshing ? (
        <ActivityIndicator size="large" color="#4F46E5" style={{ marginTop: 40 }} />
      ) : filteredClothes.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyScroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => onRefresh && onRefresh(true)}
              colors={['#4F46E5']}
              tintColor="#4F46E5"
            />
          }
        >
          <View style={styles.emptyState}>
            {hasActiveFilters ? (
              <>
                <Search size={40} color="#CBD5E1" />
                <Text style={styles.emptyStateTitle}>Aramana uyan kıyafet yok</Text>
                <TouchableOpacity style={styles.resetFilterBtn} onPress={resetFilters}>
                  <RotateCcw size={14} color="#4F46E5" />
                  <Text style={styles.resetFilterBtnText}>Filtreleri Temizle</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Shirt size={40} color="#CBD5E1" />
                <Text style={styles.emptyStateTitle}>Bu kategoride kıyafet yok</Text>
                <TouchableOpacity style={styles.addSmallBtn} onPress={onNavigateToAdd}>
                  <Text style={styles.addSmallBtnText}>Yeni Ekle</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={styles.wardrobeGrid}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => onRefresh && onRefresh(true)}
              colors={['#4F46E5']}
              tintColor="#4F46E5"
            />
          }
        >
          {filteredClothes.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.clothCard}
              activeOpacity={0.85}
              onPress={() => setEditingCloth(item)}
            >
              <View style={styles.clothImageContainer}>
                <Image source={{ uri: item.thumb_url || item.image_url }} style={styles.clothImage} resizeMode="contain" />
                {item.pattern && item.pattern !== 'solid' && PATTERN_LABELS[item.pattern] && (
                  <View style={styles.patternBadge}>
                    <Text style={styles.patternBadgeText} numberOfLines={1}>
                      {PATTERN_LABELS[item.pattern]}
                    </Text>
                  </View>
                )}
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => onDeleteCloth(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Trash2 size={16} color="#EF4444" />
                </TouchableOpacity>
              </View>
              <View style={styles.clothDetails}>
                <Text style={styles.clothSubcategory} numberOfLines={1}>{item.subcategory || item.category}</Text>
                <View style={styles.colorRow}>
                  <ColorDot
                    primaryHex={item.color_hex}
                    secondaryHex={item.secondary_color_hex}
                    size={10}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={styles.colorName} numberOfLines={1}>
                    {item.secondary_color
                      ? `${item.primary_color || 'Renk'} / ${item.secondary_color}`
                      : (item.primary_color || 'Renk')}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Kıyafet Düzenleme Penceresi */}
      <EditGarmentModal
        visible={Boolean(editingCloth)}
        cloth={editingCloth}
        onClose={() => setEditingCloth(null)}
        onSave={(updated) => {
          if (typeof onUpdateCloth === 'function') {
            onUpdateCloth(updated);
          }
          setEditingCloth(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wardrobeContainer: {
    flex: 1,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF3C7',
    paddingVertical: 8,
    paddingHorizontal: 16,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  offlineBannerText: {
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
  },
  searchBarContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 38,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  categoryBar: {
    backgroundColor: '#FFFFFF',
  },
  categoryScrollContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: 'center',
  },
  categoryPill: {
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    marginRight: 6,
  },
  categoryPillActive: {
    backgroundColor: '#4F46E5',
  },
  categoryPillText: {
    fontSize: 12,
    lineHeight: 16,
    color: '#475569',
    fontWeight: '500',
  },
  categoryPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  subFilterBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 6,
  },
  subFilterScroll: {
    paddingHorizontal: 16,
    paddingVertical: 3,
    alignItems: 'center',
  },
  subFilterLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginRight: 6,
  },
  subFilterPill: {
    justifyContent: 'center',
    minHeight: 24,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginRight: 5,
  },
  subFilterPillActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#6366F1',
  },
  subFilterPillText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  subFilterPillTextActive: {
    color: '#4F46E5',
    fontWeight: '700',
  },
  wardrobeInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  wardrobeCountText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  clearFiltersInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  clearFiltersInlineText: {
    fontSize: 11,
    color: '#4F46E5',
    fontWeight: '600',
  },
  emptyScroll: {
    flexGrow: 1,
    padding: 16,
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
    zIndex: 5,
  },
  patternBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    zIndex: 4,
  },
  patternBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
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
  resetFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  resetFilterBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4F46E5',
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
});
