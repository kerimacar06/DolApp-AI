import { garmentImage } from '../demo';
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
              <X size={20} color="#68606B" />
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
                  <ChevronRight size={18} color="#766F79" />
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
                        source={garmentImage(item)}
                        style={styles.pickerImage}
                        resizeMode="contain"
                      />
                      <View style={styles.pickerInfoRow}>
                        <View
                          style={[
                            styles.colorDot,
                            { backgroundColor: item.color_hex || '#221C26' },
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
  modalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 10,
  },
  pickerCard: {
    width: (width - 40 - 20) / 3,
    backgroundColor: '#F1F0F1',
    borderRadius: 20,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#ECE8ED',
    position: 'relative',
    marginBottom: 4,
  },
  pickerCardCurrent: {
    borderColor: '#221C26',
    backgroundColor: '#F9E9FD',
  },
  currentBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#221C26',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 12,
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
    color: '#373039',
    flexShrink: 1,
  },
  modalEmptyNotice: {
    fontSize: 13,
    color: '#68606B',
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
    backgroundColor: '#F1F0F1',
    borderWidth: 1,
    borderColor: '#ECE8ED',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  categorySelectItemText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#211C24',
  },
  modalCategoryFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  modalCatPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 26,
    backgroundColor: '#F3F1F4',
  },
  modalCatPillActive: {
    backgroundColor: '#221C26',
  },
  modalCatPillText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#68606B',
  },
  modalCatPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  modalCancelBtn: {
    backgroundColor: '#F3F1F4',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#554D59',
  },
});
