import React, { useState } from 'react';
import { View, Text, Image, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Plus, X, Rotate3D, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react-native';
import { ink, lilac, Round } from './StyleKit';
import Avatar from '../avatar/Avatar';
import { CATEGORY_LABELS } from '../theme';
import { garmentImage } from '../demo';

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
  const [zoom, setZoom] = useState(false);
  const [focus, setFocus] = useState(null);
  const index = Math.max(
    0,
    items.findIndex((c) => c.id === focus),
  );
  const current = items[index];
  const choices = clothes.filter(
    (c) =>
      c.category === current?.category &&
      (c === current || c.id === current?.id || !items.some((i) => i.id === c.id)),
  );
  return (
    <>
      <View style={{ flex: 1, minHeight: 190 }}>
        <View style={{ flex: 1, marginRight: 40 }}>
          <Avatar profile={profile} items={items} focus={zoom ? current?.category : null} />
        </View>
        <View style={{ position: 'absolute', left: 0, top: 5 }}>
          <Round
            icon={zoom ? ZoomOut : ZoomIn}
            label={zoom ? 'Tüm kombini gör' : 'Kumaşa yaklaş'}
            active={zoom}
            onPress={() => setZoom(!zoom)}
          />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 9, bottom: 10 }}>
          <Rotate3D size={23} color="#746B79" />
        </View>
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={s.rail}
          contentContainerStyle={{ gap: 7, paddingVertical: 4 }}
        >
          {items.map((item, i) => (
            <TouchableOpacity
              key={item.id}
              accessibilityLabel={item.subcategory}
              onPress={() => setFocus(item.id)}
              style={[s.thumb, i === index && s.selected]}
            >
              <Image source={garmentImage(item)} resizeMode="contain" style={s.image} />
            </TouchableOpacity>
          ))}
          <Round icon={Plus} label="Parça ekle" onPress={onOpenAddPicker} />
        </ScrollView>
      </View>
      {current && (
        <View style={s.sheet}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15 }}>
            <Text style={{ fontFamily: 'Serif', fontSize: 20, color: ink, flex: 1 }}>
              {CATEGORY_LABELS[current.category]}
            </Text>
            <TouchableOpacity style={s.link} onPress={() => onOpenItemPicker(index)}>
              <Text style={{ fontSize: 12, fontWeight: '600' }}>Tümü</Text>
              <ChevronRight size={16} color={ink} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.link, items.length < 2 && { opacity: 0.35 }]}
              disabled={actionLoading || items.length < 2}
              onPress={() => onRemoveItem(index)}
              accessibilityLabel="Üzerimden çıkar"
            >
              <X size={16} color={ink} />
              <Text style={{ fontSize: 12 }}>Çıkar</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            key={current.category}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}
          >
            {choices.map((c) => (
              <TouchableOpacity
                key={c.id}
                disabled={actionLoading}
                style={[s.choice, c.id === current.id && s.selected]}
                onPress={() => {
                  if (c.id !== current.id) {
                    onChangeItems(items.map((old, i) => (i === index ? c : old)));
                    setFocus(c.id);
                  }
                }}
              >
                <Image
                  source={garmentImage(c)}
                  style={{ height: 55, width: '100%' }}
                  resizeMode="contain"
                />
                <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600' }}>
                  {c.subcategory}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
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
  selected: { borderColor: lilac, backgroundColor: '#FFF3FC' },
});
