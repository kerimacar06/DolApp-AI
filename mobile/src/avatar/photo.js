import { Asset } from 'expo-asset';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { decode as bytes } from 'base64-arraybuffer';
import { decode } from 'fast-png';
import { traceCut } from './cut';

export const photoKey = (c) => c?.image_url || c?.asset || c?.thumb_url || '';
const TEXTURE = 1024,
  SAMPLE = 192,
  LIMIT = 24;
const cache = new Map();

const remove = (uri) => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});

async function prepare(key, legs) {
  const asset = typeof key === 'number' ? Asset.fromModule(key) : Asset.fromURI(key);
  await asset.downloadAsync();
  const source = asset.localUri || asset.uri;
  // The outline and the texture must come from the same upright pixels. Phone photos can
  // be stored rotated and are far larger than the avatar needs.
  const original = await ImageManipulator.manipulate(source).renderAsync();
  const ratio = Math.min(1, TEXTURE / Math.max(original.width, original.height));
  const context = ImageManipulator.manipulate(original);
  if (ratio < 1) context.resize({ width: Math.round(original.width * ratio) });
  const image = await context.renderAsync();
  const { uri } = await image.saveAsync({ format: SaveFormat.PNG });
  let cut = null;
  try {
    const small = await ImageManipulator.manipulate(image).resize({ width: SAMPLE }).renderAsync();
    const sample = await small.saveAsync({ format: SaveFormat.PNG, base64: true });
    remove(sample.uri);
    cut = traceCut(decode(new Uint8Array(bytes(sample.base64))), { legs });
  } catch (e) {
    console.warn('Kalıp tahmini yapılamadı', e.message);
  }
  return { uri, cut };
}

// Returns a local texture file and the traced outline, or null for the outline when the
// garment could not be separated from its background.
export function readPhoto(key, { legs = false } = {}) {
  const id = key + (legs ? ':legs' : '');
  const known = cache.get(id);
  if (known) {
    cache.delete(id);
    cache.set(id, known);
    return known;
  }
  const pending = prepare(key, legs);
  cache.set(id, pending);
  pending.catch(() => cache.delete(id));
  if (cache.size > LIMIT) {
    const [oldest, entry] = cache.entries().next().value;
    cache.delete(oldest);
    entry.then(({ uri }) => remove(uri)).catch(() => {});
  }
  return pending;
}
