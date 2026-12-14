export const INITIAL_GARMENT_FORM = {
  category: 'top',
  subcategory: '',
  primary_color: '',
  color_hex: '#3B82F6',
  secondary_color: '',
  secondary_color_hex: '',
  pattern: 'solid',
  seasons: ['spring', 'summer', 'autumn', 'winter'],
  styles: ['casual'],
};

export const CATEGORY_LABELS = {
  top: 'Üst Giyim',
  bottom: 'Alt Giyim',
  outerwear: 'Dış Giyim',
  shoes: 'Ayakkabı',
  accessory: 'Aksesuar',
  other: 'Kıyafet',
};

// Kumaş deseni. Çok renkli kıyafetlerde ana renk + ikincil renk + desen birlikte tutulur.
export const PATTERN_OPTIONS = [
  { id: 'solid', label: 'Düz' },
  { id: 'striped', label: 'Çizgili' },
  { id: 'plaid', label: 'Ekose / Kareli' },
  { id: 'colorblock', label: 'Parçalı Renk' },
  { id: 'patterned', label: 'Desenli / Baskılı' },
];

export const PATTERN_LABELS = Object.fromEntries(PATTERN_OPTIONS.map((o) => [o.id, o.label]));
