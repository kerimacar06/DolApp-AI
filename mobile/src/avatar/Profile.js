import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { ChevronDown, ChevronUp, X } from 'lucide-react-native';
import { display, ink, lilac } from '../components/StyleKit';
import { parseProfile, fields } from './body';
import Avatar from './Avatar';
import { demoClothes } from '../demo';

const example = demoClothes.filter((c) => ['demo-hoodie', 'demo-jeans', 'demo-white'].includes(c.id));
const defaultSize = { height: 175, weight: 70 };

export default function Profile({ profile, onSave, onClose, items }) {
  const [form, setForm] = useState(profile || {}),
    [show, setShow] = useState(Boolean(profile?.leg || profile?.arm || profile?.waist));
  const [error, setError] = useState('');
  const parsed = React.useMemo(() => parseProfile(form), [form]);
  const Arrow = show ? ChevronUp : ChevronDown;
  const input = ([key, label, unit]) => (
    <View key={key} style={{ flex: 1, gap: 5 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.field}>
        <TextInput
          accessibilityLabel={label}
          placeholder="—"
          placeholderTextColor="#817984"
          keyboardType="decimal-pad"
          style={{ flex: 1, fontSize: 18, color: ink, padding: 0 }}
          maxLength={6}
          value={String(form[key] ?? '')}
          onChangeText={(v) => {
            setForm({ ...form, [key]: v });
            setError('');
          }}
        />
        <Text style={s.hint}>{unit}</Text>
      </View>
    </View>
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, padding: 16 }}
      >
        <View style={s.row}>
          <Text style={[display, { fontSize: 33, flex: 1 }]}>Avatarım</Text>
          {profile && (
            <TouchableOpacity onPress={onClose} accessibilityLabel="Kapat">
              <X size={26} color={ink} />
            </TouchableOpacity>
          )}
        </View>
        <View style={{ flex: 1, minHeight: 116 }}>
          <Avatar
            profile={parsed.profile || profile || defaultSize}
            items={items?.length ? items : example}
          />
        </View>
        <View style={s.card}>
          <Text style={[display, { fontSize: 25 }]}>Ölçülerin</Text>
          <Text style={s.hint}>Boy ve kilo yeterli. Diğer ölçüleri tahmin ederiz.</Text>
          <View style={s.row}>{fields.slice(0, 2).map(input)}</View>
          <TouchableOpacity
            style={s.row}
            onPress={() => {
              Keyboard.dismiss();
              setShow(!show);
            }}
          >
            <Text style={{ flex: 1, fontWeight: '600' }}>Detaylı ölçüler · İsteğe bağlı</Text>
            <Arrow size={19} color={ink} />
          </TouchableOpacity>
          {show && <View style={s.row}>{fields.slice(2).map(input)}</View>}
          {!!error && <Text style={{ color: '#A21836' }}>{error}</Text>}
          <TouchableOpacity
            style={s.save}
            onPress={async () => {
              Keyboard.dismiss();
              if (parsed.error) {
                return setError(parsed.error);
              }
              try {
                await onSave(parsed.profile);
              } catch {
                setError('Ölçüler kaydedilemedi. Tekrar dene.');
              }
            }}
          >
            <Text style={{ color: ink, fontWeight: '800', fontSize: 16 }}>
              {profile ? 'Kaydet' : 'Avatarımı oluştur'}
            </Text>
          </TouchableOpacity>
          <Text style={[s.hint, { textAlign: 'center', fontSize: 12 }]}>
            Ölçüler yalnızca bu cihazda saklanır.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: 'white', padding: 20, borderRadius: 30, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F1F4',
    height: 49,
    paddingHorizontal: 10,
    borderRadius: 15,
  },
  hint: { color: '#685E6C', fontSize: 13 },
  label: { fontWeight: '600', fontSize: 13 },
  save: { backgroundColor: lilac, padding: 17, borderRadius: 40, alignItems: 'center' },
});
