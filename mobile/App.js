import 'react-native-url-polyfill/auto';
import React, { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, StatusBar, Platform } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Sparkles, Shirt, PlusCircle, CalendarDays } from 'lucide-react-native';

import { isSupabaseConfigured } from './src/services/supabase';

import { useWeather } from './src/hooks/useWeather';
import { useWardrobe } from './src/hooks/useWardrobe';
import { useOutfit } from './src/hooks/useOutfit';
import { useItemPicker } from './src/hooks/useItemPicker';
import { useBatchUpload } from './src/hooks/useBatchUpload';

import OutfitScreen from './src/screens/OutfitScreen';
import WardrobeScreen from './src/screens/WardrobeScreen';
import AddGarmentScreen from './src/screens/AddGarmentScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import ItemPickerModal from './src/components/ItemPickerModal';

export default function App() {
  const [activeTab, setActiveTab] = useState('outfit'); // 'outfit' | 'wardrobe' | 'add' | 'history'
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Hava durumu hook'u
  const { weather, loadingWeather, loadWeather } = useWeather();

  // Gardırop hook'u
  const {
    clothes, setClothes, loadingClothes, refreshing,
    isOffline, savedAt, loadClothes, replaceCloth, handleDeleteCloth,
  } = useWardrobe((item) => outfit.handleClothDeleted(item));

  // Kombin hook'u
  const outfit = useOutfit(clothes, weather, loadingWeather, activeTab);
  const {
    recommendedOutfit, loadingOutfit, outfitFeedback, isOutfitFavorite,
    wornToday, actionLoading, handleGenerateOutfit, ensureOutfitSaved,
    handleFeedback, handleToggleFavorite, handleToggleWornToday,
    applyItemsUpdate, handleOutfitChanged, loadPlannedOutfit,
    explanationUpdating,
  } = outfit;

  // Parça seçici modal hook'u
  const {
    pickerModalVisible,
    setPickerModalVisible,
    pickerMode,
    pickerCategory,
    setPickerCategory,
    openItemPicker,
    openAddPicker,
    handleSelectItem,
    currentPickingItem,
    categoryAvailableClothes,
    addableCategories,
    pickerCategoryTitle,
  } = useItemPicker(recommendedOutfit, clothes, applyItemsUpdate);

  // Toplu yükleme hook'u
  const batchUpload = useBatchUpload((cloth) => setClothes((prev) => [cloth, ...prev]));

  // Kombinden parça çıkar
  const handleRemoveOutfitItem = async (index) => {
    const item = recommendedOutfit?.selectedItems?.[index];
    if (!item || item.category === 'top' || item.category === 'bottom') return;
    await applyItemsUpdate(recommendedOutfit.selectedItems.filter((_, i) => i !== index));
  };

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
            <OutfitScreen
              weather={weather}
              loadingWeather={loadingWeather}
              onRetryWeather={loadWeather}
              recommendedOutfit={recommendedOutfit}
              loadingOutfit={loadingOutfit}
              clothes={clothes}
              actionLoading={actionLoading}
              isConfigured={isSupabaseConfigured()}
              outfitFeedback={outfitFeedback}
              isOutfitFavorite={isOutfitFavorite}
              wornToday={wornToday}
              onGenerateOutfit={() => handleGenerateOutfit()}
              onFeedback={handleFeedback}
              onToggleFavorite={handleToggleFavorite}
              onToggleWornToday={handleToggleWornToday}
              onOpenItemPicker={openItemPicker}
              onOpenAddPicker={openAddPicker}
              onRemoveItem={handleRemoveOutfitItem}
              onNavigateToAdd={() => setActiveTab('add')}
              ensureOutfitSaved={ensureOutfitSaved}
              onLoadPlannedOutfit={loadPlannedOutfit}
              savedOutfitId={outfit.savedOutfitId}
              explanationUpdating={explanationUpdating}
            />
          )}

          {activeTab === 'wardrobe' && (
            <WardrobeScreen
              clothes={clothes}
              loadingClothes={loadingClothes}
              refreshing={refreshing}
              isOffline={isOffline}
              savedAt={savedAt}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              onDeleteCloth={handleDeleteCloth}
              onUpdateCloth={(updated) => {
                replaceCloth(updated);
                outfit.handleClothUpdated(updated);
              }}
              onRefresh={loadClothes}
              onNavigateToAdd={() => setActiveTab('add')}
            />
          )}

          {activeTab === 'add' && (
            <AddGarmentScreen
              onGarmentAdded={(newItem) => setClothes((prev) => [newItem, ...prev])}
              onSuccessNavigate={() => setActiveTab('wardrobe')}
              batchUpload={batchUpload}
            />
          )}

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
            <View style={{ position: 'relative' }}>
              <PlusCircle size={22} color={activeTab === 'add' ? '#4F46E5' : '#94A3B8'} />
              {batchUpload.isBatchProcessing && <View style={styles.navDot} />}
            </View>
            <Text style={[styles.navLabel, activeTab === 'add' && styles.navLabelActive]}>
              {batchUpload.isBatchProcessing && batchUpload.batchProgressText
                ? batchUpload.batchProgressText
                : 'Kıyafet Ekle'}
            </Text>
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
        <ItemPickerModal
          visible={pickerModalVisible}
          onClose={() => setPickerModalVisible(false)}
          pickerMode={pickerMode}
          pickerCategory={pickerCategory}
          setPickerCategory={setPickerCategory}
          currentPickingItem={currentPickingItem}
          categoryAvailableClothes={categoryAvailableClothes}
          addableCategories={addableCategories}
          pickerCategoryTitle={pickerCategoryTitle}
          onSelectItem={handleSelectItem}
        />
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
  navDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4F46E5',
  },
});
