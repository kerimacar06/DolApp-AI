import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
  Platform,
  Modal,
} from 'react-native';
import { X, ChevronRight } from 'lucide-react-native';

const { width } = Dimensions.get('window');

export default function ItemPickerModal({
  visible,
  onClose,
  pickerMode,
  pickerCategory,
  setPickerCategory,
  currentPickingItem,
  categoryAvailableClothes = [],
  addableCategories = [],
  pickerCategoryTitle = 'Kıyafet',
  onSelectItem,
}) {
  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        {/* Arka plana dokununca kapanır; liste ayrı katmanda olduğu için kaydırma engellenmez */}
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.modalSheet}>
          {/* Modal Başlığı */}
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {pickerMode === 'add' && !pickerCategory
                ? 'Kategori Seç'
                : `${pickerCategoryTitle} ${pickerMode === 'add' ? 'Ekle' : 'Seç'}`}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.modalCloseBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Ekleme Modunda Kategori Seçimi (Kategori henüz seçilmediyse) */}
          {pickerMode === 'add' && !pickerCategory ? (
            <View style={styles.categorySelectList}>
              {addableCategories.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.categorySelectItem}
                  onPress={() => setPickerCategory(cat.id)}
                >
                  <Text style={styles.categorySelectItemText}>{cat.label}</Text>
                  <ChevronRight size={18} color="#94A3B8" />
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <>
              {/* Ekleme modunda birden fazla eklenebilir kategori varsa üst filtre şeridi */}
              {pickerMode === 'add' && addableCategories.length > 1 && (
                <View style={styles.modalCategoryFilterRow}>
                  {addableCategories.map((cat) => (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.modalCatPill,
                        pickerCategory === cat.id && styles.modalCatPillActive,
                      ]}
                      onPress={() => setPickerCategory(cat.id)}
                    >
                      <Text
                        style={[
                          styles.modalCatPillText,
                          pickerCategory === cat.id && styles.modalCatPillTextActive,
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* 3 Sütunlu Kıyafet Listesi */}
              <ScrollView
                contentContainerStyle={styles.modalGrid}
                showsVerticalScrollIndicator={false}
              >
                {categoryAvailableClothes.map((item) => {
                  const isCurrent = pickerMode === 'swap' && item.id === currentPickingItem?.id;

                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.pickerCard,
                        isCurrent && styles.pickerCardCurrent,
                      ]}
                      onPress={() => onSelectItem(item)}
                    >
                      {isCurrent && (
                        <View style={styles.currentBadge}>
                          <Text style={styles.currentBadgeText}>Şu an</Text>
                        </View>
                      )}
                      <Image
                        source={{ uri: item.thumb_url || item.image_url }}
                        style={styles.pickerImage}
                        resizeMode="contain"
                      />
                      <View style={styles.pickerInfoRow}>
                        <View
                          style={[
                            styles.colorDot,
                            { backgroundColor: item.color_hex || '#4F46E5' },
                          ]}
                        />
                        <Text
                          style={styles.pickerSubcategoryText}
                          numberOfLines={1}
                        >
                          {item.subcategory || item.category}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Kategoride başka seçenek yoksa not */}
              {pickerMode === 'swap' && categoryAvailableClothes.length <= 1 && (
                <Text style={styles.modalEmptyNotice}>
                  Bu kategoride başka kıyafetin yok.
                </Text>
              )}
              {pickerMode === 'add' && categoryAvailableClothes.length === 0 && (
                <Text style={styles.modalEmptyNotice}>
                  Bu kategoride eklenecek kıyafetin yok.
                </Text>
              )}
            </>
          )}

          {/* Vazgeç Butonu */}
          <TouchableOpacity
            style={styles.modalCancelBtn}
            onPress={onClose}
          >
            <Text style={styles.modalCancelBtnText}>Vazgeç</Text>
          </TouchableOpacity>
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
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 10,
  },
  pickerCard: {
    width: (width - 40 - 20) / 3,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    position: 'relative',
    marginBottom: 4,
  },
  pickerCardCurrent: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  currentBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#4F46E5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    zIndex: 5,
  },
  currentBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  pickerImage: {
    width: '100%',
    height: 70,
    marginTop: 6,
  },
  pickerInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    width: '100%',
    justifyContent: 'center',
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  pickerSubcategoryText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
    flexShrink: 1,
  },
  modalEmptyNotice: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 12,
    fontStyle: 'italic',
  },
  categorySelectList: {
    paddingVertical: 10,
  },
  categorySelectItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  categorySelectItemText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  modalCategoryFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  modalCatPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  modalCatPillActive: {
    backgroundColor: '#4F46E5',
  },
  modalCatPillText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  modalCatPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  modalCancelBtn: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
});
