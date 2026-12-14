import { PATTERN_OPTIONS } from '../theme';
import { normalizeSeasons, normalizeStyles, legacySeason, legacyStyle } from './garmentTags';
export const CATEGORY_OPTIONS = [
  { id: 'top', label: 'Üst' },
  { id: 'bottom', label: 'Alt' },
  { id: 'outerwear', label: 'Dış Giyim' },
  { id: 'shoes', label: 'Ayakkabı' },
  { id: 'accessory', label: 'Aksesuar' },
];

export const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;

// Kaydetmeden önce çağrılır; geçersiz alanları güvenli varsayılana çeker.
export const normalizeGarmentForm = (form) => {
  const secColor = (form?.secondary_color || '').trim();
  const secHex = HEX_REGEX.test(form?.secondary_color_hex || '') ? form.secondary_color_hex : null;
  const seasons = normalizeSeasons(form?.seasons ?? form?.season);
  const styles = normalizeStyles(form?.styles ?? form?.style);

  return {
    category: CATEGORY_OPTIONS.some((o) => o.id === form?.category) ? form.category : 'top',
    subcategory: (form?.subcategory || '').trim() || 'Genel Parça',
    primary_color: (form?.primary_color || '').trim() || 'Standart',
    color_hex: HEX_REGEX.test(form?.color_hex || '') ? form.color_hex : '#9CA3AF',
    secondary_color: secColor || null,
    secondary_color_hex: secColor && secHex ? secHex : null,
    pattern: PATTERN_OPTIONS.some((o) => o.id === form?.pattern) ? form.pattern : 'solid',
    seasons,
    styles,
    season: legacySeason(seasons),
    style: legacyStyle(styles),
  };
};
