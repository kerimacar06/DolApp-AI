// Finds which part of the avatar is under a finger. Mirrors the vertex shader in Avatar.js.
// x and y run from -1 to 1 across the view, with y pointing up.
export function pickCategory(model, { x, y, angle, aspect }) {
  const zoom = model.scale,
    unit = 94 / zoom,
    a = Math.cos(angle),
    b = Math.sin(angle);
  const px = (x * unit) / aspect,
    py = y * unit;
  let depth = -Infinity,
    hit = null;
  for (const { vertices, owners } of model.groups) {
    let owner = 0;
    for (let i = 0; i < vertices.length; i += 39) {
      while (i >= owners[owner][0]) owner++;
      if (vertices[i + 12] < -0.5) continue; // the shadow on the floor
      const p = [];
      for (let k = 0; k < 3; k++) {
        const j = i + k * 13,
          vx = vertices[j],
          vz = vertices[j + 2];
        const z = -b * vx + a * vz;
        p.push(a * vx + b * vz, vertices[j + 1] - 89 - 0.085 * z, z);
      }
      const area = (p[3] - p[0]) * (p[7] - p[1]) - (p[6] - p[0]) * (p[4] - p[1]);
      if (!area) continue;
      const s = ((p[3] - px) * (p[7] - py) - (p[6] - px) * (p[4] - py)) / area,
        t = ((p[6] - px) * (p[1] - py) - (p[0] - px) * (p[7] - py)) / area,
        u = 1 - s - t;
      if (s < 0 || t < 0 || u < 0) continue;
      const z = s * p[2] + t * p[5] + u * p[8];
      if (z > depth) {
        depth = z;
        hit = {
          category: owners[owner][1],
          x: s * vertices[i] + t * vertices[i + 13] + u * vertices[i + 26],
          y: s * vertices[i + 1] + t * vertices[i + 14] + u * vertices[i + 27],
        };
      }
    }
  }
  if (!hit) return null;
  if (hit.category) return hit.category;
  // Bare skin: what could be worn there?
  const { neck, wrist, hand, belt, ankle } = model.marks;
  if (hit.y > neck || (hit.y < wrist && Math.abs(hit.x) > hand && hit.y > wrist - 30)) return 'accessory';
  if (hit.y > belt || Math.abs(hit.x) > hand) return 'top';
  return hit.y > ankle ? 'bottom' : 'shoes';
}
