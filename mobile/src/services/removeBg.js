import * as FileSystem from 'expo-file-system/legacy';

// Arka Plan Temizleme Servisi (Ücretsiz Hugging Face RMBG - Gradio 5 API)

/**
 * Fotoğrafın arka planını kaldırıp şeffaf PNG formatında yerel URI döner.
 * @param {string} localImageUri Telefon üzerindeki görselin yerel dosya yolu (file://...)
 * @returns {Promise<{ uri: string, removed: boolean }>} Görsel URI'si ve silinme durumu
 */
export const removeBackground = async (localImageUri) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);

  try {
    console.log('Ücretsiz Hugging Face RMBG (Gradio 5) ile arka plan temizleniyor...');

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
      return { uri: downloadRes.uri, removed: true };
    } else {
      throw new Error(`Görsel indirme başarısız (status: ${downloadRes.status})`);
    }
  } catch (hfErr) {
    console.warn('Hugging Face RMBG hatası:', hfErr.message);
  } finally {
    clearTimeout(timeoutId);
  }

  // Fallback: Başarısız olursa orijinal görseli kullan
  console.log('Arka plan silinemedi, orijinal görsel kullanılıyor.');
  return { uri: localImageUri, removed: false };
};
