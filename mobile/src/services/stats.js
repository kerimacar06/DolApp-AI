// Gardırop istatistikleri: kıyafet listesi ve giyim geçmişinden (outfit_wears + outfits) hesaplanır.
// Saf fonksiyon; veritabanına erişmez, bu yüzden kolayca test edilir.

const DAY_MS = 24 * 60 * 60 * 1000;

const parseLocalDate = (yyyyMmDd) => {
  const [y, m, d] = String(yyyyMmDd).split('-').map(Number);
  return new Date(y, m - 1, d);
};

const startOfToday = (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate());

/**
 * @param {Array} clothes  Gardıroptaki kıyafetler
 * @param {Array} wears    getWearHistory() sonucu: [{ worn_on: 'YYYY-MM-DD', outfits: { item_ids } }]
 * @param {Date}  now      Test için dışarıdan verilebilir
 */
export const computeWardrobeStats = (clothes = [], wears = [], now = new Date()) => {
  const today = startOfToday(now);
  const byId = new Map(clothes.map((c) => [c.id, c]));

  const wearCount = new Map();   // kıyafet id → kaç gün giyildi
  const lastWorn = new Map();    // kıyafet id → en son giyildiği tarih
  const wornDays = new Set();
  let wearsLast30 = 0;

  for (const w of wears) {
    const date = parseLocalDate(w.worn_on);
    const daysAgo = Math.round((today - date) / DAY_MS);
    if (daysAgo < 0) continue; // ileri tarihli kayıtlar istatistiğe girmez
    wornDays.add(w.worn_on);
    if (daysAgo < 30) wearsLast30 += 1;

    for (const id of w.outfits?.item_ids || []) {
      if (!byId.has(id)) continue; // silinmiş kıyafet
      wearCount.set(id, (wearCount.get(id) || 0) + 1);
      if (!lastWorn.has(id) || lastWorn.get(id) < date) lastWorn.set(id, date);
    }
  }

  const mostWorn = [...wearCount.entries()]
    // Eşit sayıda giyilenlerde daha yakın zamanda giyilen önce gelir
    .sort((a, b) => b[1] - a[1] || lastWorn.get(b[0]) - lastWorn.get(a[0]))
    .slice(0, 5)
    .map(([id, count]) => ({ cloth: byId.get(id), count }));

  // 30 gündür giyilmeyen: hiç giyilmemiş ya da son giyilişi 30 günden eski.
  // Son 30 günde eklenen kıyafetler haksız yere listelenmesin diye atlanır.
  const notWorn30 = clothes.filter((c) => {
    const addedDaysAgo = c.created_at ? (today - startOfToday(new Date(c.created_at))) / DAY_MS : Infinity;
    if (addedDaysAgo < 30) return false;
    const last = lastWorn.get(c.id);
    return !last || (today - last) / DAY_MS >= 30;
  });

  const byCategory = {};
  for (const c of clothes) byCategory[c.category] = (byCategory[c.category] || 0) + 1;

  // En çok giyilen renk: giyilen parçaların renklerine göre (giyim sayısıyla ağırlıklı)
  const colorCount = new Map();
  for (const [id, count] of wearCount.entries()) {
    const color = (byId.get(id)?.primary_color || '').trim();
    if (color) colorCount.set(color, (colorCount.get(color) || 0) + count);
  }
  const topColorEntry = [...colorCount.entries()].sort((a, b) => b[1] - a[1])[0] || null;

  return {
    totalItems: clothes.length,
    byCategory,
    totalWearDays: wornDays.size,
    wearsLast30,
    mostWorn,
    notWorn30,
    notWorn30Ratio: clothes.length ? notWorn30.length / clothes.length : 0,
    topColor: topColorEntry ? { name: topColorEntry[0], count: topColorEntry[1] } : null,
  };
};
