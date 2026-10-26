import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = () => {
  return Boolean(
    supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon-key')
  );
};

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);

// --- Kıyafet Servisleri ---

export const getClothes = async () => {
  if (!isSupabaseConfigured()) {
    console.warn('Supabase henüz yapılandırılmamış. Yerel önbellek veya mock kullanılabilir.');
    return [];
  }
  const { data, error } = await supabase
    .from('clothes')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Kıyafetler çekilirken hata oluştu:', error);
    throw error;
  }
  return data || [];
};

export const addCloth = async (clothData) => {
  if (!isSupabaseConfigured()) {
    throw new Error('Lütfen önce .env dosyasına geçerli Supabase bilgilerini giriniz.');
  }
  const { data, error } = await supabase
    .from('clothes')
    .insert([clothData])
    .select()
    .single();

  if (error) {
    console.error('Kıyafet kaydedilirken hata oluştu:', error);
    throw error;
  }
  return data;
};

export const deleteCloth = async (id) => {
  if (!isSupabaseConfigured()) return true;
  const { error } = await supabase
    .from('clothes')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Kıyafet silinirken hata oluştu:', error);
    throw error;
  }
  return true;
};

// --- Supabase Storage (Fotoğraf Yükleme) ---

export const uploadClothImage = async (imageUri) => {
  if (!isSupabaseConfigured()) {
    // Supabase yapılandırılmamışsa geçici olarak yerel URI döner
    return imageUri;
  }

  try {
    const filename = `cloth_${Date.now()}_${Math.random().toString(36).substring(7)}.png`;
    const response = await fetch(imageUri);
    const blob = await response.blob();

    const { data, error } = await supabase.storage
      .from('wardrobe')
      .upload(filename, blob, {
        contentType: 'image/png',
        upsert: true,
      });

    if (error) {
      console.error('Storage yükleme hatası:', error);
      throw error;
    }

    const { data: publicUrlData } = supabase.storage
      .from('wardrobe')
      .getPublicUrl(filename);

    return publicUrlData.publicUrl;
  } catch (err) {
    console.error('Fotoğraf yükleme işlemi başarısız:', err);
    return imageUri; // Fallback yerel URI
  }
};
