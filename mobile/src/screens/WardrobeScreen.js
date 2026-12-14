import { garmentImage } from '../demo';
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  RefreshControl,
  TextInput,
} from 'react-native';
import { Round, display } from '../components/StyleKit';
import {
  SlidersHorizontal,
  ArrowLeft,
  Trash2,
  Shirt,
  WifiOff,
  Search,
  X,
  RotateCcw,
} from 'lucide-react-native';
import { PATTERN_LABELS } from '../theme';
import { WARDROBE_GROUPS, groupOf, typeOf, typesIn } from '../services/garmentTypes';
import EditGarmentModal from '../components/EditGarmentModal';
import ColorDot from '../components/ColorDot';
import { SEASON_OPTIONS, STYLE_OPTIONS } from '../components/GarmentForm';
import { getSeasons, getStyles } from '../services/garmentTags';

const formatSavedAt = (isoString) => {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day}.${month} ${hours}:${minutes}`;
  } catch {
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
  onUpdateCloth,onTry,
  onRefresh,
  onNavigateToAdd,
}) {
  const [editingCloth, setEditingCloth] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState('all');
  const [selectedStyle, setSelectedStyle] = useState('all');
  const [selectedType, setSelectedType] = useState('all');

  const [filters, setFilters] = useState(false);
  const [browse, setBrowse] = useState(false);
  const [gridHeight, setGridHeight] = useState(430);

  const types = typesIn(clothes, selectedCategory);
  // Seçili türün son parçası silinirse boş ekranda kalmamak için "Tümü"ne dönülür.
  const type = types.includes(selectedType) ? selectedType : 'all';
  const selectGroup = (id) => {
    setSelectedType('all');
    onSelectCategory(id);
  };

  // Filtreler (Kategori VE Mevsim VE Tarz VE Arama)
  const filteredClothes = clothes.filter((c) => {
    if (selectedCategory !== 'all' && groupOf(c) !== selectedCategory) {
      return false;
    }
    if (type !== 'all' && typeOf(c) !== type) {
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
      if (!sub.includes(q) && !color.includes(q) && !secColor.includes(q) && !patternLabel.includes(q)) {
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

  const home = !browse && !filters && !hasActiveFilters;
  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSeason('all');
    setSelectedStyle('all');
    selectGroup('all');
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

      {home && (
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
          Stilini oluştur
        </Text>
      )}
      <View style={styles.searchBarContainer}>
        {!home && (
          <Round
            icon={ArrowLeft}
            label="Kategorilere dön"
            onPress={() => {
              resetFilters();
              setBrowse(false);
              setFilters(false);
            }}
          />
        )}
        <View style={styles.searchBox}>
          <Search size={20} color="#151515" />
          <TextInput
            style={styles.searchInput}
            placeholder="Kıyafet veya renk ara"
            placeholderTextColor="#766F79"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={16} color="#766F79" />
            </TouchableOpacity>
          )}
        </View>
        <Round
          icon={SlidersHorizontal}
          label="Filtreler"
          active={filters}
          onPress={() => {
            setBrowse(true);
            setFilters(!filters);
          }}
        />
      </View>
      {home ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          onLayout={event => setGridHeight(event.nativeEvent.layout.height)}
          contentContainerStyle={styles.collections}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => onRefresh(true)} />}
        >
          {WARDROBE_GROUPS.map((group) => {
            const matches = clothes.filter((c) => groupOf(c) === group.id);
            const cover = matches.find((c) => c.id === group.cover) || matches[0];
            return (
              <TouchableOpacity
                key={group.id}
                accessibilityRole="button"
                style={[styles.collection, { height: Math.max(160, Math.min(320, (gridHeight - 18) / 2)) }]}
                onPress={() => {
                  setBrowse(true);
                  selectGroup(group.id);
                }}
              >
                {cover ? (
                  <Image source={garmentImage(cover)} style={styles.cover} resizeMode="contain" />
                ) : (
                  <View style={[styles.cover, { justifyContent: 'center', alignItems: 'center' }]}>
                    <Shirt size={52} color="#C6BBC9" />
                  </View>
                )}
                <View style={styles.caption}>
                  <Text style={{ fontWeight: '800', fontSize: 16 }}>{group.label}</Text>
                  <Text style={styles.hint} numberOfLines={1} adjustsFontSizeToFit>
                    {group.hint}
                  </Text>
                  <Text style={styles.hint}>{matches.length} parça</Text>
                </View>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity style={styles.all} onPress={() => setBrowse(true)}>
            <Text style={{ fontWeight: '700' }}>Tüm gardırop ({clothes.length})</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        <>
          {filters && (
            <>
              {/* Kategori Filtre Butonları */}
              <View style={styles.categoryBar}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0 }}
                  contentContainerStyle={styles.categoryScrollContent}
                >
                  {[{ id: 'all', label: 'Tümü' }, ...WARDROBE_GROUPS].map((cat) => (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.categoryPill,
                        selectedCategory === cat.id && styles.categoryPillActive,
                      ]}
                      onPress={() => selectGroup(cat.id)}
                    >
                      <Text
                        style={[
                          styles.categoryPillText,
                          selectedCategory === cat.id && styles.categoryPillTextActive,
                        ]}
                      >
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
                    style={[
                      styles.subFilterPill,
                      selectedSeason === 'all' && styles.subFilterPillActive,
                    ]}
                    onPress={() => setSelectedSeason('all')}
                  >
                    <Text
                      style={[
                        styles.subFilterPillText,
                        selectedSeason === 'all' && styles.subFilterPillTextActive,
                      ]}
                    >
                      Tümü
                    </Text>
                  </TouchableOpacity>
                  {SEASON_OPTIONS.map((opt) => (
                    <TouchableOpacity
                      key={opt.id}
                      style={[
                        styles.subFilterPill,
                        selectedSeason === opt.id && styles.subFilterPillActive,
                      ]}
                      onPress={() => setSelectedSeason(opt.id)}
                    >
                      <Text
                        style={[
                          styles.subFilterPillText,
                          selectedSeason === opt.id && styles.subFilterPillTextActive,
                        ]}
                      >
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
                    <Text
                      style={[
                        styles.subFilterPillText,
                        selectedStyle === 'all' && styles.subFilterPillTextActive,
                      ]}
                    >
                      Tümü
                    </Text>
                  </TouchableOpacity>
                  {STYLE_OPTIONS.map((opt) => (
                    <TouchableOpacity
                      key={opt.id}
                      style={[
                        styles.subFilterPill,
                        selectedStyle === opt.id && styles.subFilterPillActive,
                      ]}
                      onPress={() => setSelectedStyle(opt.id)}
                    >
                      <Text
                        style={[
                          styles.subFilterPillText,
                          selectedStyle === opt.id && styles.subFilterPillTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            </>
          )}
          {types.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, marginVertical: 8 }}
              contentContainerStyle={styles.categoryScrollContent}
            >
              {['all', ...types].map((t) => (
                <TouchableOpacity
                  key={t}
                  accessibilityRole="button"
                  accessibilityState={{ selected: type === t }}
                  style={[styles.categoryPill, type === t && styles.categoryPillActive]}
                  onPress={() => setSelectedType(t)}
                >
                  <Text style={[styles.categoryPillText, type === t && styles.categoryPillTextActive]}>
                    {t === 'all' ? 'Tümü' : t}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
          <View style={styles.wardrobeInfoRow}>
            <Text style={styles.wardrobeCountText}>
              {WARDROBE_GROUPS.find((g) => g.id === selectedCategory)?.label || 'Gardırop'}{' '}
              · {filteredClothes.length} parça
            </Text>
            {hasActiveFilters && (
              <TouchableOpacity style={styles.clearFiltersInline} onPress={resetFilters}>
                <RotateCcw size={12} color="#221C26" />
                <Text style={styles.clearFiltersInlineText}>Filtreleri Temizle</Text>
              </TouchableOpacity>
            )}
          </View>

          {loadingClothes && !refreshing ? (
            <ActivityIndicator size="large" color="#221C26" style={{ marginTop: 40 }} />
          ) : filteredClothes.length === 0 ? (
            <ScrollView
              contentContainerStyle={styles.emptyScroll}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => onRefresh && onRefresh(true)}
                  colors={['#221C26']}
                  tintColor="#221C26"
                />
              }
            >
              <View style={styles.emptyState}>
                {hasActiveFilters ? (
                  <>
                    <Search size={40} color="#D9D3DB" />
                    <Text style={styles.emptyStateTitle}>Aramana uyan kıyafet yok</Text>
                    <TouchableOpacity style={styles.resetFilterBtn} onPress={resetFilters}>
                      <RotateCcw size={14} color="#221C26" />
                      <Text style={styles.resetFilterBtnText}>Filtreleri Temizle</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <Shirt size={40} color="#D9D3DB" />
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
                  colors={['#221C26']}
                  tintColor="#221C26"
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
                    <Image source={garmentImage(item)} style={styles.clothImage} resizeMode="contain" />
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
                    <Text style={styles.clothSubcategory} numberOfLines={1}>
                      {item.subcategory || item.category}
                    </Text>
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
                          : item.primary_color || 'Renk'}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </>
      )}
      {/* Kıyafet Düzenleme Penceresi */}
      <EditGarmentModal
        key={editingCloth?.id || 'closed'}
        visible={Boolean(editingCloth)}
        onTry={onTry} cloth={editingCloth}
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
  title: { ...display, fontSize: 40, marginHorizontal: 18, marginTop: 12, marginBottom: 17 },
  collections: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    rowGap: 16,
    paddingBottom: 12,
  },
  hint: { color: '#514955', fontSize: 12, paddingHorizontal: 8 },
  collection: { backgroundColor: 'white', width: '48%', borderRadius: 30, padding: 3 },
  cover: { width: '87%', alignSelf: 'center', flex: 1, marginVertical: 10 },
  caption: {
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#FFF3FA',
    borderRadius: 26,
    gap: 4,
  },
  all: {
    alignItems: 'center',
    width: '100%',
    padding: 14,
    borderRadius: 30,
    backgroundColor: '#E8E5E9',
  },
  searchBarContainer: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E6E4E6',
    borderRadius: 40,
    paddingHorizontal: 17,
    height: 54,
    gap: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#111012',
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
    backgroundColor: '#F3F1F4',
    marginRight: 6,
  },
  categoryPillActive: {
    backgroundColor: '#221C26',
  },
  categoryPillText: {
    fontSize: 12,
    lineHeight: 16,
    color: '#554D59',
    fontWeight: '500',
  },
  categoryPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  subFilterBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#ECE8ED',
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
    color: '#68606B',
    marginRight: 6,
  },
  subFilterPill: {
    justifyContent: 'center',
    minHeight: 24,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
    backgroundColor: '#F1F0F1',
    borderWidth: 1,
    borderColor: '#ECE8ED',
    marginRight: 5,
  },
  subFilterPillActive: {
    backgroundColor: '#F9E9FD',
    borderColor: '#6B426F',
  },
  subFilterPillText: {
    fontSize: 11,
    color: '#68606B',
    fontWeight: '500',
  },
  subFilterPillTextActive: {
    color: '#221C26',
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
    color: '#68606B',
    fontWeight: '500',
  },
  clearFiltersInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  clearFiltersInlineText: {
    fontSize: 11,
    color: '#221C26',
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
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#ECE8ED',
  },
  clothImageContainer: {
    position: 'relative',
    height: 145,
    backgroundColor: 'white',
    borderRadius: 24,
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
    borderRadius: 20,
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
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ECE8ED',
    zIndex: 4,
  },
  patternBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#554D59',
  },
  clothDetails: {
    marginTop: 5,
    padding: 10,
    borderRadius: 21,
    alignItems: 'center',
    backgroundColor: '#FFF3FA',
  },
  clothSubcategory: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111012',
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
    color: '#68606B',
  },
  emptyState: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ECE8ED',
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#373039',
    marginTop: 12,
  },
  resetFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    backgroundColor: '#F9E9FD',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  resetFilterBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#221C26',
  },
  addSmallBtn: {
    marginTop: 12,
    backgroundColor: '#F9E9FD',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
  },
  addSmallBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#221C26',
  },
});
