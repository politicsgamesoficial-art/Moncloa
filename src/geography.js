import { SPAIN_PATHS } from './spain-geometry.js';

// Coordinates use the same equirectangular projection as the local Natural Earth paths.
// The Canary Islands are translated into the inset, not placed at mainland scale.
const mainland = (label, lon, lat) => ({ label, x: +(30 + (lon + 10) * 30).toFixed(1), y: +(20 + (44 - lat) * 38).toFixed(1) });
const canary = (label, lon, lat) => ({ label, x: +(25 + (lon + 18.5) * 29).toFixed(1), y: +(398 - (lat - 27.5) * 29).toFixed(1) });

export const LOCATIONS = {
  madrid: mainland('Madrid', -3.704, 40.417),
  barcelona: mainland('Barcelona', 2.174, 41.388),
  valencia: mainland('Valencia', -0.376, 39.470),
  seville: mainland('Sevilla', -5.984, 37.389),
  bilbao: mainland('Bilbao', -2.935, 43.263),
  zaragoza: mainland('Zaragoza', -0.889, 41.648),
  malaga: mainland('Málaga', -4.421, 36.721),
  murcia: mainland('Murcia', -1.130, 37.992),
  valladolid: mainland('Valladolid', -4.724, 41.653),
  coruna: mainland('A Coruña', -8.411, 43.363),
  palma: mainland('Palma', 2.650, 39.570),
  tenerife: canary('Tenerife', -16.57, 28.29),
  ceuta: mainland('Ceuta', -5.316, 35.889),
  melilla: mainland('Melilla', -2.938, 35.292),
};

const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

// Each additional project at a location is placed on successive concentric rings.
export function mapMarkers(projects = []) {
  const counts = new Map();
  const markers = [];
  for (const project of projects) {
    const infrastructure = project.infrastructure;
    if (!infrastructure?.kind || !Array.isArray(infrastructure.locations)) continue;
    for (const location of infrastructure.locations) {
      if (!Object.hasOwn(LOCATIONS, location)) continue;
      const index = counts.get(location) || 0;
      counts.set(location, index + 1);
      const ring = Math.ceil(index / 8);
      const angle = ((index - 1) % 8) * Math.PI / 4;
      const point = LOCATIONS[location];
      markers.push({ project, location, x: +(point.x + (index ? Math.cos(angle) * ring * 13 : 0)).toFixed(1), y: +(point.y + (index ? Math.sin(angle) * ring * 13 : 0)).toFixed(1) });
    }
  }
  return markers;
}

const INFRASTRUCTURE_TYPES = [
  { label: 'Vivienda', match: /vivienda|housing/, path: 'M-4 0 0-4 4 0 M-3-1 V4 H3 V-1 M-1 4 V1 H1 V4' },
  { label: 'Agua', match: /agua|water|desala|regadio|inundacion/, path: 'M0-5 C-1-3-4 0-4 2 A4 4 0 0 0 4 2 C4 0 1-3 0-5 Z' },
  { label: 'Ferrocarril', match: /tren|ferrocarril|rail/, path: 'M-3-4 H3 V2 H-3 Z M-3-1 H3 M-2 2-4 5 M2 2 4 5 M-2 4 H2' },
  { label: 'Energía', match: /energi|energet|electri|renovabl|generacion comunitaria/, path: 'M1-5 -3 1 H0 L-1 5 4-2 H1 Z' },
  { label: 'Otras obras', path: 'M-4 0 H4 M0-4 V4' },
];

function markerIcon(path) {
  return `<g class="infrastructure-icon" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></g>`;
}

const legendSymbol = content => `<svg viewBox="-8 -8 16 16" aria-hidden="true">${content}</svg>`;

export function mapLegend() {
  const statusKey = (status, label) => `<li>${legendSymbol(`<g class="infrastructure-marker" data-status="${status}"><circle r="6"/></g>`)}${label}</li>`;
  return `<div class="map-legend"><h3>Leyenda del mapa</h3><ul aria-label="Localidades y estado de las obras"><li>${legendSymbol('<circle class="map-city" r="2.8"/>')}Localidad</li>${statusKey('pending', 'En obra')}${statusKey('completed', 'Terminada')}</ul><ul aria-label="Tipos de obra">${INFRASTRUCTURE_TYPES.map(({ label, path }) => `<li>${legendSymbol(markerIcon(path))}${label}</li>`).join('')}</ul></div>`;
}

export function mapSvg(id, projects = []) {
  const outlines = SPAIN_PATHS.map(path => `<path class="map-outline" d="${path}"/>`).join('');
  const cities = Object.entries(LOCATIONS).map(([key, point]) => `<g class="map-place" data-location="${key}"><circle class="map-city" cx="${point.x}" cy="${point.y}" r="2"/><text class="map-label" x="${point.x + 4}" y="${point.y - 4}">${escape(point.label)}</text></g>`).join('');
  const markers = mapMarkers(projects).map(({ project, location, x, y }) => {
    const status = project.status === 'completed' ? 'completed' : 'pending';
    const description = `${project.name || project.id} — ${LOCATIONS[location].label} — ${status === 'completed' ? 'terminado' : 'en obra'}`;
    const kind = String(project.infrastructure.kind).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const { path } = INFRASTRUCTURE_TYPES.find(type => !type.match || type.match.test(kind));
    return `<g class="infrastructure-marker" data-project="${escape(project.id)}" data-location="${escape(location)}" data-status="${status}" data-kind="${escape(project.infrastructure.kind)}" transform="translate(${x} ${y})" role="img" tabindex="0" aria-label="${escape(description)}"><title>${escape(description)}</title><circle r="7"/>${markerIcon(path)}</g>`;
  }).join('');
  return `<svg id="${escape(id)}" class="spain-map" viewBox="0 0 500 420" role="group" aria-label="Mapa de España e infraestructuras"><title>España e infraestructuras</title><desc>Datos geográficos: Natural Earth, dominio público. Canarias se muestra en un recuadro; los indicadores son nacionales, no regionales.</desc><path class="map-border" d="M15 340 H200 V410 H15 Z"/><text class="map-label" x="21" y="353">Canarias</text>${outlines}${cities}${markers}</svg>`;
}
