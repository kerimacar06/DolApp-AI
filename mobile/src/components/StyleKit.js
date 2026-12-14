import React from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { House, Plus, Bookmark, Shirt, ArrowLeft, CalendarDays } from 'lucide-react-native';

export const ink = '#111012';
export const lilac = '#EDB9FA';
export const paper = '#F1F0F1';
export const display = { fontFamily: 'Abril', color: ink, letterSpacing: -1 };

export function Round({ icon: Icon, label, onPress, active, children }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[s.round, active && { backgroundColor: lilac }]}
    >
      {Icon ? <Icon size={21} color={ink} strokeWidth={1.8} /> : children}
    </TouchableOpacity>
  );
}

const tabs = [
  ['outfit', House, 'Kombinim'],
  ['wardrobe', Shirt, 'Gardırobum'],
  ['history', Bookmark, 'Geçmiş ve favoriler'],
  ['add', Plus, 'Kıyafet ekle'],
];

export function Navigation({ active, go, busy }) {
  return (
    <View style={s.nav}>
      {tabs.map(([id, Icon, label]) => (
        <TouchableOpacity
          key={id}
          accessibilityRole="tab"
          accessibilityLabel={label}
          accessibilityState={{ selected: active === id }}
          onPress={() => go(id)}
          style={[s.tab, active === id && { backgroundColor: lilac }]}
        >
          <Icon size={24} color={active === id ? ink : 'white'} strokeWidth={1.75} />
          {id === 'add' && busy && <View style={s.dot} />}
        </TouchableOpacity>
      ))}
    </View>
  );
}

export function Header({ active, go, name, image, onProfile, progress }) {
  if (active === 'outfit') return null;
  if (active !== 'wardrobe')
    return (
      <View style={s.row}>
        <Round icon={ArrowLeft} label="Gardıroba dön" onPress={() => go('wardrobe')} />
        <Text style={[display, { fontSize: 26 }]}>{active === 'add' ? 'Kıyafet ekle' : 'Geçmişim'}</Text>
        <View style={{ width: 44 }} />
      </View>
    );
  return (
    <View style={s.row}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Profilim"
        onPress={onProfile}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <Image source={image} style={{ width: 52, height: 52, borderRadius: 26 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 12, color: '#555157' }}>Merhaba</Text>
          <Text numberOfLines={1} style={{ fontWeight: '800', fontSize: 16, color: ink }}>
            {progress || name || 'Adını ekle'}
          </Text>
        </View>
      </TouchableOpacity>
      <Round icon={CalendarDays} label="Geçmiş ve planlar" onPress={() => go('history')} />
      <Round icon={Plus} label="Kıyafet ekle" onPress={() => go('add')} />
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  round: {
    width: 46,
    height: 46,
    borderRadius: 25,
    backgroundColor: '#E6E4E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nav: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginVertical: 9,
    borderRadius: 50,
    backgroundColor: '#080709',
    padding: 5,
  },
  tab: { alignItems: 'center', justifyContent: 'center', height: 56, borderRadius: 40, flex: 1 },
  dot: {
    position: 'absolute',
    right: 15,
    top: 12,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#FA7963',
  },
});
