import { useState } from 'react';
import { CATEGORY_LABELS } from '../theme';
import { putOn } from '../services/garmentTypes';

export function useItemPicker(recommendedOutfit, clothes = [], applyItemsUpdate) {
  const [pickerModalVisible, setPickerModalVisible] = useState(false);
  const [pickerItemIndex, setPickerItemIndex] = useState(null);
  const [pickerMode, setPickerMode] = useState('swap'); // 'swap' | 'add'
  const [pickerCategory, setPickerCategory] = useState(null);

  // Kombine eklenebilir kategoriler listesi
  const getAddableCategories = () => {
    if (!recommendedOutfit?.selectedItems) return [];
    const hasOuterwear = recommendedOutfit.selectedItems.some((i) => i.category === 'outerwear');
    const hasShoes = recommendedOutfit.selectedItems.some((i) => i.category === 'shoes');
    const addable = [];
    for (const id of ['top', 'bottom']) {
      if (!recommendedOutfit.selectedItems.some((i) => i.category === id))
        addable.push({ id, label: CATEGORY_LABELS[id] });
    }
    if (!hasOuterwear) addable.push({ id: 'outerwear', label: 'Dış Giyim' });
    if (!hasShoes) addable.push({ id: 'shoes', label: 'Ayakkabı' });
    addable.push({ id: 'accessory', label: 'Aksesuar' });
    return addable;
  };

  // Parça seçici modalı aç (Değiştirme modu)
  const openItemPicker = (index) => {
    setPickerMode('swap');
    setPickerItemIndex(index);
    if (recommendedOutfit?.selectedItems?.[index]) {
      setPickerCategory(recommendedOutfit.selectedItems[index].category);
    }
    setPickerModalVisible(true);
  };

  // Parça ekleme modalını aç (Ekleme modu)
  const openAddPicker = (category) => {
    const addable = getAddableCategories();
    setPickerMode('add');
    setPickerItemIndex(null);
    if (category) {
      setPickerCategory(category);
    } else if (addable.length === 1) {
      setPickerCategory(addable[0].id);
    } else {
      setPickerCategory(null);
    }
    setPickerModalVisible(true);
  };

  // Modaldan seçilen kıyafeti kombine uygula
  const handleSelectItem = async (selectedCloth) => {
    if (!recommendedOutfit || !recommendedOutfit.selectedItems) {
      setPickerModalVisible(false);
      return;
    }

    if (pickerMode === 'swap') {
      if (pickerItemIndex === null) {
        setPickerModalVisible(false);
        return;
      }

      const currentItem = recommendedOutfit.selectedItems[pickerItemIndex];
      if (currentItem && currentItem.id === selectedCloth.id) {
        setPickerModalVisible(false);
        return;
      }

      setPickerModalVisible(false);
      const newSelectedItems = [...recommendedOutfit.selectedItems];
      newSelectedItems[pickerItemIndex] = selectedCloth;
      await applyItemsUpdate(newSelectedItems);
    } else {
      setPickerModalVisible(false);
      const newSelectedItems = putOn(recommendedOutfit.selectedItems, selectedCloth);
      await applyItemsUpdate(newSelectedItems);
    }
  };

  // Parça seçici modal için aktif parça ve uygun kıyafetler
  const currentPickingItem =
    pickerMode === 'swap' && pickerItemIndex !== null && recommendedOutfit?.selectedItems
      ? recommendedOutfit.selectedItems[pickerItemIndex]
      : null;

  const currentPickingCategory = currentPickingItem?.category;
  const activeCategory = pickerMode === 'swap' ? currentPickingCategory : pickerCategory;
  const pickerCategoryTitle = activeCategory ? CATEGORY_LABELS[activeCategory] || 'Kıyafet' : 'Kıyafet';

  const currentOutfitItemIds = new Set(
    recommendedOutfit?.selectedItems ? recommendedOutfit.selectedItems.map((i) => i.id) : [],
  );

  const otherOutfitItemIds = new Set(
    recommendedOutfit?.selectedItems
      ? recommendedOutfit.selectedItems.filter((_, i) => i !== pickerItemIndex).map((i) => i.id)
      : [],
  );

  const categoryAvailableClothes = activeCategory
    ? clothes.filter((c) => {
        if (c.category !== activeCategory) return false;
        if (pickerMode === 'add') {
          return !currentOutfitItemIds.has(c.id);
        }
        return !otherOutfitItemIds.has(c.id);
      })
    : [];

  return {
    pickerModalVisible,
    setPickerModalVisible,
    pickerMode,
    pickerCategory,
    setPickerCategory,
    openItemPicker,
    openAddPicker,
    handleSelectItem,
    currentPickingItem,
    categoryAvailableClothes,
    addableCategories: getAddableCategories(),
    pickerCategoryTitle,
  };
}
