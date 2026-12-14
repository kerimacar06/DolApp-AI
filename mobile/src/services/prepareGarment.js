import * as FileSystem from 'expo-file-system/legacy';
import { rotatePhoto, shrinkPhoto } from './imageUtils';
import { removeBackground } from './removeBg';
import { analyzeGarmentWithGemini } from './gemini';

// Üst kısmın baktığı kenar → saat yönünde kaç derece çevrilmeli.
const TURNS = { right: 270, down: 180, left: 90 };

// Fotoğrafı küçültür, sonra arka plan silme ile AI etiketlemeyi AYNI ANDA çalıştırır.
// Tam boy telefon fotoğrafı arka plan servisinde ~60 sn, 1024 px ~10 sn sürüyor.
// onTags: etiketler arka planı beklemeden hazır olur olmaz çağrılır (bulunamazsa null).
export const prepareGarment = async (uri, { onTags = () => {}, onCleaned = () => {} } = {}) => {
  const small = await shrinkPhoto(uri);
  const [bg, tags] = await Promise.all([
    removeBackground(small).then((res) => {
      onCleaned(res);
      return res;
    }),
    analyzeGarmentWithGemini(small).then((res) => {
      onTags(res);
      return res;
    }),
  ]);
  if (bg.removed && small !== uri) {
    FileSystem.deleteAsync(small, { idempotent: true }).catch(() => {});
  }
  // Yan ya da ters çekilmiş giysiyi dik çevir; avatar ve gardırop dik fotoğraf bekler.
  const turn = ['top', 'bottom', 'outerwear'].includes(tags?.category) && TURNS[tags.top_side];
  if (turn) {
    const uri = await rotatePhoto(bg.uri, turn, bg.removed);
    if (uri !== bg.uri) {
      const upright = { uri, removed: bg.removed };
      onCleaned(upright);
      return { cleanUri: uri, removed: bg.removed, tags };
    }
  }
  return { cleanUri: bg.uri, removed: bg.removed, tags };
};
