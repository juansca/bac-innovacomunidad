export type AtlasPoint = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  color: string;
  label: string;
  layer?: number;
  // Metres. When set, the position was moved and the real one is somewhere within this distance.
  radius?: number;
};

export type Group = { x: number; y: number; sites: AtlasPoint[] };

export function diameter(n: number) {
  return n === 1 ? 16 : n < 10 ? 31 : n < 30 ? 37 : n < 100 ? 43 : 51;
}

// Project in world pixels at the current zoom. Panning and recoloring cannot
// change membership. Merge centroids until the displayed circles no longer overlap.
// This small in-memory implementation targets hundreds of points.
export function groupPoints(points: readonly AtlasPoint[], project: (p: AtlasPoint) => { x: number; y: number }) {
  const groups: Group[] = [];
  for (const site of [...points].sort((a, b) => a.id.localeCompare(b.id))) {
    const { x, y } = project(site);
    const g: Group = { x, y, sites: [site] };
    for (;;) {
      let nearest = -1,
        distance = Infinity;
      for (let i = 0; i < groups.length; i++) {
        const other = groups[i];
        const radius = (diameter(other.sites.length) + diameter(g.sites.length)) / 2 + 4;
        const d = (g.x - other.x) ** 2 + (g.y - other.y) ** 2;
        if (d < radius * radius && d < distance) {
          nearest = i;
          distance = d;
        }
      }
      if (nearest < 0) break;
      const [other] = groups.splice(nearest, 1);
      const fraction = other.sites.length / (g.sites.length + other.sites.length);
      g.x += (other.x - g.x) * fraction;
      g.y += (other.y - g.y) * fraction;
      g.sites.push(...other.sites);
    }
    groups.push(g);
  }
  return groups;
}

// Each site contributes one equal share. The ring shows a distribution of
// sites by color, never a population-weighted indicator value.
export function ring(sites: AtlasPoint[], palette: readonly string[]) {
  const counts = new Map(palette.map((color) => [color, 0]));
  for (const { color } of sites) counts.set(color, (counts.get(color) ?? 0) + 1);
  let end = 0;
  const stops = [];
  for (const [color, n] of counts) {
    if (!n) continue;
    const start = end;
    end += n / sites.length;
    stops.push(`${color} ${start}turn ${end}turn`);
  }
  return `conic-gradient(${stops.join(",")})`;
}
