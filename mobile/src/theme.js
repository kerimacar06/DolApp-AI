export const INITIAL_GARMENT_FORM = {
  category: 'top',
  subcategory: '',
  primary_color: '',
  color_hex: '#3B82F6',
  season: 'all_season',
  style: 'casual',
};

export const CATEGORIES = [
  { id: 'all', label: 'Tümü' },
  { id: 'top', label: 'Üst Giyim' },
  { id: 'bottom', label: 'Alt Giyim' },
  { id: 'outerwear', label: 'Dış Giyim' },
  { id: 'shoes', label: 'Ayakkabı' },
  { id: 'accessory', label: 'Aksesuar' },
];

export const CATEGORY_LABELS = {
  top: 'Üst Giyim',
  bottom: 'Alt Giyim',
  outerwear: 'Dış Giyim',
  shoes: 'Ayakkabı',
  accessory: 'Aksesuar',
  other: 'Kıyafet',
};
