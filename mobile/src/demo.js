// Bundled examples stay local. The database and upload pipeline only handle user garments.
const samples = [
  ['green','top','Örgü kazak','Yeşil','#176046','casual',require('../assets/style/green.png')],
  [
    'hoodie',
    'top',
    'Kapüşonlu sweatshirt',
    'Lila',
    '#9474A3',
    'casual',
    require('../assets/style/hoodie.png'),
  ],
  ['polo', 'top', 'Polo yaka', 'Mürdüm', '#592443', 'formal', require('../assets/style/polo.png')],
  [
    'summer',
    'top',
    'Çiçekli gömlek',
    'Krem',
    '#F1DAB2',
    'casual',
    require('../assets/style/summer.png'),
  ],
  [
    'joggers',
    'bottom',
    'Eşofman altı',
    'Siyah',
    '#222222',
    'sporty',
    require('../assets/style/joggers.png'),
  ],
  [
    'chinos',
    'bottom',
    'Chino pantolon',
    'Bej',
    '#B89264',
    'formal',
    require('../assets/style/chinos.png'),
  ],
  ['jeans', 'bottom', 'Kot pantolon', 'Mavi', '#48658F', 'casual', require('../assets/style/jeans.png')],
  [
    'silver',
    'shoes',
    'Koşu ayakkabısı',
    'Gri',
    '#ABABAB',
    'sporty',
    require('../assets/style/silver.png'),
  ],
  ['black', 'shoes', 'Deri sneaker', 'Siyah', '#202020', 'formal', require('../assets/style/black.png')],
  [
    'white',
    'shoes',
    'Beyaz sneaker',
    'Beyaz',
    '#FFFFFF',
    'casual',
    require('../assets/style/white.png'),
  ],
  ['cap', 'accessory', 'Şapka', 'Siyah', '#121212', 'sporty', require('../assets/style/cap.png')],
  [
    'shades',
    'accessory',
    'Güneş gözlüğü',
    'Siyah',
    '#191919',
    'casual',
    require('../assets/style/shades.png'),
  ],
  [
    'jacket',
    'outerwear',
    'Bomber ceket',
    'Camel',
    '#B9936A',
    'casual',
    require('../assets/style/jacket.png'),
  ],
];

export const demoClothes = samples.map(
  ([key, category, subcategory, primary_color, color_hex, style, asset]) => ({
    id: 'demo-' + key,
    category,
    subcategory,
    primary_color,
    color_hex,
    asset,
    styles: [style],
    pattern: key === 'summer' ? 'patterned' : 'solid',
    seasons: ['summer', 'shades', 'cap', 'polo', 'white'].includes(key)
      ? ['spring', 'summer']
      : ['spring', 'autumn', 'winter'],
  }),
);

export const garmentImage = (item) => item.asset || { uri: item.thumb_url || item.image_url };

export function sampleLook(clothes) {
  const items = ['hoodie', 'joggers', 'silver', 'cap', 'shades'].map((key) =>
    clothes.find((c) => c.id === 'demo-' + key),
  );
  if (!items.every(Boolean)) return null;
  return {
    title: 'Lila ve siyah',
    selectedItems: items,
    source: 'demo',
    color_reasoning:
      'Siyah parçalar lila sweatshirt’ü öne çıkarıyor. Gümüş tonları kombine ışık katıyor.',
  };
}
