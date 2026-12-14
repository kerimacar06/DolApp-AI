import { garmentImage } from '../demo';
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import { X, Check } from 'lucide-react-native';
import GarmentForm, { normalizeGarmentForm } from './GarmentForm';
import { updateCloth } from '../services/supabase';
import { INITIAL_GARMENT_FORM } from '../theme';
import { getSeasons, getStyles } from '../services/garmentTags';

export default function EditGarmentModal({ visible, cloth, onClose, onSave, onTry }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() =>
    cloth
      ? {
          category: cloth.category || 'top',
          subcategory: cloth.subcategory || '',
          primary_color: cloth.primary_color || '',
          color_hex: cloth.color_hex || '#3B82F6',
          secondary_color: cloth.secondary_color || '',
          secondary_color_hex: cloth.secondary_color_hex || '',
          pattern: cloth.pattern || 'solid',
          seasons: getSeasons(cloth),
          styles: getStyles(cloth),
        }
      : INITIAL_GARMENT_FORM,
  );

  const handleSave = async () => {
    if (!cloth) return;
    setSaving(true);
    try {
      const patch = normalizeGarmentForm(form);
      const updated = await updateCloth(cloth.id, patch);
      const merged = updated || { ...cloth, ...patch };
      if (typeof onSave === 'function') {
        await onSave(merged);
      }
      onClose();
    } catch (err) {
      Alert.alert('Hata', 'Kıyafet güncellenemedi: ' + (err.message || err));
    } finally {
      setSaving(false);
    }
  };

  if (!cloth) return null;

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={saving ? null : onClose}
        />
        <View style={styles.modalSheet}>
          {/* Başlık */}
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Kıyafeti Düzenle</Text>
            <TouchableOpacity
              onPress={onClose}
              disabled={saving}
              style={styles.modalCloseBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={20} color="#68606B" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Kıyafet Görsel Önizlemesi */}
            <View style={styles.imagePreviewWrapper}>
              <Image source={garmentImage(cloth)} style={styles.previewImage} resizeMode="contain" />
            </View>

            {onTry && (
              <TouchableOpacity
                disabled={saving}
                style={{
                  borderRadius: 25,
                  backgroundColor: '#EDB9FA',
                  padding: 13,
                  alignItems: 'center',
                  marginBottom: 12,
                }}
                onPress={() => {
                  onClose();
                  onTry(cloth);
                }}
              >
                <Text style={{ fontWeight: '700' }}>Avatarımda dene</Text>
              </TouchableOpacity>
            )}
            {/* Ortak GarmentForm */}
            <GarmentForm value={form} onChange={setForm} disabled={saving} />

            {/* Kaydet ve Vazgeç Butonları */}
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Check size={18} color="#FFFFFF" />
                    <Text style={styles.saveBtnText}>Kaydet</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={saving}>
                <Text style={styles.cancelBtnText}>Vazgeç</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F1F4',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111012',
  },
  modalCloseBtn: {
    padding: 4,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  imagePreviewWrapper: {
    width: 140,
    height: 140,
    alignSelf: 'center',
    backgroundColor: '#F1F0F1',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#ECE8ED',
    padding: 8,
    marginBottom: 12,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  btnRow: {
    marginTop: 20,
    gap: 10,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    paddingVertical: 13,
    borderRadius: 20,
    gap: 6,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  cancelBtn: {
    backgroundColor: '#F3F1F4',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#554D59',
  },
});
