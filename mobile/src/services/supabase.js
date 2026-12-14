import { deviceLooks } from './deviceLooks';
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { createThumbnail } from './imageUtils';
import { saveWardrobeCache, loadWardrobeCache } from './cache';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = () => {
  return Boolean(
    supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon-key')
  );
};

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);

// --- Kıyafet Servisleri ---

export const getClothes = async () => {
  if (!isSupabaseConfigured()) {
    console.warn('Supabase henüz yapılandırılmamış. Yerel önbellek veya mock kullanılabilir.');
    return [];
  }
  const { data, error } = await supabase
    .from('clothes')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('Kıyafetler çekilirken hata oluştu:', error.message || error);
    throw error;
  }
  const clothes = data || [];
  saveWardrobeCache(clothes);
  return clothes;
};

// İnternet yokken son bilinen gardırobu döndürür.
// Dönen değer: { clothes, fromCache, savedAt } — fromCache true ise liste güncel olmayabilir.
export const getClothesWithCache = async () => {
  try {
    const clothes = await getClothes();
    return { clothes, fromCache: false, savedAt: null };
  } catch (err) {
    const cached = await loadWardrobeCache();
    if (cached) {
      return { clothes: cached.clothes, fromCache: true, savedAt: cached.savedAt };
    }
    throw err;
  }
};

// Kayıtlı bir kıyafetin etiketlerini günceller (kategori, renk, mevsim, tarz…).
// Görsel alanları buradan değiştirilmez.
const EDITABLE_CLOTH_FIELDS = [
  'category', 'subcategory', 'primary_color', 'color_hex',
  'secondary_color', 'secondary_color_hex', 'pattern',
  'seasons', 'styles', 'season', 'style',
];

// Sonradan eklenen sütunlar ve onları ekleyen migration dosyası. Migration veritabanında
// çalıştırılmamışsa sütun yoktur; kayıt bozulmasın diye o alan olmadan tekrar denenir.
const OPTIONAL_CLOTH_COLUMNS = {
  secondary_color_hex: 'supabase_migration_004_renk_desen.sql',
  pattern: 'supabase_migration_004_renk_desen.sql',
  seasons: 'supabase_migration_005_coklu_mevsim_tarz.sql',
  styles: 'supabase_migration_005_coklu_mevsim_tarz.sql',
};

// PostgREST "Could not find the 'pattern' column…" hatasındaki sütun (bizim isteğe bağlı sütunlarımızdan biriyse)
const missingOptionalColumn = (error) => {
  if (error?.code !== 'PGRST204') return null;
  return Object.keys(OPTIONAL_CLOTH_COLUMNS).find((f) => (error.message || '').includes(`'${f}'`)) || null;
};

// Satırı yazar; isteğe bağlı bir sütun yoksa uyarı verip onsuz tekrar dener (her eksik sütun için bir kez).
const writeClothRow = async (write, row) => {
  let current = row;
  let result = await write(current);
  for (let i = 0; i < Object.keys(OPTIONAL_CLOTH_COLUMNS).length && result.error; i++) {
    const column = missingOptionalColumn(result.error);
    if (!column || !(column in current)) break;
    console.warn(`"${column}" kaydedilemedi: ${OPTIONAL_CLOTH_COLUMNS[column]} çalıştırılmamış.`);
    current = { ...current };
    delete current[column];
    result = await write(current);
  }
  return result;
};

export const updateCloth = async (id, patch) => {
  if (!isSupabaseConfigured()) return { id, ...patch };

  const clean = {};
  for (const key of EDITABLE_CLOTH_FIELDS) {
    if (patch[key] !== undefined) clean[key] = patch[key];
  }

  const { data, error } = await writeClothRow(
    (row) => supabase.from('clothes').update(row).eq('id', id).select().single(),
    clean
  );

  if (error) {
    console.warn('Kıyafet güncellenirken hata oluştu:', error.message || error);
    throw error;
  }
  return data;
};

export const addCloth = async (clothData) => {
  if (!isSupabaseConfigured()) {
    throw new Error('Lütfen önce .env dosyasına geçerli Supabase bilgilerini giriniz.');
  }
  const { data, error } = await writeClothRow(
    (row) => supabase.from('clothes').insert([row]).select().single(),
    clothData
  );

  if (error) {
    console.warn('Kıyafet kaydedilirken hata oluştu:', error.message || error);
    throw error;
  }
  return data;
};

export const deleteCloth = async (clothOrId) => {
  if (!isSupabaseConfigured()) return true;

  const cloth = typeof clothOrId === 'object' && clothOrId !== null ? clothOrId : { id: clothOrId };
  const clothId = cloth.id;
  if (!clothId) return true;

  // 1. Bu kıyafeti içeren kombinlerden id'yi çıkar (Geçmiş / Favoriler'de ölü referans kalmasın)
  try {
    const { data: affectedOutfits, error: outErr } = await supabase
      .from('outfits')
      .select('id, item_ids')
      .contains('item_ids', [clothId]);

    if (!outErr && affectedOutfits && affectedOutfits.length > 0) {
      for (const outfit of affectedOutfits) {
        const newItemIds = (outfit.item_ids || []).filter((id) => id !== clothId);
        await supabase
          .from('outfits')
          .update({ item_ids: newItemIds })
          .eq('id', outfit.id);
      }
    }
  } catch (outErr) {
    console.warn('Kombinlerden silinen parça çıkarılırken hata:', outErr.message || outErr);
  }

  // 2. clothes tablosundan satırı sil
  const { error } = await supabase
    .from('clothes')
    .delete()
    .eq('id', clothId);

  if (error) {
    console.warn('Kıyafet silinirken hata oluştu:', error.message || error);
    throw error;
  }
  // 3. Depodaki dosyaları en son temizle: kayıt silinmeden görseller giderse kırık kart kalırdı.
  //    Bu adım başarısız olursa sadece sahipsiz dosya kalır, kullanıcı bir şey görmez.
  try {
    const filePaths = [];
    const extractStoragePath = (url) => {
      if (!url || typeof url !== 'string') return null;
      const marker = '/wardrobe/';
      const idx = url.indexOf(marker);
      if (idx === -1) return null;
      const pathWithQuery = url.substring(idx + marker.length);
      const rawPath = pathWithQuery.split('?')[0];
      return decodeURIComponent(rawPath);
    };

    [cloth.image_url, cloth.thumb_url, cloth.original_url].forEach((u) => {
      const p = extractStoragePath(u);
      if (p && !filePaths.includes(p)) {
        filePaths.push(p);
      }
    });

    if (filePaths.length > 0) {
      const { error: storageErr } = await supabase.storage
        .from('wardrobe')
        .remove(filePaths);
      if (storageErr) {
        console.warn('Storage dosyaları silinirken uyarı:', storageErr.message);
      }
    }
  } catch (storageErr) {
    console.warn('Storage temizliği sırasında hata:', storageErr.message || storageErr);
  }

  return true;
};

// --- Supabase Storage (Fotoğraf Yükleme) ---

export const uploadImageToStorage = async (imageUri, prefix = 'cloth') => {
  if (!isSupabaseConfigured() || !imageUri) {
    return imageUri;
  }

  try {
    let base64 = '';
    const lower = imageUri.toLowerCase();
    const isWebp = lower.endsWith('.webp') || imageUri.startsWith('data:image/webp');
    const isPng = lower.endsWith('.png') || imageUri.startsWith('data:image/png');

    let fileExt = 'jpg';
    let contentType = 'image/jpeg';
    if (isWebp) {
      fileExt = 'webp';
      contentType = 'image/webp';
    } else if (isPng) {
      fileExt = 'png';
      contentType = 'image/png';
    }

    const filename = `${prefix}_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

    if (imageUri.startsWith('data:')) {
      const parts = imageUri.split(',');
      base64 = parts[1].replace(/[\r\n\t ]/g, '');
    } else {
      base64 = await FileSystem.readAsStringAsync(imageUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      base64 = base64.replace(/[\r\n\t ]/g, '');
    }

    const arrayBuffer = decode(base64);

    const { data, error } = await supabase.storage
      .from('wardrobe')
      .upload(filename, arrayBuffer, {
        contentType: contentType,
        upsert: false,
      });

    if (error) {
      console.warn('Storage API Hatası:', error.message || error);
      throw error;
    }

    const { data: publicUrlData } = supabase.storage
      .from('wardrobe')
      .getPublicUrl(filename);

    console.log(`Fotoğraf (${prefix}) başarıyla yüklendi:`, publicUrlData.publicUrl);
    return publicUrlData.publicUrl;
  } catch (err) {
    // Çağıran tarafta ele alınıyor (önizleme/orijinal isteğe bağlı); kırmızı hata ekranı açmasın
    console.warn(`Fotoğraf (${prefix}) yükleme işlemi başarısız:`, err.message || err);
    throw err;
  }
};

export const uploadClothImage = async (imageUri) => {
  return uploadImageToStorage(imageUri, 'cloth');
};

export const uploadClothAssets = async ({ cleanUri, originalUri }) => {
  if (!isSupabaseConfigured()) {
    return {
      image_url: cleanUri,
      thumb_url: cleanUri,
      original_url: originalUri || cleanUri,
    };
  }

  // 1. Ana görsel (arka planı temizlenmiş tam kalite) - zorunlu
  const imageUrl = await uploadImageToStorage(cleanUri, 'cloth');

  // 2. Thumbnail görseli (512px WEBP/PNG) - opsiyonel/fail-safe
  let thumbUrl = null;
  let localThumb = null;
  try {
    localThumb = await createThumbnail(cleanUri);
    if (localThumb) {
      thumbUrl = await uploadImageToStorage(localThumb, 'thumb');
    }
  } catch (err) {
    console.warn('Thumbnail yüklenemedi, ana görsel yedek olarak kullanılacak:', err.message || err);
    thumbUrl = null;
  } finally {
    // createThumbnail'ın ürettiği geçici yerel dosyayı sil
    if (localThumb && localThumb.startsWith(FileSystem.cacheDirectory)) {
      try {
        await FileSystem.deleteAsync(localThumb, { idempotent: true });
      } catch (delErr) {
        // Sessizce atla
      }
    }
  }

  // 3. Orijinal fotoğraf - opsiyonel/fail-safe
  let originalUrl = null;
  try {
    if (originalUri && originalUri !== cleanUri) {
      originalUrl = await uploadImageToStorage(originalUri, 'orig');
    }
  } catch (err) {
    console.warn('Orijinal görsel yüklenemedi:', err.message || err);
    originalUrl = null;
  }

  return {
    image_url: imageUrl,
    thumb_url: thumbUrl,
    original_url: originalUrl,
  };
};

// --- Kombin & Giyim Geçmişi Servisleri ---

export const todayLocal = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const saveOutfit = async (outfit, weather) => {
  if (!isSupabaseConfigured()) return deviceLooks.save(outfit,weather);

  try {
    const { data, error } = await supabase
      .from('outfits')
      .insert([
        {
          title: outfit.title,
          reasoning: outfit.weather_reasoning,
          color_reasoning: outfit.color_reasoning,
          styling_tips: outfit.styling_tips,
          source: outfit.source || 'ai',
          item_ids: (outfit.selectedItems || []).map((i) => i.id),
          weather_temperature: weather?.temperature,
          weather_condition: weather?.label,
        },
      ])
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    console.warn('Kombin kaydedilirken hata oluştu:', err.message || err);
    throw err;
  }
};

export const updateOutfit = async (id, patch) => {
  if (!isSupabaseConfigured()) return deviceLooks.update(id,patch);

  try {
    const { data, error } = await supabase
      .from('outfits')
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    console.warn('Kombin güncellenirken hata oluştu:', err.message || err);
    throw err;
  }
};

export const markOutfitWorn = async (outfitId, wornOn = todayLocal()) => {
  if (!isSupabaseConfigured()) return deviceLooks.wear(outfitId,wornOn);

  try {
    // Aynı gün zaten işaretliyse dokunma (outfit_wears'ta UPDATE politikası yok)
    const { data, error } = await supabase
      .from('outfit_wears')
      .upsert(
        { outfit_id: outfitId, worn_on: wornOn },
        { onConflict: 'outfit_id,worn_on', ignoreDuplicates: true }
      )
      .select();

    if (error) throw error;
    if (data && data.length > 0) {
      return data[0];
    }

    // Kayıt zaten vardı, veritabanından gerçek satırı oku ve döndür
    const { data: existing, error: selectErr } = await supabase
      .from('outfit_wears')
      .select()
      .eq('outfit_id', outfitId)
      .eq('worn_on', wornOn)
      .maybeSingle();

    if (selectErr) throw selectErr;
    return existing;
  } catch (err) {
    console.warn('Kombin giyildi olarak işaretlenirken hata:', err.message || err);
    throw err;
  }
};

export const unmarkOutfitWorn = async (outfitId, wornOn = todayLocal()) => {
  if (!isSupabaseConfigured()) return deviceLooks.undo(outfitId,wornOn);

  try {
    const { error } = await supabase
      .from('outfit_wears')
      .delete()
      .eq('outfit_id', outfitId)
      .eq('worn_on', wornOn);

    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('Kombin giyilme kaydı silinirken hata:', err.message || err);
    throw err;
  }
};

export const getWearHistory = async (limit = 60) => {
  if (!isSupabaseConfigured()) return deviceLooks.history(limit);

  try {
    const { data, error } = await supabase
      .from('outfit_wears')
      .select('id, worn_on, outfit_id, outfits(*)')
      .order('worn_on', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.warn('Giyim geçmişi alınırken hata:', err.message || err);
    throw err;
  }
};

export const getFavoriteOutfits = async () => {
  if (!isSupabaseConfigured()) return deviceLooks.favorites();

  try {
    const { data, error } = await supabase
      .from('outfits')
      .select('*')
      .eq('is_favorite', true)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.warn('Favori kombinler alınırken hata:', err.message || err);
    throw err;
  }
};

export const getPreferenceSignals = async () => {
  if (!isSupabaseConfigured()) {
    return { liked: [], disliked: [], recentlyWornOutfits: [], recentlyWornTopIds: [] };
  }

  try {
    const [likedRes, dislikedRes] = await Promise.all([
      supabase
        .from('outfits')
        .select('title, item_ids')
        .eq('feedback', 'liked')
        .order('updated_at', { ascending: false })
        .limit(10),
      supabase
        .from('outfits')
        .select('title, item_ids')
        .eq('feedback', 'disliked')
        .order('updated_at', { ascending: false })
        .limit(10),
    ]);

    const formatDay = (daysBack) => {
      const d = new Date();
      d.setDate(d.getDate() - daysBack);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    // Bugün dahil: son 7 gün = bugün + önceki 6 gün, son 2 gün = bugün + dün
    const sevenDaysAgo = formatDay(6);
    const twoDaysAgo = formatDay(1);

    const wearsRes = await supabase
      .from('outfit_wears')
      .select('worn_on, outfit_id, outfits(item_ids)')
      .gte('worn_on', sevenDaysAgo);

    const recentlyWornOutfits = [];
    const twoDaysItemIds = new Set();

    if (wearsRes.data) {
      wearsRes.data.forEach((w) => {
        const itemIds = w.outfits?.item_ids;
        if (Array.isArray(itemIds) && itemIds.length > 0) {
          recentlyWornOutfits.push(itemIds);
          if (w.worn_on >= twoDaysAgo) {
            itemIds.forEach((id) => twoDaysItemIds.add(id));
          }
        }
      });
    }

    let recentlyWornTopIds = [];
    if (twoDaysItemIds.size > 0) {
      const { data: topClothes, error: topErr } = await supabase
        .from('clothes')
        .select('id')
        .in('id', Array.from(twoDaysItemIds))
        .eq('category', 'top');

      if (!topErr && topClothes) {
        recentlyWornTopIds = topClothes.map((c) => c.id);
      }
    }

    return {
      liked: likedRes.data || [],
      disliked: dislikedRes.data || [],
      recentlyWornOutfits,
      recentlyWornTopIds,
    };
  } catch (err) {
    console.warn('Kullanıcı tercih sinyalleri alınırken hata:', err.message || err);
    return { liked: [], disliked: [], recentlyWornOutfits: [], recentlyWornTopIds: [] };
  }
};

export const getOutfitState = async (outfitId) => {
  if (!isSupabaseConfigured()) return deviceLooks.state(outfitId,todayLocal());

  try {
    const today = todayLocal();
    const [outfitRes, wearRes] = await Promise.all([
      supabase
        .from('outfits')
        .select('id, feedback, is_favorite, item_ids')
        .eq('id', outfitId)
        .maybeSingle(),
      supabase
        .from('outfit_wears')
        .select('id')
        .eq('outfit_id', outfitId)
        .eq('worn_on', today)
        .maybeSingle(),
    ]);

    if (outfitRes.error) throw outfitRes.error;
    if (wearRes.error) throw wearRes.error;

    if (!outfitRes.data) return null;

    return {
      id: outfitRes.data.id,
      feedback: outfitRes.data.feedback,
      isFavorite: Boolean(outfitRes.data.is_favorite),
      itemIds: outfitRes.data.item_ids || [],
      wornToday: Boolean(wearRes.data),
    };
  } catch (err) {
    console.warn('Kombin durumu sorgulanırken hata:', err.message || err);
    return null;
  }
};


// --- İleri tarihli kombin planı (migration 003: outfit_plans) ---

// Bir güne en fazla bir plan: o güne ait eski plan varsa yerini yenisi alır.
// dateStr: 'YYYY-MM-DD' (yerel tarih). Dönen değer: plan satırı.
export const planOutfit = async (outfitId, dateStr) => {
  if (!isSupabaseConfigured()) return null;
  if (!outfitId || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) {
    throw new Error('Geçersiz kombin ya da tarih');
  }
  if (dateStr < todayLocal()) {
    throw new Error('Geçmiş bir tarihe plan yapılamaz');
  }

  // Not: upsert kullanılamıyor; outfit_plans'ta UPDATE politikası yok (markOutfitWorn'daki RLS dersi).
  // Bu yüzden sil → ekle yapılıyor; ekleme başarısız olursa silinen eski plan geri yüklenir,
  // böylece arada bağlantı koparsa kullanıcının o günkü planı kaybolmaz.
  let previous = null;
  try {
    const { data: old, error: oldErr } = await supabase
      .from('outfit_plans')
      .select('outfit_id, planned_on')
      .eq('planned_on', dateStr)
      .maybeSingle();
    if (oldErr) throw oldErr;
    previous = old;

    if (previous) {
      const { error: delErr } = await supabase.from('outfit_plans').delete().eq('planned_on', dateStr);
      if (delErr) throw delErr;
    }

    const { data, error } = await supabase
      .from('outfit_plans')
      .insert([{ outfit_id: outfitId, planned_on: dateStr }])
      .select('id, planned_on, outfit_id, outfits(*)')
      .single();
    if (error) {
      if (previous) {
        const { error: restoreErr } = await supabase.from('outfit_plans').insert([previous]);
        if (restoreErr) console.warn('Eski plan geri yüklenemedi:', restoreErr.message || restoreErr);
      }
      throw error;
    }
    return data;
  } catch (err) {
    console.warn('Kombin planlanırken hata:', err.message || err);
    throw err;
  }
};

export const unplanOutfit = async (planId) => {
  if (!isSupabaseConfigured()) return true;
  const { error } = await supabase.from('outfit_plans').delete().eq('id', planId);
  if (error) {
    console.warn('Plan silinirken hata:', error.message || error);
    throw error;
  }
  return true;
};

// Bugün ve sonrası için planlar, tarihe göre artan.
export const getUpcomingPlans = async () => {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await supabase
    .from('outfit_plans')
    .select('id, planned_on, outfit_id, outfits(*)')
    .gte('planned_on', todayLocal())
    .order('planned_on', { ascending: true });
  if (error) {
    console.warn('Planlar alınırken hata:', error.message || error);
    throw error;
  }
  return data || [];
};

// Belirli bir günün planı (yoksa null). Günün kombini ekranı "bugün için planın var" demek için kullanabilir.
export const getPlanForDate = async (dateStr) => {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase
    .from('outfit_plans')
    .select('id, planned_on, outfit_id, outfits(*)')
    .eq('planned_on', dateStr)
    .maybeSingle();
  if (error) {
    console.warn('Günün planı alınırken hata:', error.message || error);
    throw error;
  }
  return data;
};
