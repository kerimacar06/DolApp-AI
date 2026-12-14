import { putOn } from './src/services/garmentTypes';
import 'react-native-url-polyfill/auto';
import React, { useState } from 'react';
import { View, StatusBar, AppState } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Header, Navigation, paper } from './src/components/StyleKit';

import AsyncStorage from '@react-native-async-storage/async-storage';
import Profile from './src/avatar/Profile';
import { parseProfile } from './src/avatar/body';
import { useInitialLoad } from './src/hooks/useInitialLoad';
import { isSupabaseConfigured, todayLocal } from './src/services/supabase';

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
import AccountModal from './src/components/AccountModal';
import { useAccount } from './src/hooks/useAccount';

export default function App() {
  const [ready, error] = useFonts({
    Abril: require('@expo-google-fonts/abril-fatface/400Regular/AbrilFatface_400Regular.ttf'),
    Serif: require('@expo-google-fonts/dm-serif-display/400Regular/DMSerifDisplay_400Regular.ttf'),
  });
  const [profile, setProfile] = useState(undefined);
  const profileKey = 'dolapp:measurements:1';
  useInitialLoad(async () => {
    try {
      const raw = await AsyncStorage.getItem(profileKey);
      setProfile(raw ? parseProfile(JSON.parse(raw)).profile || null : null);
    } catch {
      setProfile(null);
    }
  });
  const [day, setDay] = useState(todayLocal);
  React.useEffect(() => {
    const sync = () => setDay(todayLocal());
    const timer = setInterval(sync, 60000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  const save = async (value) => {
    await AsyncStorage.setItem(profileKey, JSON.stringify(value));
    setProfile(value);
  };
  if (!ready && !error) return null;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
        <StatusBar barStyle="dark-content" />
        {profile === undefined ? null : profile ? (
          <Closet key={day} profile={profile} save={save} />
        ) : (
          <Profile onSave={save} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Closet({ profile, save }) {
  const [editing, setEditing] = useState(false);
  const { name, image, saveAccount } = useAccount();
  const [accountOpen, setAccountOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('outfit'); // 'outfit' | 'wardrobe' | 'add' | 'history'
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Hava durumu hook'u
  const { weather, loadingWeather, loadWeather } = useWeather();

  // Gardırop hook'u
  const {
    clothes,
    setClothes,
    loadingClothes,
    refreshing,
    isOffline,
    savedAt,
    loadClothes,
    replaceCloth,
    handleDeleteCloth,
  } = useWardrobe();

  // Kombin hook'u
  const outfit = useOutfit(clothes, weather, loadingWeather, activeTab);
  const {
    recommendedOutfit,
    loadingOutfit,
    outfitFeedback,
    isOutfitFavorite,
    wornToday,
    actionLoading,
    handleGenerateOutfit,
    ensureOutfitSaved,
    handleFeedback,
    handleToggleFavorite,
    handleToggleWornToday,
    applyItemsUpdate,
    handleOutfitChanged,
    loadPlannedOutfit,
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
    if (!item || recommendedOutfit.selectedItems.length === 1) return;
    await applyItemsUpdate(recommendedOutfit.selectedItems.filter((_, i) => i !== index));
  };

  if (editing)
    return (
      <Profile
        profile={profile}
        items={recommendedOutfit?.selectedItems}
        onClose={() => setEditing(false)}
        onSave={async (value) => {
          await save(value);
          setEditing(false);
        }}
      />
    );
  return (
    <>
      <Header
        active={activeTab}
        go={setActiveTab}
        name={name}
        image={image}
        onProfile={() => setAccountOpen(true)}
        progress={batchUpload.isBatchProcessing ? batchUpload.batchProgressText : null}
      />
      <View style={{ flex: 1 }}>
        {activeTab === 'outfit' && (
          <OutfitScreen
            profile={profile}
            editProfile={() => setEditing(true)}
            onChangeItems={applyItemsUpdate}
            weather={weather}
            loadingClothes={loadingClothes}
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
            onTry={
              loadingOutfit || actionLoading
                ? null
                : (item) => {
                    const old = recommendedOutfit?.selectedItems || [];
                    const next = putOn(old, item);
                    if (next !== old) applyItemsUpdate(next);
                    setActiveTab('outfit');
                  }
            }
            onDeleteCloth={(item) => handleDeleteCloth(item, outfit.handleClothDeleted)}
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
          <HistoryScreen
            onReuse={async (outfit) => {
              await loadPlannedOutfit({ outfit_id: outfit.id, outfits: outfit });
              setActiveTab('outfit');
            }}
            clothes={clothes}
            onOutfitChanged={handleOutfitChanged}
          />
        )}
      </View>

      <Navigation active={activeTab} go={setActiveTab} busy={batchUpload.isBatchProcessing} />

      {accountOpen && (
        <AccountModal
          name={name}
          image={image}
          onSave={saveAccount}
          onClose={() => setAccountOpen(false)}
        />
      )}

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
    </>
  );
}
