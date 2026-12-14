import React, { useState } from 'react';
import { View, Text, Image, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Plus, X, Rotate3D, ChevronRight, Check } from 'lucide-react-native';
import { ink, lilac, Round } from './StyleKit';
import Avatar from '../avatar/Avatar';
import { CATEGORY_LABELS } from '../theme';
import { garmentImage } from '../demo';
import { putOn } from '../services/garmentTypes';

export default function LookStudio({
  items,
  profile,
  clothes,
  onChangeItems,
  onRemoveItem,
  onOpenAddPicker,
  onOpenItemPicker,
  actionLoading,
}) {
  // The part of the body that the sheet below shows clothes for.
  const [part, setPart] = useState(null);
  const category = part || items[0]?.category || 'top';
  const accessory = category === 'accessory';
  const worn = items.filter((c) => c.category === category);
  const index = items.indexOf(worn[0]);
  const choices = clothes.filter((c) => c.category === category);
  const isWorn = (c) => items.some((i) => i.id === c.id);
  const last = items.length < 2;
  const choose = (c) => {
    if (!isWorn(c)) onChangeItems(putOn(items, c));
    // Accessories go on and off one by one. Other clothes are swapped.
    else if (accessory && !last) onChangeItems(items.filter((i) => i.id !== c.id));
  };
  return (
    <>
      <View style={{ flex: 1, minHeight: 190 }}>
        <View style={{ flex: 1, marginRight: 40 }}>
          <Avatar profile={profile} items={items} onPick={setPart} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 9, bottom: 10 }}>
          <Rotate3D size={23} color="#746B79" />
        </View>
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={s.rail}
          contentContainerStyle={{ gap: 7, paddingVertical: 4 }}
        >
          {items.map((item) => (
            <TouchableOpacity
              key={item.id}
              accessibilityLabel={item.subcategory}
              accessibilityState={{ selected: item.category === category }}
              onPress={() => setPart(item.category)}
              style={[s.thumb, item.category === category && s.selected]}
            >
              <Image source={garmentImage(item)} resizeMode="contain" style={s.image} />
            </TouchableOpacity>
          ))}
          <Round icon={Plus} label="Parça ekle" onPress={() => onOpenAddPicker()} />
        </ScrollView>
      </View>
      <View style={s.sheet}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15 }}>
            <Text style={{ fontFamily: 'Serif', fontSize: 20, color: ink, flex: 1 }}>
              {CATEGORY_LABELS[category]}
            </Text>
            <TouchableOpacity
              style={s.link}
              onPress={() =>
                accessory || index < 0 ? onOpenAddPicker(category) : onOpenItemPicker(index)
              }
            >
              <Text style={{ fontSize: 12, fontWeight: '600' }}>Tümü</Text>
              <ChevronRight size={16} color={ink} />
            </TouchableOpacity>
            {!accessory && worn.length > 0 && (
              <TouchableOpacity
                style={[s.link, last && { opacity: 0.35 }]}
                disabled={actionLoading || last}
                onPress={() => onRemoveItem(index)}
                accessibilityLabel="Üzerimden çıkar"
              >
                <X size={16} color={ink} />
                <Text style={{ fontSize: 12 }}>Çıkar</Text>
              </TouchableOpacity>
            )}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            key={category}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}
          >
            {choices.map((c) => (
              <TouchableOpacity
                key={c.id}
                disabled={actionLoading}
                style={[s.choice, isWorn(c) && s.selected]}
                accessibilityState={{ selected: isWorn(c) }}
                onPress={() => choose(c)}
              >
                <Image
                  source={garmentImage(c)}
                  style={{ height: 55, width: '100%' }}
                  resizeMode="contain"
                />
                <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600' }}>
                  {c.subcategory}
                </Text>
                {accessory && isWorn(c) && (
                  <View style={s.check}>
                    <Check size={11} color={ink} strokeWidth={3} />
                  </View>
                )}
              </TouchableOpacity>
            ))}
            {!choices.length && <Text style={s.empty}>Gardırobunda bu türde bir parça yok.</Text>}
          </ScrollView>
        </View>
    </>
  );
}
const s = StyleSheet.create({
  rail: { position: 'absolute', right: 2, top: 0, bottom: 0 },
  thumb: {
    width: 47,
    height: 47,
    padding: 5,
    backgroundColor: 'white',
    borderWidth: 2,
    borderColor: 'white',
    borderRadius: 16,
  },
  image: { width: '100%', height: '100%' },
  sheet: { backgroundColor: 'white', borderRadius: 25, paddingBottom: 11, marginTop: 6 },
  link: { height: 44, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 2 },
  choice: {
    width: 98,
    gap: 4,
    padding: 6,
    alignItems: 'center',
    borderRadius: 18,
    backgroundColor: '#F6F4F6',
    borderWidth: 2,
    borderColor: '#F6F4F6',
  },
  check: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: lilac,
  },
  empty: { color: '#574F5A', fontSize: 13, paddingVertical: 30, paddingHorizontal: 8 },
  selected: { borderColor: lilac, backgroundColor: '#FFF3FC' },
});
