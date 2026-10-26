// Arka Plan Temizleme Servisi (remove.bg API + Hugging Face RMBG Fallback)

const REMOVE_BG_API_KEY = process.env.EXPO_PUBLIC_REMOVE_BG_API_KEY || '';

/**
 * Fotoğrafın arka planını kaldırıp şeffaf PNG formatında data URI (base64) veya yerel URI döner.
 * @param {string} localImageUri Telefon üzerindeki görselin yerel dosya yolu (file://...)
 * @returns {Promise<string>} Şeffaf görsel URI'si (data:image/png;base64,... veya file://...)
 */
export const removeBackground = async (localImageUri) => {
  // 1. YOL: remove.bg API (Eğer API Key girilmişse)
  if (REMOVE_BG_API_KEY && !REMOVE_BG_API_KEY.includes('your-remove-bg')) {
    try {
      console.log('remove.bg API çağrılıyor...');
      const formData = new FormData();
      formData.append('size', 'auto');
      formData.append('image_file', {
        uri: localImageUri,
        type: 'image/jpeg',
        name: 'garment.jpg',
      });

      const response = await fetch('https://api.remove.bg/v1.0/removebg', {
        method: 'POST',
        headers: {
          'X-Api-Key': REMOVE_BG_API_KEY,
        },
        body: formData,
      });

      if (response.ok) {
        const blob = await response.blob();
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } else {
        const errText = await response.text();
        console.warn(`remove.bg başarısız (${response.status}): ${errText}. Fallback yöntemine geçiliyor...`);
      }
    } catch (err) {
      console.warn('remove.bg bağlantı hatası:', err.message);
    }
  }

  // 2. YOL (ÜCRETSİZ FALLBACK): Hugging Face Free RMBG API
  try {
    console.log('Ücretsiz Hugging Face RMBG fallback deneniyor...');
    // Görseli base64'e çevirip Hugging Face BRIA RMBG API'sine gönderiyoruz
    const response = await fetch(localImageUri);
    const blob = await response.blob();
    const base64Data = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });

    // HF Space Inference API (Public demo endpoint)
    const hfRes = await fetch('https://briaai-bria-rmbg-1-4.hf.space/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [base64Data]
      }),
    });

    if (hfRes.ok) {
      const hfData = await hfRes.json();
      if (hfData && hfData.data && hfData.data[0]) {
        console.log('Hugging Face RMBG başarıyla arka planı sildi!');
        return hfData.data[0]; // base64 data URI
      }
    }
  } catch (hfErr) {
    console.warn('Hugging Face RMBG fallback hatası:', hfErr.message);
  }

  // 3. YOL: Eğer internet veya API yoksa görseli olduğu gibi döndür (Kullanıcı deneyimi bozulmasın)
  console.log('Arka plan silme API servislerine ulaşılamadı, orijinal görsel kullanılıyor.');
  return localImageUri;
};
