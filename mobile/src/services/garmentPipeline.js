import * as FileSystem from 'expo-file-system/legacy';
import { prepareGarment } from './prepareGarment';
import { uploadClothAssets, addCloth, isSupabaseConfigured } from './supabase';
import { normalizeGarmentForm } from './garmentFormData';

// Bir fotoğrafı baştan sona işleyip gardıroba kaydeder: arka plan silme → AI etiketleme → yükleme → kayıt.
// Toplu yüklemede (galeriden çoklu seçim) her fotoğraf için sırayla çağrılır.

export const PIPELINE_STEPS = {
  queued: 'Sırada',
  background: 'Arka plan siliniyor',
  analyzing: 'AI inceliyor',
  uploading: 'Yükleniyor',
  saved: 'Kaydedildi',
  needs_review: 'Elle düzenlenmeli',
  failed: 'Başarısız',
  cancelled: 'Durduruldu (işlenmedi)',
};

const deleteIfCache = async (uri) => {
  if (uri && FileSystem.cacheDirectory && uri.startsWith(FileSystem.cacheDirectory)) {
    try {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    } catch (err) {
      // Önbellek temizliği başarısız olsa da kayıt etkilenmez
    }
  }
};

/**
 * @param {string} uri  Galeriden/kameradan gelen yerel fotoğraf
 * @param {(step: keyof PIPELINE_STEPS) => void} onStep
 * @returns {Promise<{ status: 'saved'|'needs_review'|'failed', cloth?, cleanUri?, removed?, error? }>}
 *   needs_review: AI kategoriyi belirleyemedi; kayıt yapılmadı, kullanıcı formu doldurmalı (cleanUri döner).
 */
export const processGarment = async (uri, onStep = () => {}) => {
  if (!isSupabaseConfigured()) {
    return { status: 'failed', error: 'Supabase yapılandırılmamış (Demo Modu)' };
  }

  let cleanUri = uri;
  let removed = false;
  let analyzing = false;
  try {
    onStep('background');
    const { tags } = await prepareGarment(uri, {
      onCleaned: (bg) => {
        cleanUri = bg.uri;
        removed = bg.removed;
        if (!analyzing) onStep('analyzing');
        analyzing = true;
      },
    });
    if (!tags) {
      onStep('needs_review');
      return { status: 'needs_review', cleanUri, removed, originalUri: uri };
    }

    onStep('uploading');
    const assets = await uploadClothAssets({ cleanUri, originalUri: uri });
    const cloth = await addCloth({ ...normalizeGarmentForm(tags), ...assets });

    await deleteIfCache(removed ? cleanUri : null);
    onStep('saved');
    return { status: 'saved', cloth, removed };
  } catch (err) {
    onStep('failed');
    return { status: 'failed', error: err.message || String(err), cleanUri, removed, originalUri: uri };
  }
};

/**
 * Fotoğrafları SIRAYLA işler (AI kotası ve ücretsiz arka plan servisi için paralel değil).
 * @param {string[]} uris
 * @param {{ onItemStep?: (index, step) => void, onItemResult?: (index, result) => void, shouldCancel?: () => boolean }} options
 *   onItemResult: her fotoğraf bitince hemen çağrılır (kaydedilen kıyafet gardıroba anında eklenebilsin).
 *   İptal edilirse işlenmemiş fotoğraflar için onItemStep(index, 'cancelled') çağrılır.
 * @returns {Promise<{ results: Array, saved: number, needsReview: number, failed: number, cancelled: boolean }>}
 */
export const processBatch = async (
  uris,
  { onItemStep = () => {}, onItemResult = () => {}, shouldCancel = () => false } = {}
) => {
  const results = [];
  uris.forEach((_, i) => onItemStep(i, 'queued'));

  for (let i = 0; i < uris.length; i++) {
    if (shouldCancel()) {
      for (let j = i; j < uris.length; j++) onItemStep(j, 'cancelled');
      return summarize(results, true);
    }
    const result = await processGarment(uris[i], (step) => onItemStep(i, step));
    results.push(result);
    onItemResult(i, result);
  }
  return summarize(results, false);
};

const summarize = (results, cancelled) => ({
  results,
  saved: results.filter((r) => r.status === 'saved').length,
  needsReview: results.filter((r) => r.status === 'needs_review').length,
  failed: results.filter((r) => r.status === 'failed').length,
  cancelled,
});
