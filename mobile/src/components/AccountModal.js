import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, X } from 'lucide-react-native';
import { Round, display, ink, lilac } from './StyleKit';

export default function AccountModal({ name, image, onSave, onClose }) {
  const [draft, setDraft] = useState(name);
  const [photo, setPhoto] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const pick = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.length) setPhoto(result.assets[0].uri);
    } catch {
      setError('Fotoğraf seçilemedi. Tekrar dene.');
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave(draft, photo);
      onClose();
    } catch {
      setError('Kaydedilemedi. Tekrar dene.');
      setSaving(false);
    }
  };

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={s.panel}>
          <View style={s.row}>
            <Text style={[display, { fontSize: 26, flex: 1 }]}>Profilim</Text>
            <Round icon={X} label="Kapat" onPress={onClose} />
          </View>
          <TouchableOpacity
            style={{ alignSelf: 'center' }}
            accessibilityRole="button"
            accessibilityLabel="Fotoğrafı değiştir"
            disabled={saving}
            onPress={pick}
          >
            <Image source={photo ? { uri: photo } : image} style={s.photo} />
            <View style={s.badge}>
              <Camera size={17} color={ink} />
            </View>
          </TouchableOpacity>
          <TextInput
            style={s.input}
            accessibilityLabel="Adın"
            placeholder="Adın"
            placeholderTextColor="#766F79"
            value={draft}
            onChangeText={setDraft}
            maxLength={40}
            autoCorrect={false}
            autoCapitalize="words"
            returnKeyType="done"
          />
          {!!error && <Text style={{ color: '#A21836', textAlign: 'center' }}>{error}</Text>}
          <TouchableOpacity
            style={[s.save, saving && { opacity: 0.6 }]}
            accessibilityRole="button"
            disabled={saving}
            onPress={save}
          >
            <Text style={{ color: ink, fontWeight: '800', fontSize: 16 }}>Kaydet</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#0005', justifyContent: 'flex-end' },
  panel: {
    backgroundColor: 'white',
    padding: 24,
    paddingBottom: 42,
    gap: 20,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  photo: { width: 116, height: 116, borderRadius: 58, backgroundColor: '#E6E4E6' },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: 'white',
    backgroundColor: lilac,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    backgroundColor: '#F3F1F4',
    borderRadius: 18,
    height: 54,
    paddingHorizontal: 16,
    fontSize: 18,
    textAlign: 'center',
    color: ink,
  },
  save: { backgroundColor: lilac, padding: 17, borderRadius: 40, alignItems: 'center' },
});
