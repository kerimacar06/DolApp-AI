import AsyncStorage from '@react-native-async-storage/async-storage';

const key = 'dolapp:looks:v1';
let pending = Promise.resolve();
function access(fn, write = false) {
  const operation = pending.then(async () => {
    const raw = await AsyncStorage.getItem(key);
    const data = raw ? JSON.parse(raw) : { looks: [], wears: [] };
    const result = fn(data);
    if (write) await AsyncStorage.setItem(key, JSON.stringify(data));
    return result;
  });
  pending = operation.catch(() => {});
  return operation;
}
const find = (data, id) => data.looks.find((l) => l.id === id);
export const deviceLooks = {
  save: (look, weather) =>
    access((data) => {
      const ids = look.selectedItems.map((i) => i.id);
      const existing = data.looks.find(
        (l) => l.item_ids.length === ids.length && ids.every((id) => l.item_ids.includes(id)),
      );
      if (existing) return existing;
      const record = {
        id: 'local-' + Date.now() + '-' + data.looks.length,
        created_at: new Date().toISOString(),
        title: look.title,
        source: look.source,
        reasoning: look.weather_reasoning,
        color_reasoning: look.color_reasoning,
        styling_tips: look.styling_tips,
        weather_temperature: weather?.temperature,
        weather_condition: weather?.label,
        item_ids: ids,
        is_favorite: false,
      };
      data.looks.unshift(record);
      return record;
    }, true),
  update: (id, patch) => access((data) => Object.assign(find(data, id), patch), true),
  wear: (id, date) =>
    access((data) => {
      if (!find(data, id)) throw Error('Kombin bulunamadı.');
      const record = { id: id + '@' + date, outfit_id: id, worn_on: date };
      if (!data.wears.some((w) => w.id === record.id)) data.wears.unshift(record);
      return record;
    }, true),
  undo: (id, date) =>
    access((data) => {
      data.wears = data.wears.filter((w) => w.outfit_id !== id || w.worn_on !== date);
      return true;
    }, true),
  history: (limit) =>
    access((data) => data.wears.slice(0, limit).map((w) => ({ ...w, outfits: find(data, w.outfit_id) }))),
  favorites: () => access((data) => data.looks.filter((l) => l.is_favorite)),
  state: (id, date) =>
    access((data) => {
      const row = find(data, id);
      return row
        ? {
            id,
            feedback: row.feedback,
            isFavorite: row.is_favorite,
            itemIds: row.item_ids,
            wornToday: data.wears.some((w) => w.outfit_id === id && w.worn_on === date),
          }
        : null;
    }),
};
