import { atlasWaves, type AtlasLocation, type AtlasState } from "./atlasSchema";

// Artificial closed cohort. Real survey data must never enter this browser fixture.
export const atlasScenarioVersion = "cordoba-synthetic-v1";
export type HouseholdResponse = {
  income: boolean | null;
  crowding: boolean | null;
  water: boolean | null;
  transfer: boolean | null;
  assistance: boolean | null;
  reducedPortion: boolean | null;
  skippedMeal: boolean | null;
  foodRestriction: boolean | null;
};
type Context = {
  ndvi: number | null;
  temperature: number | null;
  ndbi: number | null;
  produce: number | null;
  service: number | null;
  freshMeals: number | null;
};
type Member = { id: string; key: number; initialMonths: number; states: (AtlasState | null)[] };
type Household = { id: string; responses: HouseholdResponse[]; members: Member[] };
export type SyntheticGroup = { location: AtlasLocation; context: Context[]; households: Household[] };

// Rounded GeoRef locality centroids only. Counts and radii are arbitrary;
// points are not geocoded and do not follow municipal boundaries.
// https://apis.datos.gob.ar/georef/api/localidades?id=1401401003,14021290,1402115002,14105190,14147210
const centers = [
  { locality: "Córdoba Capital", lat: -31.415, lng: -64.179, count: 380, radius: 0.085 },
  { locality: "La Calera", lat: -31.35, lng: -64.338, count: 27, radius: 0.017 },
  { locality: "Malagueño", lat: -31.467, lng: -64.359, count: 18, radius: 0.012 },
  { locality: "Monte Cristo", lat: -31.342, lng: -63.947, count: 24, radius: 0.013 },
  { locality: "Villa Allende", lat: -31.294, lng: -64.298, count: 31, radius: 0.02 },
];

export const atlasLocalities = centers.map((c) => c.locality);

// Explicit integer arithmetic keeps the scenario reproducible across JS engines.
function generator(seed: number) {
  return () => {
    seed = (seed + 0x9e3779b9) | 0;
    let z = seed;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
  };
}

function makeLocations(): AtlasLocation[] {
  const random = generator(4811);
  const locations: AtlasLocation[] = [];
  const occupied = new Set<string>();
  for (const center of centers) {
    let remaining = center.count;
    while (remaining) {
      const x = 2 * random() - 1;
      const y = 2 * random() - 1;
      if (x * x + y * y > 1) continue;
      const lat = Math.round((center.lat + y * center.radius) * 1000) / 1000;
      const lng = Math.round((center.lng + x * center.radius * 1.24) * 1000) / 1000;
      const key = `${lat},${lng}`;
      if (occupied.has(key)) continue;
      occupied.add(key);
      const sequence = String(locations.length + 1).padStart(3, "0");
      locations.push({
        id: "SIM-C" + sequence,
        name: "Comedor " + sequence,
        locality: center.locality,
        lat,
        lng,
      });
      remaining--;
    }
  }
  return locations;
}

export const syntheticLocations = makeLocations();

export function generateGroup(location: AtlasLocation): SyntheticGroup {
  const sequence = location.id.slice(-3);
  const random = generator(8041 + Number(sequence));
  const shift = random() - 0.5;
  const greenspace = random();
  const stores = Math.floor(12 * random());
  const days = 2 + Math.floor(6 * random());
  const context = atlasWaves.map((_, i): Context => {
    const missingImage = random() < 0.08;
    const missingMenu = random() < 0.07;
    const vegetation = 0.08 + 0.56 * greenspace + [0.11, 0.04, 0, 0.09][i];
    const service = days === 7 || random() < 0.8 ? days : days + 1;
    return {
      ndvi: missingImage ? null : Math.round((vegetation + random() * 0.04) * 100) / 100,
      ndbi: missingImage ? null : Math.round((0.25 - greenspace * 0.65 + random() * 0.14) * 100) / 100,
      temperature: missingImage
        ? null
        : Math.round(([37, 25, 21, 32][i] + random() * 9 - greenspace * 9) * 10) / 10,
      produce: random() < 0.05 ? null : stores + Math.floor(random() * 2),
      service: missingMenu ? null : service,
      freshMeals: missingMenu ? null : Math.floor(random() * (service + 1)),
    };
  });
  const response = (p: number, missing: boolean) => (missing || random() < 0.04 ? null : random() < p);
  const missingCategory = atlasWaves.map(() => (random() < 0.02 ? 1 : 0.04 + random() * 0.24));

  const households = Array.from({ length: 13 + Math.floor(random() * 21) }, (_, h) => {
    const suffix = sequence + "-" + String(h + 1).padStart(2, "0");
    const stability = random() - 0.5;
    const crowding = random() < 0.22 + shift * 0.28;
    const water = random() < 0.13 + shift * 0.21;
    // Separate random stream preserves the original 23 metrics and trained model.
    const access = generator(3_200_000 + Number(sequence) * 100 + h);
    const latent = 0.65 * shift + 0.35 * stability;
    const responses = atlasWaves.map((): HouseholdResponse => {
      const missing = random() < 0.12;
      const reducedPortion = missing || access() < 0.04 ? null : access() < 0.27 + 0.42 * latent;
      const skippedMeal = missing || access() < 0.04 ? null : access() < 0.15 + 0.26 * latent;
      return {
        income: response(0.46 + shift * 0.48 + stability * 0.4, missing),
        crowding: missing || random() < 0.04 ? null : crowding,
        water: missing || random() < 0.04 ? null : water,
        transfer: response(0.6 + shift * 0.38, missing),
        assistance: response(0.42 + shift * 0.42, missing),
        reducedPortion,
        skippedMeal,
        // Use complete pairs even when the single available response is positive.
        foodRestriction: reducedPortion === null || skippedMeal === null ? null : reducedPortion || skippedMeal,
      };
    });
    const members = Array.from({ length: 1 + Math.floor(random() * 3) }, (_, child) => {
      const initialMonths = 24 + Math.floor(183 * random());
      // Shared latent offsets deliberately create arbitrary clustering.
      // No anthropometric calculation, causal model or calibrated prevalence.
      let score = random();
      const states = missingCategory.map((missing, wave): AtlasState | null => {
        if (wave && random() < 0.13) score = random();
        if (random() < missing) return null;
        if (score < 0.1 + shift * 0.11 + stability * 0.04) return "low";
        if (score > 0.8 - shift * 0.17) return "high";
        return "reference";
      });
      const key = Number(sequence) * 1000 + h * 10 + child;
      return { id: `SIM-N${suffix}-${child + 1}`, key, initialMonths, states };
    });
    return { id: `SIM-H${suffix}`, responses, members };
  });
  return { location, context, households };
}
