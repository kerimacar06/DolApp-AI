import { getSeasons } from './garmentTags';

function hue(hex) {
  if (!/^#[0-9A-F]{6}$/i.test(hex)) return null;
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16));
  const hi = Math.max(r, g, b),
    delta = hi - Math.min(r, g, b);
  if (delta < 32 || hi < 54) return null;
  return (
    ((hi === r ? (g - b) / delta : hi === g ? 2 + (b - r) / delta : 4 + (r - g) / delta) * 60 + 360) % 360
  );
}
export function harmony(item, other) {
  const a = hue(item.color_hex),
    b = hue(other.color_hex);
  const distance = Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  const print = (c) => c.pattern && c.pattern !== 'solid';
  if (print(item) && print(other)) return -6;
  if (a === null || b === null) return 3;
  return distance < 40 || distance > 150 ? 2 : -1;
}
const text = (c) => (c.subcategory || '').toLocaleLowerCase('tr-TR');
export const cold = (w) => w && Math.min(w.temperature, w.apparentTemperature ?? w.temperature) < 15;
export const layer = (w) =>
  !w || cold(w) || w.temperature < 18 || w.precipitation > 0 || w.laterToday?.needsLayer;
const winter = {
  top: /kazak|sweat|triko|polar|kapüş|hoodie/,
  bottom: /pantolon|jean|kot|eşofman/,
  outerwear: /mont|kaban|parka|palto/,
};
export function warmEnough(items, chosen, weather) {
  if (
    layer(weather) &&
    items.some((i) => i.category === 'outerwear') &&
    !chosen.some((i) => i.category === 'outerwear')
  )
    return false;
  return (
    !cold(weather) ||
    Object.entries(winter).every(([cat, re]) => {
      const suitable = (i) => i.category === cat && re.test(text(i));
      return !items.some(suitable) || chosen.some(suitable);
    })
  );
}
export function selectItems(items, weather, previous = []) {
  const selected = [];
  const hot = weather?.temperature >= 24;
  function pick(cat) {
    const options = items.filter((i) => i.category === cat);
    const score = (c) => {
      const n = text(c);
      let value = selected.reduce((v, i) => v + harmony(c, i), 0);
      if (previous.some((i) => i.id === c.id)) value -= 8;
      if (getSeasons(c).includes(cold(weather) ? 'winter' : hot ? 'summer' : 'spring')) value += 3;
      if (cold(weather)) {
        if (winter[cat]?.test(n)) value += 20;
        if (/şort|tişört|sandalet|short/.test(n)) value -= 22;
      } else if (hot) {
        if (/şort|tişört|polo|kısa|keten|gömlek/.test(n)) value += 14;
        if (/kazak|sweat|triko|polar/.test(n)) value -= 18;
      }
      return value;
    };
    options.sort((a, b) => score(b) - score(a));
    if (options.length) selected.push(options[0]);
  }
  pick('top');
  pick('bottom');
  if (layer(weather)) pick('outerwear');
  pick('shoes');
  pick('accessory');
  const glasses = items.find((i) => i.category === 'accessory' && /gözlü/.test(text(i)));
  if (glasses && !selected.includes(glasses) && !weather?.precipitation) selected.push(glasses);
  return selected.length ? selected : items.slice(0, 1);
}
