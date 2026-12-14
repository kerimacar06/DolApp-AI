// Gardırop kategorileri kıyafetin TÜRÜNE göredir. Kayıtlı veri değişmez: dış giyim
// veritabanında ayrı kalır (kombin motoru ve avatar kullanır), burada Üst Giyim içinde gösterilir.
export const WARDROBE_GROUPS = [
  { id: 'top', label: 'Üst Giyim', hint: 'Tişört, gömlek, kazak, ceket', cover: 'demo-hoodie' },
  { id: 'bottom', label: 'Alt Giyim', hint: 'Pantolon, şort, etek', cover: 'demo-jeans' },
  { id: 'shoes', label: 'Ayakkabı', hint: 'Tüm ayakkabılar', cover: 'demo-white' },
  { id: 'accessory', label: 'Aksesuar', hint: 'Şapka, gözlük, saat, takı', cover: 'demo-cap' },
];

export const groupOf = (item) => (item?.category === 'outerwear' ? 'top' : item?.category);

// Sıra önemli: "kot şort" şorttur, "kot ceket" cekettir, "gömlek elbise" elbisedir.
const TYPES = {
  top: [
    ['Elbise', /elbise|tulum/],
    ['Tişört', /tişört|t-?shirt|polo|atlet|body|crop/],
    ['Gömlek', /gömlek|bluz|tunik/],
    ['Kazak ve sweatshirt', /kazak|sweat|kapüşon|hoodie|triko|süveter|hırka/],
  ],
  bottom: [
    ['Şort', /şort|bermuda|kapri/],
    ['Etek', /etek/],
    ['Pantolon', /pantolon|kot|jean|eşofman|chino|jogger|tayt|kargo/],
  ],
  accessory: [
    ['Şapka', /şapka|bere|kasket|\bkep/],
    ['Gözlük', /gözlü/],
    ['Saat', /saat/],
    ['Takı', /takı|kolye|küpe|yüzük|bileklik|bilezik|broş|zincir/],
    ['Çanta', /çanta|cüzdan/],
    ['Kemer', /kemer/],
    ['Atkı ve eldiven', /atkı|şal|fular|eldiven/],
  ],
};
// Where an accessory is worn. Two pieces can be worn together unless they share a place.
const SLOTS = [
  ['hat', /şapka|bere|kasket|\bkep|\bcap\b/],
  ['glasses', /gözlü|glass/],
  ['watch', /saat/],
  ['bracelet', /bilek|bilezik|halhal/],
  ['ring', /yüzük/],
  ['earrings', /küpe/],
  ['necklace', /kolye|zincir|madalyon|takı/],
  ['belt', /kemer/],
  ['scarf', /atkı|şal|fular/],
  ['gloves', /eldiven/],
  ['bag', /çanta/],
];
export const accessorySlot = (item) => {
  const name = (item?.subcategory || '').toLocaleLowerCase('tr-TR');
  return SLOTS.find(([, words]) => words.test(name))?.[0] || 'other';
};

// Dresses the avatar: replaces only what cannot be worn together with the new piece.
// One top, one coat and one pair of shoes, but any number of different accessories.
export const putOn = (items, item) => {
  if (items.some((c) => c.id === item.id)) return items;
  const clash = (c) =>
    c.category === item.category &&
    (item.category !== 'accessory' || accessorySlot(c) === accessorySlot(item));
  const at = items.findIndex(clash);
  if (at < 0) return [...items, item];
  return items.filter((c, i) => i === at || !clash(c)).map((c) => (clash(c) ? item : c));
};
export const OUTERWEAR = 'Ceket ve mont';
export const OTHER = 'Diğer';

export const typeOf = (item) => {
  if (item?.category === 'outerwear') return OUTERWEAR;
  const name = (item?.subcategory || '').toLocaleLowerCase('tr-TR');
  const found = (TYPES[item?.category] || []).find(([, words]) => words.test(name));
  return found ? found[0] : OTHER;
};

// Grupta gerçekten bulunan türler, sabit sırayla. Tek tür varsa seçim satırına gerek yok.
export const typesIn = (clothes, group) => {
  if (!TYPES[group]) return [];
  const present = new Set(clothes.filter((c) => groupOf(c) === group).map(typeOf));
  const order = [...TYPES[group].map(([label]) => label), OUTERWEAR, OTHER];
  const types = order.filter((label) => present.has(label));
  return types.length > 1 ? types : [];
};
