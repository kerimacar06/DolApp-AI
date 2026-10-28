// Kıyafetin mevsim ve tarz etiketleri. Bir kıyafet birden fazla mevsime ve tarza ait olabilir
// (ör. kazak: sonbahar + kış). Veritabanında `seasons` ve `styles` dizileri tutulur; eski kayıtlarda
// yalnızca tekil `season` / `style` sütunu olabilir, okuma fonksiyonları ikisini de anlar.

export const ALL_SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const ALL_STYLES = ['casual', 'formal', 'sporty'];

const pick = (list, allowed) => {
  const set = new Set(
    (Array.isArray(list) ? list : [list])
      .filter((v) => typeof v === 'string')
      .map((v) => v.toLowerCase().trim())
  );
  // Sabit sırayla döner (ör. her zaman ilkbahar → kış)
  return allowed.filter((v) => set.has(v));
};

// Geçersizleri atar; boş kalırsa dört mevsim sayılır. 'all_season' dört mevsim demektir.
export const normalizeSeasons = (list) => {
  const raw = Array.isArray(list) ? list : [list];
  if (raw.some((v) => typeof v === 'string' && v.toLowerCase().trim() === 'all_season')) return [...ALL_SEASONS];
  const seasons = pick(raw, ALL_SEASONS);
  return seasons.length ? seasons : [...ALL_SEASONS];
};

// Geçersizleri atar; boş kalırsa günlük sayılır.
export const normalizeStyles = (list) => {
  const styles = pick(list, ALL_STYLES);
  return styles.length ? styles : ['casual'];
};

// Kayıtlı kıyafetin mevsimleri (yeni dizi yoksa eski tekil sütundan)
export const getSeasons = (cloth) =>
  normalizeSeasons(Array.isArray(cloth?.seasons) && cloth.seasons.length ? cloth.seasons : cloth?.season);

// Kayıtlı kıyafetin tarzları (yeni dizi yoksa eski tekil sütundan)
export const getStyles = (cloth) =>
  normalizeStyles(Array.isArray(cloth?.styles) && cloth.styles.length ? cloth.styles : cloth?.style);

export const isAllSeasons = (seasons) => ALL_SEASONS.every((s) => seasons.includes(s));

// Eski tekil sütunlar da dolu kalsın diye: dört mevsimse 'all_season', değilse ilki
export const legacySeason = (seasons) => {
  const list = normalizeSeasons(seasons);
  return isAllSeasons(list) ? 'all_season' : list[0];
};

export const legacyStyle = (styles) => normalizeStyles(styles)[0];
