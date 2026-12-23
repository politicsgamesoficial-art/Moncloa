export const RESHUFFLE_COST = 3;
export const SCANDAL_DRAG = 1.5;
export const MEDIA_LEAK_CHANCE = .1;

export const MINISTER_PROFILES = {
  technical: { label: 'Técnico', description: 'Gestión competente, poca lealtad al partido.' },
  loyal: { label: 'Fiel del partido', description: 'Gestión de base, sin bonificación ni desgaste adicional.' },
  media: { label: 'Mediático', description: 'Gana aprobación, pero aumenta el riesgo de escándalo.' },
};

const baseline = { effects: {} };
function portfolio(label, scope, technical, media, technicalSector, mediaSector) {
  return {
    label, scope,
    impacts: {
      technical: { effects: { ...technical, cohesion: -.3 }, sectorEffects: technicalSector },
      loyal: baseline,
      media: { effects: { approval: .4, ...media }, sectorEffects: mediaSector },
    },
  };
}

export const PORTFOLIOS = {
  economy: portfolio('Economía', 'Deuda pública e industria', { debt: -.5 }, { debt: .2 }, { industry: .4 }),
  interior: portfolio('Interior', 'Confianza y continuidad del transporte', { trust: .5 }, { trust: -.1 }, { transport: .3 }),
  defense: portfolio('Exteriores/Defensa', 'Confianza y capacidad de defensa', { trust: .4 }, { trust: -.1 }, { defense: .5 }),
  health: portfolio('Sanidad', 'Sanidad y servicios públicos', { services: .6 }, { services: .1 }),
  education: portfolio('Educación', 'Servicios públicos y tecnología', { services: .4 }, {}, { technology: .4 }, { technology: .1 }),
  ecology: portfolio('Transición Ecológica', 'Transición ecológica y energía', { climate: .6 }, { climate: .2 }, { energy: .5 }),
};

const portfolioIds = Object.keys(PORTFOLIOS);
export const COALITION_PORTFOLIOS = {
  pp: 'economy', psoe: 'health', vox: 'defense', erc: 'education', frente: 'ecology', bildu: 'health',
  junts: 'economy', aa: 'health', compromis: 'ecology', bng: 'education', pnv: 'economy', cc: 'ecology', upn: 'interior',
};

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const validProfile = profile => typeof profile === 'string' && Object.hasOwn(MINISTER_PROFILES, profile);
const validTurn = (value, elapsed) => Number.isSafeInteger(value) && value >= 0 && value <= elapsed;
export const newMinister = (profile, since) => ({ profile, since, scandal: null });

export function formCabinet({ profiles = {}, elapsed = 0, previous = null, coalition = null } = {}) {
  const ministers = {};
  for (const id of portfolioIds) {
    const incumbent = previous?.ministers[id];
    const owner = coalition?.[id];
    const profile = owner ? 'loyal' : profiles[id] ?? incumbent?.profile ?? 'loyal';
    if (!validProfile(profile)) throw new Error(`Perfil ministerial inválido para ${PORTFOLIOS[id].label}.`);
    const changesHands = previous?.coalition?.[id] !== owner;
    ministers[id] = incumbent?.profile === profile && !changesHands ? incumbent : newMinister(profile, elapsed);
  }
  return { ministers, coalition, reshuffleTurn: previous?.reshuffleTurn ?? null };
}

export function validCabinet(cabinet, elapsed, inOpposition, status) {
  if (!isRecord(cabinet) || !isRecord(cabinet.ministers) || Object.keys(cabinet.ministers).length !== portfolioIds.length ||
      (cabinet.reshuffleTurn !== null && !validTurn(cabinet.reshuffleTurn, elapsed))) return false;
  const { coalition } = cabinet;
  if (coalition !== null) {
    if (inOpposition || (elapsed === 0 && status === 'investiture') || !isRecord(coalition)) return false;
    const entries = Object.entries(coalition);
    if (!entries.length || entries.length >= portfolioIds.length || entries.some(([portfolio, party]) =>
      !Object.hasOwn(PORTFOLIOS, portfolio) || typeof party !== 'string' || !Object.hasOwn(COALITION_PORTFOLIOS, party) ||
      cabinet.ministers[portfolio]?.profile !== 'loyal')) return false;
  }
  return portfolioIds.every(id => {
    const minister = cabinet.ministers[id];
    return isRecord(minister) && validProfile(minister.profile) && validTurn(minister.since, elapsed) &&
      (minister.scandal === null || (typeof minister.scandal === 'string' && minister.scandal.length > 0 && minister.scandal.length <= 120));
  });
}

function addEffects(target, additions) {
  for (const [id, delta] of Object.entries(additions)) target[id] = (target[id] ?? 0) + delta;
}

export function quarterlyCabinetImpact(cabinet) {
  let impact;
  for (const id of portfolioIds) {
    const { profile, scandal } = cabinet.ministers[id];
    if (profile === 'loyal' && !scandal) continue;
    const { effects, sectorEffects } = PORTFOLIOS[id].impacts[profile];
    impact ??= { effects: {} };
    addEffects(impact.effects, effects);
    if (sectorEffects) addEffects(impact.sectorEffects ??= {}, sectorEffects);
    if (scandal) impact.effects.approval = (impact.effects.approval ?? 0) - SCANDAL_DRAG;
  }
  return impact;
}

export function mediaLeakPortfolio(cabinet, roll) {
  for (const id of portfolioIds) {
    const minister = cabinet.ministers[id];
    if (minister.profile !== 'media' || minister.scandal) continue;
    if (roll < MEDIA_LEAK_CHANCE) return id;
    roll -= MEDIA_LEAK_CHANCE;
  }
  return null;
}

export function implicateMinister(cabinet, id, origin, scandal) {
  const minister = cabinet.ministers[id];
  if (minister.scandal || minister.since >= origin) return cabinet;
  return { ...cabinet, ministers: { ...cabinet.ministers, [id]: { ...minister, scandal } } };
}
