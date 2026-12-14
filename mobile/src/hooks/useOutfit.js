import { useState, useEffect, useLayoutEffect, useEffectEvent, useRef } from 'react';
import { Alert } from 'react-native';
import {
  saveOutfit,
  updateOutfit,
  markOutfitWorn,
  unmarkOutfitWorn,
  getPreferenceSignals,
  getOutfitState,
} from '../services/supabase';
import { recommendOutfitWithGemini, explainOutfitWithGemini } from '../services/gemini';
import { saveDailyOutfit, loadDailyOutfit } from '../services/cache';

export function useOutfit(clothes = [], weather = null, loadingWeather = false, activeTab = 'outfit') {
  const [recommendedOutfit, setRecommendedOutfit] = useState(null);
  const [loadingOutfit, setLoadingOutfit] = useState(false);

  const [savedOutfitId, setSavedOutfitId] = useState(null);
  const [outfitFeedback, setOutfitFeedback] = useState(null); // 'liked' | 'disliked' | null
  const [isOutfitFavorite, setIsOutfitFavorite] = useState(false);
  const [wornToday, setWornToday] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Kombin düzenlenince açıklama ("Neden Bu Kombin?") yeni parçalara göre yenilenir
  const [explanationUpdating, setExplanationUpdating] = useState(false);
  const explainTimer = useRef(null);
  const explainRequest = useRef(0);
  // Gecikmeli yanıt geldiğinde en güncel kombine ve kayıt kimliğine bakmak için
  const outfitRef = useRef(null);
  const savedIdRef = useRef(null);
  useLayoutEffect(() => {
    outfitRef.current = recommendedOutfit;
    savedIdRef.current = savedOutfitId;
  }, [recommendedOutfit, savedOutfitId]);

  // Bekleyen açıklama yenilemesini iptal eder (yeni öneri ya da plan yüklenince eski yanıt yazılmasın)
  const cancelExplanationRefresh = () => {
    clearTimeout(explainTimer.current);
    explainRequest.current += 1;
    setExplanationUpdating(false);
  };

  // Art arda düzenlemelerde AI kotası harcanmasın diye yalnızca son düzenlemeden sonra istek atılır
  const scheduleExplanationRefresh = (items) => {
    clearTimeout(explainTimer.current);
    const requestId = ++explainRequest.current;
    if (!items || items.length === 0) {
      setExplanationUpdating(false);
      return;
    }
    setExplanationUpdating(true);
    explainTimer.current = setTimeout(async () => {
      const explanation = await explainOutfitWithGemini(items, weather);
      if (requestId !== explainRequest.current) return; // bu arada yeni bir düzenleme ya da öneri geldi
      setExplanationUpdating(false);

      const current = outfitRef.current;
      const sameItems =
        current?.selectedItems &&
        current.selectedItems.map((i) => i.id).join(',') === items.map((i) => i.id).join(',');
      if (!explanation || !sameItems) return;

      const texts = {
        title:
          explanation.source === 'rules'
            ? items
                .slice(0, 2)
                .map((i) => i.subcategory || i.category)
                .join(' · ')
            : explanation.title,
        weather_reasoning: explanation.weather_reasoning,
        color_reasoning: explanation.color_reasoning,
        styling_tips: explanation.styling_tips,
      };
      const updated = { ...current, ...texts };
      setRecommendedOutfit(updated);
      const outfitId = savedIdRef.current;
      saveDailyOutfit(updated, outfitId).catch((err) =>
        console.warn('Günün kombini önbelleği güncellenemedi:', err),
      );
      if (outfitId) {
        updateOutfit(outfitId, {
          title: texts.title,
          reasoning: texts.weather_reasoning, // hava açıklaması "reasoning" sütununda
          color_reasoning: texts.color_reasoning,
          styling_tips: texts.styling_tips,
        }).catch((err) => console.warn('Kombin açıklaması kaydedilemedi:', err.message || err));
      }
    }, 1500);
  };

  useEffect(() => () => clearTimeout(explainTimer.current), []);

  // Kombin Önerisi Oluştur ("Yeniden Öner" her zaman yeni istek atar ve önbelleği ezer)
  const handleGenerateOutfit = async (customClothesList = null) => {
    const listToUse = customClothesList || clothes;
    if (listToUse.length === 0) {
      Alert.alert('Gardırobunuz Boş', 'Kombin önerebilmemiz için önce birkaç kıyafet eklemelisiniz.');
      return;
    }
    if (loadingOutfit) return;
    setLoadingOutfit(true);
    cancelExplanationRefresh();
    // Yeni kombin gelince eylem durumlarını sıfırla
    setSavedOutfitId(null);
    setOutfitFeedback(null);
    setIsOutfitFavorite(false);
    setWornToday(false);

    try {
      let preferences = null;
      try {
        preferences = await getPreferenceSignals();
      } catch (e) {
        console.warn('Tercih sinyalleri alınamadı:', e);
      }

      const currentWeather = weather;
      const outfit = await recommendOutfitWithGemini(
        listToUse,
        currentWeather,
        preferences,
        recommendedOutfit?.selectedItems,
      );
      setRecommendedOutfit(outfit);
      // Yeni öneri gelince önbelleğe kaydet
      saveDailyOutfit(outfit, null).catch((err) =>
        console.warn('Günün kombini önbelleğe kaydedilemedi:', err),
      );
    } catch (err) {
      Alert.alert('Hata', 'Kombin oluşturulurken bir sorun çıktı: ' + err.message);
    } finally {
      setLoadingOutfit(false);
    }
  };

  // İlk eylemde kombini veritabanına kaydet
  const ensureOutfitSaved = async () => {
    if (savedOutfitId) return savedOutfitId;
    if (!recommendedOutfit) return null;
    try {
      const saved = await saveOutfit(recommendedOutfit, weather);
      if (saved && saved.id) {
        setSavedOutfitId(saved.id);
        // İlk kez kaydedilince önbelleği ID ile güncelle
        saveDailyOutfit(recommendedOutfit, saved.id).catch((err) =>
          console.warn('Günün kombini önbelleği güncellenemedi:', err),
        );
        return saved.id;
      }
    } catch (err) {
      console.warn('Kombin ilk kaydı başarısız:', err);
      throw err;
    }
    return null;
  };

  const handleFeedback = async (type) => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const outfitId = await ensureOutfitSaved();
      if (!outfitId) return;

      const newFeedback = outfitFeedback === type ? null : type;
      await updateOutfit(outfitId, { feedback: newFeedback });
      setOutfitFeedback(newFeedback);
    } catch (err) {
      Alert.alert('Hata', 'Geri bildirim kaydedilemedi: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const outfitId = await ensureOutfitSaved();
      if (!outfitId) return;

      const newFav = !isOutfitFavorite;
      await updateOutfit(outfitId, { is_favorite: newFav });
      setIsOutfitFavorite(newFav);
    } catch (err) {
      Alert.alert('Hata', 'Favori durumu kaydedilemedi: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleWornToday = async () => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const outfitId = await ensureOutfitSaved();
      if (!outfitId) return;

      if (wornToday) {
        await unmarkOutfitWorn(outfitId);
        setWornToday(false);
      } else {
        await markOutfitWorn(outfitId);
        setWornToday(true);
      }
    } catch (err) {
      Alert.alert('Hata', 'Giyim durumu kaydedilemedi: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Geçmiş sekmesinden bir değişiklik olduğunda yerel state'i güncelle
  const handleOutfitChanged = async (changedOutfitId) => {
    if (savedOutfitId && changedOutfitId === savedOutfitId) {
      try {
        const state = await getOutfitState(savedOutfitId);
        if (state) {
          setOutfitFeedback(state.feedback);
          setIsOutfitFavorite(state.isFavorite);
          setWornToday(state.wornToday);
        }
      } catch (err) {
        console.warn('Kombin durumu yenilenirken hata:', err.message || err);
      }
    }
  };

  // Bir kıyafet düzenlendiğinde Günün Kombini'ndeki kopyasını güncelle
  const handleClothUpdated = (updatedCloth) => {
    if (!updatedCloth || !updatedCloth.id || !recommendedOutfit?.selectedItems) return;
    if (!recommendedOutfit.selectedItems.some((i) => i.id === updatedCloth.id)) return;

    const updatedOutfit = {
      ...recommendedOutfit,
      selectedItems: recommendedOutfit.selectedItems.map((i) =>
        i.id === updatedCloth.id ? { ...i, ...updatedCloth } : i,
      ),
    };
    setRecommendedOutfit(updatedOutfit);
    saveDailyOutfit(updatedOutfit, savedOutfitId).catch((err) =>
      console.warn('Günün kombini önbelleği güncellenemedi:', err),
    );
  };

  // Başka sekmeden dönüldüğünde son durumu yenile
  useEffect(() => {
    let current = true;
    if (activeTab === 'outfit' && savedOutfitId) {
      getOutfitState(savedOutfitId)
        .then((state) => {
          if (current && state) {
            setOutfitFeedback(state.feedback);
            setIsOutfitFavorite(state.isFavorite);
            setWornToday(state.wornToday);
          }
        })
        .catch((err) => {
          console.warn('Kombin durumu yenilenirken hata:', err.message || err);
        });
    }
    return () => {
      current = false;
    };
  }, [activeTab, savedOutfitId]);

  // Parça güncellemesini veritabanına, state'e ve önbelleğe uygula
  const applyItemsUpdate = async (newSelectedItems) => {
    const updatedOutfitObj = {
      ...(recommendedOutfit || {}),
      selectedItems: newSelectedItems,
      isEdited: true,
      source: 'edited',
    };

    // A saved or worn outfit is immutable when the user tries a different item.
    cancelExplanationRefresh();
    setSavedOutfitId(null);
    setIsOutfitFavorite(false);
    setWornToday(false);
    setOutfitFeedback(null);
    updatedOutfitObj.title =
      newSelectedItems
        .map((i) => i.subcategory)
        .filter(Boolean)
        .slice(0, 2)
        .join(' · ') || 'Kombinim';
    updatedOutfitObj.color_reasoning = '';
    updatedOutfitObj.weather_reasoning = '';
    updatedOutfitObj.styling_tips = '';
    setRecommendedOutfit(updatedOutfitObj);
    saveDailyOutfit(updatedOutfitObj, null);
    scheduleExplanationRefresh(newSelectedItems);
  };

  // Bir kıyafet silindiğinde kombindeki parçasını çıkar
  const handleClothDeleted = (deletedCloth) => {
    if (!deletedCloth || !deletedCloth.id || !recommendedOutfit?.selectedItems) return;
    if (!recommendedOutfit.selectedItems.some((i) => i.id === deletedCloth.id)) return;

    const updatedOutfit = {
      ...recommendedOutfit,
      selectedItems: recommendedOutfit.selectedItems.filter((i) => i.id !== deletedCloth.id),
    };
    if (!updatedOutfit.selectedItems.length) {
      setRecommendedOutfit(null);
      setSavedOutfitId(null);
      setIsOutfitFavorite(false);
      setWornToday(false);
      return;
    }
    applyItemsUpdate(updatedOutfit.selectedItems);
  };

  const generateInitial = useEffectEvent(() => handleGenerateOutfit());
  const hasLook = Boolean(recommendedOutfit);

  // Otomatik kombin: önce bugünün önbelleğini kontrol et, yoksa üret
  useEffect(() => {
    let isMounted = true;

    const initOutfit = async () => {
      if (clothes.length > 0 && !loadingWeather && !hasLook) {
        try {
          const cached = await loadDailyOutfit(clothes);
          if (cached?.outfit && cached.outfit.source !== 'demo') {
            if (!isMounted) return;
            setRecommendedOutfit(cached.outfit);
            setSavedOutfitId(cached.savedOutfitId);
            if (cached.savedOutfitId) {
              try {
                const state = await getOutfitState(cached.savedOutfitId);
                if (state && isMounted) {
                  setOutfitFeedback(state.feedback);
                  setIsOutfitFavorite(state.isFavorite);
                  setWornToday(state.wornToday);
                }
              } catch (stateErr) {
                console.warn('Önbellekteki kombin durumu yenilenemedi:', stateErr);
              }
            }
            return;
          }
        } catch (cacheErr) {
          console.warn('Günün kombini önbelleği okunamadı:', cacheErr);
        }

        // Önbellek yoksa AI ile üret
        if (isMounted) {
          generateInitial();
        }
      }
    };

    initOutfit();

    return () => {
      isMounted = false;
    };
  }, [clothes, loadingWeather, hasLook]);

  // Bir plan seçildiğinde veya günün planı yüklendiğinde günün kombini olarak ata
  const loadPlannedOutfit = async (plan) => {
    if (!plan || !plan.outfits) return;
    const outfitData = plan.outfits;
    const byId = new Map(clothes.map((c) => [c.id, c]));
    const matchedItems = (outfitData.item_ids || []).map((id) => byId.get(id)).filter(Boolean);

    const loadedOutfit = {
      title: outfitData.title,
      // Veritabanında hava açıklaması "reasoning" sütununda saklanıyor (saveOutfit)
      weather_reasoning: outfitData.reasoning,
      color_reasoning: outfitData.color_reasoning,
      styling_tips: outfitData.styling_tips,
      source: outfitData.source || 'ai',
      isEdited: outfitData.source === 'edited',
      selectedItems: matchedItems,
    };

    cancelExplanationRefresh();
    setRecommendedOutfit(loadedOutfit);
    setSavedOutfitId(plan.outfit_id);

    try {
      const state = await getOutfitState(plan.outfit_id);
      if (state) {
        setOutfitFeedback(state.feedback);
        setIsOutfitFavorite(state.isFavorite);
        setWornToday(state.wornToday);
      }
    } catch (e) {
      console.warn('Planlanan kombin durumu alınamadı:', e);
    }

    saveDailyOutfit(loadedOutfit, plan.outfit_id).catch((err) =>
      console.warn('Planlanan kombin önbelleğe kaydedilemedi:', err),
    );
  };

  return {
    recommendedOutfit,
    setRecommendedOutfit,
    loadingOutfit,
    savedOutfitId,
    outfitFeedback,
    isOutfitFavorite,
    wornToday,
    actionLoading,
    explanationUpdating,
    handleGenerateOutfit,
    ensureOutfitSaved,
    handleFeedback,
    handleToggleFavorite,
    handleToggleWornToday,
    applyItemsUpdate,
    handleOutfitChanged,
    handleClothDeleted,
    handleClothUpdated,
    loadPlannedOutfit,
  };
}
