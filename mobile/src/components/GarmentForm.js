import React from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity } from 'react-native';
import { PATTERN_OPTIONS } from '../theme';

// Kıyafet etiket formu: "Kıyafet Ekle" ekranında ve kayıtlı kıyafeti düzenlerken ortak kullanılır.
// value: { category, subcategory, primary_color, color_hex, secondary_color, secondary_color_hex, pattern, season, style }
// onChange(yeniDeğer) her değişiklikte tüm formu döndürür.

export const CATEGORY_OPTIONS = [
  { id: 'top', label: 'Üst' },
  { id: 'bottom', label: 'Alt' },
  { id: 'outerwear', label: 'Dış Giyim' },
  { id: 'shoes', label: 'Ayakkabı' },
  { id: 'accessory', label: 'Aksesuar' },
];

export const SEASON_OPTIONS = [
  { id: 'all_season', label: 'Dört Mevsim' },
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

const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;

const PillGroup = ({ options, selected, onSelect, disabled }) => (
  <View style={styles.pillGroup}>
    {options.map((opt) => {
      const active = selected === opt.id;
      return (
        <TouchableOpacity
          key={opt.id}
          style={[styles.pill, active && styles.pillActive]}
          onPress={() => onSelect(opt.id)}
          disabled={disabled}
          accessibilityRole="radio"
          accessibilityState={{ selected: active }}
        >
          <Text style={[styles.pillText, active && styles.pillTextActive]}>{opt.label}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

export default function GarmentForm({ value, onChange, disabled = false }) {
  const set = (key, v) => onChange({ ...value, [key]: v });
  const hexValid = HEX_REGEX.test(value.color_hex || '');
  const secHexValid = HEX_REGEX.test(value.secondary_color_hex || '');

  return (
    <View>
      <Text style={styles.label}>Kıyafet Türü / Tanımı</Text>
      <TextInput
        style={styles.input}
        value={value.subcategory}
        onChangeText={(t) => set('subcategory', t)}
        placeholder="Örn: Lacivert Triko Kazak"
        editable={!disabled}
      />

      <Text style={styles.label}>Kategori</Text>
      <PillGroup options={CATEGORY_OPTIONS} selected={value.category} onSelect={(v) => set('category', v)} disabled={disabled} />

      <View style={styles.row}>
        <View style={styles.colorNameCol}>
          <Text style={styles.label}>Ana Renk</Text>
          <TextInput
            style={styles.input}
            value={value.primary_color}
            onChangeText={(t) => set('primary_color', t)}
            placeholder="Örn: Lacivert"
            editable={!disabled}
          />
        </View>
        <View style={styles.hexCol}>
          <Text style={styles.label}>Hex Kodu</Text>
          <View style={styles.hexInputRow}>
            <View style={[styles.swatch, { backgroundColor: hexValid ? value.color_hex : '#E2E8F0' }]} />
            <TextInput
              style={[styles.input, styles.hexInput, !hexValid && value.color_hex ? styles.inputInvalid : null]}
              value={value.color_hex}
              onChangeText={(t) => set('color_hex', t.trim())}
              placeholder="#1B2A4A"
              autoCapitalize="characters"
              maxLength={7}
              editable={!disabled}
            />
          </View>
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.colorNameCol}>
          <Text style={styles.label}>İkincil Renk (varsa)</Text>
          <TextInput
            style={styles.input}
            value={value.secondary_color || ''}
            onChangeText={(t) => set('secondary_color', t)}
            placeholder="Örn: Beyaz"
            editable={!disabled}
          />
        </View>
        <View style={styles.hexCol}>
          <Text style={styles.label}>Hex Kodu</Text>
          <View style={styles.hexInputRow}>
            <View
              style={[
                styles.swatch,
                secHexValid
                  ? { backgroundColor: value.secondary_color_hex }
                  : styles.swatchEmpty,
              ]}
            />
            <TextInput
              style={[
                styles.input,
                styles.hexInput,
                !secHexValid && value.secondary_color_hex ? styles.inputInvalid : null,
              ]}
              value={value.secondary_color_hex || ''}
              onChangeText={(t) => set('secondary_color_hex', t.trim())}
              placeholder="#FFFFFF"
              autoCapitalize="characters"
              maxLength={7}
              editable={!disabled}
            />
          </View>
        </View>
      </View>

      <Text style={styles.label}>Desen</Text>
      <PillGroup
        options={PATTERN_OPTIONS}
        selected={value.pattern || 'solid'}
        onSelect={(v) => set('pattern', v)}
        disabled={disabled}
      />

      <Text style={styles.label}>Mevsim</Text>
      <PillGroup options={SEASON_OPTIONS} selected={value.season} onSelect={(v) => set('season', v)} disabled={disabled} />

      <Text style={styles.label}>Tarz</Text>
      <PillGroup options={STYLE_OPTIONS} selected={value.style} onSelect={(v) => set('style', v)} disabled={disabled} />
    </View>
  );
}

// Kaydetmeden önce çağrılır; geçersiz alanları güvenli varsayılana çeker.
export const normalizeGarmentForm = (form) => {
  const secColor = (form.secondary_color || '').trim();
  const secHex = HEX_REGEX.test(form.secondary_color_hex || '') ? form.secondary_color_hex : null;
  return {
    category: CATEGORY_OPTIONS.some((o) => o.id === form.category) ? form.category : 'top',
    subcategory: (form.subcategory || '').trim() || 'Genel Parça',
    primary_color: (form.primary_color || '').trim() || 'Standart',
    color_hex: HEX_REGEX.test(form.color_hex || '') ? form.color_hex : '#9CA3AF',
    secondary_color: secColor || null,
    secondary_color_hex: secColor && secHex ? secHex : null,
    pattern: PATTERN_OPTIONS.some((o) => o.id === form.pattern) ? form.pattern : 'solid',
    season: SEASON_OPTIONS.some((o) => o.id === form.season) ? form.season : 'all_season',
    style: STYLE_OPTIONS.some((o) => o.id === form.style) ? form.style : 'casual',
  };
};

const styles = StyleSheet.create({
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  inputInvalid: {
    borderColor: '#F59E0B',
  },
  row: {
    flexDirection: 'row',
  },
  colorNameCol: {
    flex: 1,
    marginRight: 8,
  },
  hexCol: {
    width: 128,
  },
  hexInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginRight: 6,
  },
  swatchEmpty: {
    backgroundColor: '#F1F5F9',
    borderStyle: 'dashed',
  },
  hexInput: {
    flex: 1,
  },
  pillGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4,
  },
  pill: {
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginRight: 6,
    marginBottom: 6,
  },
  pillActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  pillText: {
    fontSize: 12,
    lineHeight: 16,
    color: '#475569',
  },
  pillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
