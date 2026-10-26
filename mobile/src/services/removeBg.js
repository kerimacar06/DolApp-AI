import * as FileSystem from 'expo-file-system/legacy';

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
      const uploadRes = await FileSystem.uploadAsync('https://api.remove.bg/v1.0/removebg', localImageUri, {
        fieldName: 'image_file',
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        headers: {
          'X-Api-Key': REMOVE_BG_API_KEY,
          'Accept': 'application/json',
        },
        parameters: {
          size: 'auto',
        },
      });

      if (uploadRes.status === 200 && uploadRes.body) {
        const parsed = JSON.parse(uploadRes.body);
        if (parsed?.data?.result_b64) {
          return `data:image/png;base64,${parsed.data.result_b64}`;
        }
        console.warn('remove.bg JSON yanıtında result_b64 bulunamadı:', uploadRes.body);
      } else {
        console.warn(`remove.bg başarısız (${uploadRes.status}): ${uploadRes.body}. Fallback yöntemine geçiliyor...`);
      }
    } catch (err) {
      console.warn('remove.bg bağlantı hatası:', err.message);
    }
  }

  // 2. YOL (ÜCRETSİZ FALLBACK): Hugging Face Free RMBG (Gradio 5 API)
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);

  try {
    console.log('Ücretsiz Hugging Face RMBG (Gradio 5) fallback deneniyor...');

    // MIME türü ve base64 verisini hazırla
    let mimeType = 'image/jpeg';
    let rawBase64 = '';
    if (localImageUri.startsWith('data:')) {
      const match = localImageUri.match(/^data:([^;]+);base64,/);
      if (match) mimeType = match[1];
      rawBase64 = localImageUri.split(',')[1];
    } else {
      const lowerUri = localImageUri.toLowerCase();
      mimeType = lowerUri.endsWith('.png') ? 'image/png' : 'image/jpeg';
      rawBase64 = await FileSystem.readAsStringAsync(localImageUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
    }
    const base64Data = `data:${mimeType};base64,${rawBase64}`;

    // 1. Adım: POST call/run
    const postRes = await fetch('https://briaai-bria-rmbg-1-4.hf.space/gradio_api/call/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [{ url: base64Data, meta: { _type: 'gradio.FileData' } }]
      }),
      signal: controller.signal,
    });

    if (!postRes.ok) {
      throw new Error(`Gradio call/run HTTP ${postRes.status}`);
    }

    const postData = await postRes.json();
    const eventId = postData?.event_id;
    if (!eventId) {
      throw new Error('Gradio call/run event_id dönmedi');
    }

    // 2. Adım: GET call/run/<event_id> (SSE Yanıtı)
    const sseRes = await fetch(`https://briaai-bria-rmbg-1-4.hf.space/gradio_api/call/run/${eventId}`, {
      signal: controller.signal,
    });

    if (!sseRes.ok) {
      throw new Error(`Gradio SSE HTTP ${sseRes.status}`);
    }

    const sseText = await sseRes.text();
    if (sseText.includes('event: error')) {
      throw new Error(`Gradio SSE hata bildirdi: ${sseText}`);
    }

    const lines = sseText.split('\n');
    const completeIndex = lines.findIndex((l) => l.trim() === 'event: complete');
    if (completeIndex === -1) {
      throw new Error('Gradio SSE event: complete satırı bulunamadı');
    }

    const dataLine = lines.slice(completeIndex + 1).find((l) => l.trim().startsWith('data:'));
    if (!dataLine) {
      throw new Error('Gradio SSE complete sonrası data satırı bulunamadı');
    }

    const jsonStr = dataLine.trim().slice(5).trim();
    const parsedData = JSON.parse(jsonStr);
    const resultUrl = parsedData?.[1]?.url;
    if (!resultUrl) {
      throw new Error('Gradio SSE sonucunda [1].url bulunamadı');
    }

    // 3. Adım: Şeffaf PNG'yi yerel önbelleğe indir
    const targetUri = `${FileSystem.cacheDirectory || ''}nobg_${Date.now()}.png`;
    const downloadRes = await FileSystem.downloadAsync(resultUrl, targetUri);

    if (downloadRes.status === 200 && downloadRes.uri) {
      console.log('Hugging Face RMBG başarıyla arka planı sildi:', downloadRes.uri);
      return downloadRes.uri;
    } else {
      throw new Error(`Görsel indirme başarısız (status: ${downloadRes.status})`);
    }
  } catch (hfErr) {
    console.warn('Hugging Face RMBG fallback hatası:', hfErr.message);
  } finally {
    clearTimeout(timeoutId);
  }

  // 3. YOL: Eğer internet veya API yoksa görseli olduğu gibi döndür (Kullanıcı deneyimi bozulmasın)
  console.log('Arka plan silme API servislerine ulaşılamadı, orijinal görsel kullanılıyor.');
  return localImageUri;
};
