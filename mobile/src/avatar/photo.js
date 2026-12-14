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

async function trace(image, options) {
  const small = await ImageManipulator.manipulate(image).resize({ width: SAMPLE }).renderAsync();
  const sample = await small.saveAsync({ format: SaveFormat.PNG, base64: true });
  remove(sample.uri);
  return traceCut(decode(new Uint8Array(bytes(sample.base64))), options);
}

async function prepare(key, options) {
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
    cut = await trace(image, options);
    // Stand a garment that was photographed at an angle upright. Only with a transparent
    // background, because turning adds empty corners.
    if (cut?.alpha && Math.abs(cut.tilt) > 3) {
      const turned = await ImageManipulator.manipulate(image).rotate(cut.tilt).renderAsync();
      const better = await trace(turned, options);
      if (better && Math.abs(better.tilt) < Math.abs(cut.tilt)) {
        const saved = await turned.saveAsync({ format: SaveFormat.PNG });
        remove(uri);
        return { uri: saved.uri, cut: better };
      }
    }
  } catch (e) {
    console.warn('Kalıp tahmini yapılamadı', e.message);
  }
  return { uri, cut };
}

// Returns a local texture file and the traced outline, or null for the outline when the
// garment could not be separated from its background.
export function readPhoto(key, { legs = false, lean = false } = {}) {
  const id = key + (legs ? ':legs' : lean ? ':lean' : '');
  const known = cache.get(id);
  if (known) {
    cache.delete(id);
    cache.set(id, known);
    return known;
  }
  const pending = prepare(key, { legs, lean });
  cache.set(id, pending);
  pending.catch(() => cache.delete(id));
  if (cache.size > LIMIT) {
    const [oldest, entry] = cache.entries().next().value;
    cache.delete(oldest);
    entry.then(({ uri }) => remove(uri)).catch(() => {});
  }
  return pending;
}
