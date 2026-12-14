const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
export const fields = [
  ['height', 'Boy', 'cm', 90, 245],
  ['weight', 'Kilo', 'kg', 20, 300],
  ['leg', 'İç bacak', 'cm', 30, 125],
  ['arm', 'Kol boyu', 'cm', 25, 105],
  ['waist', 'Bel çevresi', 'cm', 35, 220],
];

export function parseProfile(values) {
  const profile = {};
  for (const [key, label, unit, min, max] of fields) {
    const raw = String(values[key] ?? '')
      .trim()
      .replace(',', '.');
    if (!raw && key !== 'height' && key !== 'weight') continue;
    const number = Number(raw);
    if (!/^\d+(\.\d+)?$/.test(raw) || number < min || number > max)
      return { error: label + ' için ' + min + '–' + max + ' ' + unit + ' arası bir değer gir.' };
    profile[key] = number;
  }
  if (profile.leg && (profile.leg > profile.height * 0.57 || profile.leg < profile.height * 0.29))
    return { error: 'İç bacak boyunu ağdan yere kadar ölçerek kontrol et.' };
  if (profile.arm && (profile.arm > profile.height * 0.5 || profile.arm < profile.height * 0.22))
    return { error: 'Kol boyunu omuzdan bileğe kadar ölçerek kontrol et.' };
  return { profile };
}

// Relative proportions in a 176-unit modelling space. These are visual estimates only.
export function dimensions({ height, weight, leg, arm, waist }) {
  const mass = clamp((Math.sqrt(weight / 70) * 176) / height, 0.72, 1.65);
  return {
    leg: leg ? (leg * 176) / height : 80,
    arm: arm ? (arm * 176) / height : 60,
    waist: waist ? clamp((waist * 176) / height / 5.63, 9, 37) : 14.5 * mass,
    shoulder: 18.7 * (0.62 + 0.38 * mass),
    hip: 16.6 * (0.35 + 0.65 * mass),
    mass,
    scale: clamp(0.98 + (height - 175) * 0.0016, 0.85, 1.025),
  };
}
