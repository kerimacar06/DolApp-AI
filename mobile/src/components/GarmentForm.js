import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Check } from 'lucide-react-native';
import { StyleSheet, Text, View, TextInput, TouchableOpacity } from 'react-native';
import { PATTERN_OPTIONS } from '../theme';
import {
  ALL_SEASONS,
  ALL_STYLES,
  normalizeSeasons,
  normalizeStyles,
  isAllSeasons,
} from '../services/garmentTags';

// Kıyafet etiket formu: "Kıyafet Ekle" ekranında ve kayıtlı kıyafeti düzenlerken ortak kullanılır.
// value: { category, subcategory, primary_color, color_hex, secondary_color, secondary_color_hex, pattern, seasons, styles }
// onChange(yeniDeğer) her değişiklikte tüm formu döndürür.

import { CATEGORY_OPTIONS, HEX_REGEX } from '../services/garmentFormData';
export { CATEGORY_OPTIONS, normalizeGarmentForm } from '../services/garmentFormData';
export const SEASON_OPTIONS = [
  { id: 'spring', label: 'İlkbahar' },
  { id: 'summer', label: 'Yaz' },
  { id: 'autumn', label: 'Sonbahar' },
  { id: 'winter', label: 'Kış' },
];

export const STYLE_OPTIONS = [
  { id: 'casual', label: 'Günlük' },
  { id: 'formal', label: 'Şık' },
  { id: 'sporty', label: 'Spor' },
];

const palette = [
  ['Siyah', '#18181A'],
  ['Beyaz', '#FFFFFF'],
  ['Gri', '#9A9A9C'],
  ['Bej', '#DABF9E'],
  ['Kahverengi', '#855638'],
  ['Yeşil', '#196649'],
  ['Mavi', '#3964AD'],
  ['Mor', '#8B61AA'],
  ['Pembe', '#EF9EC6'],
  ['Kırmızı', '#CF3639'],
  ['Sarı', '#EABE4E'],
];

export default function GarmentForm({ value, onChange, disabled = false }) {
  const set = (key, v) => onChange({ ...value, [key]: v });
  const hexValid = HEX_REGEX.test(value?.color_hex || '');
  const secHexValid = HEX_REGEX.test(value?.secondary_color_hex || '');

  const seasons = normalizeSeasons(value?.seasons ?? value?.season);
  const stylesList = normalizeStyles(value?.styles ?? value?.style);
  const isAll = isAllSeasons(seasons);

  const toggleSeason = (seasonId) => {
    if (disabled) return;
    if (seasons.includes(seasonId)) {
      if (seasons.length <= 1) return;
      set(
        'seasons',
        seasons.filter((s) => s !== seasonId),
      );
    } else {
      const next = [...seasons, seasonId];
      set(
        'seasons',
        ALL_SEASONS.filter((s) => next.includes(s)),
      );
    }
  };

  const toggleStyle = (styleId) => {
    if (disabled) return;
    if (stylesList.includes(styleId)) {
      if (stylesList.length <= 1) return;
      set(
        'styles',
        stylesList.filter((s) => s !== styleId),
      );
    } else {
      const next = [...stylesList, styleId];
      set(
        'styles',
        ALL_STYLES.filter((s) => next.includes(s)),
      );
    }
  };

  const [open, setOpen] = useState(null);
  function row(key, title, summary, children, color) {
    const expanded = open === key;
    const Arrow = expanded ? ChevronUp : ChevronDown;
    return (
      <View style={styles.section}>
        <TouchableOpacity
          disabled={disabled}
          style={styles.row}
          accessibilityState={{ expanded }}
          onPress={() => setOpen(expanded ? null : key)}
        >
          <Text style={styles.label}>{title}</Text>
          {!!color && <View style={[styles.dot, { backgroundColor: color }]} />}
          <Text style={styles.value} numberOfLines={1}>
            {summary}
          </Text>
          <Arrow size={15} color="#69616B" />
        </TouchableOpacity>
        {expanded && <View style={styles.group}>{children}</View>}
      </View>
    );
  }
  function chips(options, selected, action, multi = false) {
    return options.map((o) => {
      const active = selected.includes(o.id);
      return (
        <TouchableOpacity
          key={o.id}
          style={[styles.pill, active && styles.active]}
          disabled={disabled}
          onPress={() => {
            action(o.id);
            if (!multi) setOpen(null);
          }}
        >
          <Text style={{ color: active ? 'white' : '#28252A', fontSize: 13 }}>{o.label}</Text>
        </TouchableOpacity>
      );
    });
  }
  function colorRow(secondary) {
    const key = secondary ? 'secondary_color' : 'primary_color',
      hex = secondary ? 'secondary_color_hex' : 'color_hex';
    const valid = secondary ? secHexValid : hexValid;
    const pick = (name, code) => onChange({ ...value, [key]: name, [hex]: code });
    return row(
      key,
      secondary ? 'İkinci renk' : 'Ana renk',
      value[key] || (secondary ? 'Yok' : 'Seç'),
      <>
        {palette.map(([name, code]) => (
          <TouchableOpacity
            accessibilityLabel={name}
            disabled={disabled}
            key={name}
            onPress={() => pick(name, code)}
            style={[styles.swatch, { backgroundColor: code }]}
          >
            {value[hex] === code && <Check size={16} color={name === 'Beyaz' ? 'black' : 'white'} />}
          </TouchableOpacity>
        ))}
        <View style={styles.inputs}>
          <TextInput
            placeholder="Renk adı"
            editable={!disabled}
            value={value[key] || ''}
            onChangeText={(v) => {
              const found = palette.find(
                ([n]) => n.toLocaleLowerCase('tr-TR') === v.trim().toLocaleLowerCase('tr-TR'),
              );
              pick(v, found?.[1] || value[hex]);
            }}
            style={[styles.input, { flex: 1 }]}
          />
          <TextInput
            placeholder="#RRGGBB"
            editable={!disabled}
            maxLength={7}
            autoCapitalize="characters"
            value={value[hex] || ''}
            onChangeText={(v) => set(hex, v.trim())}
            style={[styles.input, { width: 104 }]}
          />
          {secondary && (
            <TouchableOpacity onPress={() => pick('', '')}>
              <Text>Sil</Text>
            </TouchableOpacity>
          )}
        </View>
      </>,
      valid && (!secondary || value[key]) ? value[hex] : null,
    );
  }
  const labels = (opts, ids) =>
    opts
      .filter((o) => ids.includes(o.id))
      .map((o) => o.label)
      .join(', ');
  return (
    <View>
      <TextInput
        style={styles.input}
        accessibilityLabel="Kıyafet türü"
        placeholder="Kıyafet adı · Örn. Triko kazak"
        value={value.subcategory}
        editable={!disabled}
        onChangeText={(v) => set('subcategory', v)}
      />
      {row(
        'category',
        'Kategori',
        labels(CATEGORY_OPTIONS, [value.category]),
        chips(CATEGORY_OPTIONS, [value.category], (id) => set('category', id)),
      )}
      {colorRow(false)}
      {colorRow(true)}
      {row(
        'pattern',
        'Desen',
        labels(PATTERN_OPTIONS, [value.pattern]),
        chips(PATTERN_OPTIONS, [value.pattern], (id) => set('pattern', id)),
      )}
      {row(
        'seasons',
        'Mevsim',
        isAll ? 'Dört mevsim' : labels(SEASON_OPTIONS, seasons),
        <>
          <TouchableOpacity
            disabled={disabled}
            style={[styles.pill, isAll && styles.active]}
            onPress={() => set('seasons', [...ALL_SEASONS])}
          >
            <Text style={{ color: isAll ? 'white' : 'black', fontSize: 13 }}>Dört mevsim</Text>
          </TouchableOpacity>
          {chips(
            SEASON_OPTIONS,
            isAll ? [] : seasons,
            (id) => (isAll ? set('seasons', [id]) : toggleSeason(id)),
            true,
          )}
        </>,
      )}
      {row(
        'styles',
        'Tarz',
        labels(STYLE_OPTIONS, stylesList),
        chips(STYLE_OPTIONS, stylesList, toggleStyle, true),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5DFE6' },
  row: { minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontWeight: '600', fontSize: 14, color: '#221B25', marginRight: 'auto' },
  value: { fontSize: 14, color: '#605664', flexShrink: 1 },
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingBottom: 12 },
  inputs: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 7 },
  input: {
    backgroundColor: '#F5F2F6',
    color: '#221C25',
    paddingHorizontal: 13,
    height: 46,
    borderRadius: 14,
    fontSize: 14,
  },
  dot: { height: 17, width: 17, borderRadius: 10, borderWidth: 1, borderColor: '#0001' },
  swatch: {
    height: 34,
    width: 34,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#0002',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: { borderRadius: 22, backgroundColor: '#F5F2F6', paddingHorizontal: 13, paddingVertical: 10 },
  active: { backgroundColor: '#201B23' },
});
