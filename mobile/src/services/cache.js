import AsyncStorage from '@react-native-async-storage/async-storage';

// Cihazda saklanan iki şey:
// 1. Günün kombini: aynı gün uygulama tekrar açılınca AI'a yeni istek atılmasın (günlük kota).
// 2. Gardırop: internet yokken son bilinen liste gösterilebilsin.

const DAILY_OUTFIT_KEY = 'dolapp:dailyOutfit:v1';
const WARDROBE_KEY = 'dolapp:wardrobe:v1';

const todayKey = () => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
};

const readJson = async (key) => {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn(`Önbellek okunamadı (${key}):`, err.message || err);
    return null;
  }
};

const writeJson = async (key, value) => {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`Önbelleğe yazılamadı (${key}):`, err.message || err);
  }
};

// --- Günün kombini ---

// Kombinin kendisi değil, sadece metinleri ve parça id'leri saklanır; parçalar açılışta
// güncel gardıroptan eşlenir. Böylece silinmiş ya da düzenlenmiş kıyafet eski haliyle görünmez.
export const saveDailyOutfit = async (outfit, savedOutfitId = null) => {
  if (!outfit || !Array.isArray(outfit.selectedItems)) return;
  await writeJson(DAILY_OUTFIT_KEY, {
    date: todayKey(),
    savedOutfitId,
    outfit: {
      title: outfit.title,
      weather_reasoning: outfit.weather_reasoning,
      color_reasoning: outfit.color_reasoning,
      styling_tips: outfit.styling_tips,
      source: outfit.source,
      isEdited: Boolean(outfit.isEdited),
      itemIds: outfit.selectedItems.map((i) => i.id),
    },
  });
};

// Bugüne ait kayıt yoksa ya da parçaları gardıropta kalmadıysa null döner.
// Dönen değer: { outfit (selectedItems dolu), savedOutfitId }
export const loadDailyOutfit = async (clothes = []) => {
  const stored = await readJson(DAILY_OUTFIT_KEY);
  if (!stored || stored.date !== todayKey() || !stored.outfit) return null;

  const byId = new Map(clothes.map((c) => [c.id, c]));
  const selectedItems = (stored.outfit.itemIds || []).map((id) => byId.get(id)).filter(Boolean);
  const hasTop = selectedItems.some((i) => i.category === 'top');
  const hasBottom = selectedItems.some((i) => i.category === 'bottom');
  // Preserve a deliberately partial try-on, but never silently reuse a deleted base item.
  const completeEdit=stored.outfit.isEdited && selectedItems.length>0 && selectedItems.length===stored.outfit.itemIds.length;
  if ((!hasTop || !hasBottom) && !completeEdit) return null;

  const { itemIds, ...texts } = stored.outfit;
  return {
    outfit: { ...texts, selectedItems },
    savedOutfitId: stored.savedOutfitId || null,
  };
};

export const clearDailyOutfit = async () => {
  try {
    await AsyncStorage.removeItem(DAILY_OUTFIT_KEY);
  } catch (err) {
    console.warn('Günün kombini önbelleği silinemedi:', err.message || err);
  }
};

// --- Gardırop (çevrimdışı) ---

export const saveWardrobeCache = async (clothes) => {
  if (!Array.isArray(clothes)) return;
  await writeJson(WARDROBE_KEY, { savedAt: new Date().toISOString(), clothes });
};

// Dönen değer: { clothes, savedAt } ya da null
export const loadWardrobeCache = async () => {
  const stored = await readJson(WARDROBE_KEY);
  if (!stored || !Array.isArray(stored.clothes)) return null;
  return stored;
};
