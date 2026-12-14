import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Verilen görsel adresinden 512px genişliğinde küçük resim (thumbnail) oluşturur.
 * Önce WEBP formatında (0.8 sıkıştırma) dener, başarısız olursa PNG formatına düşer.
 * İkisi de başarısız olursa null döndürür.
 * 
 * @param {string} uri - Yerel dosya yolu veya data: URI
 * @returns {Promise<string|null>} - Oluşturulan thumbnail yerel URI'si veya null
 */
export const createThumbnail = async (uri) => {
  if (!uri) return null;

  let targetUri = uri;
  let tempCreated = false;

  try {
    // Data URI ise önce geçici dosyaya yaz
    if (uri.startsWith('data:')) {
      const match = uri.match(/^data:([^;]+);base64,(.+)$/);
      const base64Data = match ? match[2] : uri.split(',')[1];
      const cleanBase64 = (base64Data || '').replace(/[\r\n\t ]/g, '');
      const tmpPath = `${FileSystem.cacheDirectory}thumb_input_${Date.now()}_${Math.random().toString(36).substring(7)}.png`;
      await FileSystem.writeAsStringAsync(tmpPath, cleanBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      targetUri = tmpPath;
      tempCreated = true;
    }

    const context = ImageManipulator.manipulate(targetUri).resize({ width: 512 });
    const imageRef = await context.renderAsync();

    // 1. Tercih: WEBP formatında kaydet
    try {
      const webpResult = await imageRef.saveAsync({
        format: SaveFormat.WEBP,
        compress: 0.8,
      });
      return webpResult.uri;
    } catch (webpErr) {
      console.warn('WEBP thumbnail oluşturulamadı, PNG deneniyor:', webpErr.message || webpErr);
      // 2. Tercih: PNG formatında yedek kaydet
      const pngResult = await imageRef.saveAsync({
        format: SaveFormat.PNG,
      });
      return pngResult.uri;
    }
  } catch (err) {
    console.warn('createThumbnail işlemi başarısız:', err.message || err);
    return null;
  } finally {
    if (tempCreated && targetUri) {
      try {
        await FileSystem.deleteAsync(targetUri, { idempotent: true });
      } catch (delErr) {
        // Sessizce atla
      }
    }
  }
};

/**
 * Telefon fotoğrafını, uzun kenarı `size` piksel olan dik bir JPEG'e küçültür.
 * Zaten küçükse boyutu korunur; küçültülemezse özgün adres döner.
 */
export const shrinkPhoto = async (uri, size = 1024) => {
  try {
    const photo = await ImageManipulator.manipulate(uri).renderAsync();
    const context = ImageManipulator.manipulate(photo);
    if (Math.max(photo.width, photo.height) > size) {
      context.resize(photo.width >= photo.height ? { width: size } : { height: size });
    }
    const image = await context.renderAsync();
    const { uri: small } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
    return small;
  } catch (err) {
    console.warn('Fotoğraf küçültülemedi:', err.message || err);
    return uri;
  }
};

/** Fotoğrafı saat yönünde çevirir. Çevrilemezse özgün adres döner. */
export const rotatePhoto = async (uri, degrees, transparent) => {
  try {
    const image = await ImageManipulator.manipulate(uri).rotate(degrees).renderAsync();
    const saved = await image.saveAsync(
      transparent ? { format: SaveFormat.PNG } : { format: SaveFormat.JPEG, compress: 0.9 },
    );
    return saved.uri;
  } catch (err) {
    console.warn('Fotoğraf çevrilemedi:', err.message || err);
    return uri;
  }
};
