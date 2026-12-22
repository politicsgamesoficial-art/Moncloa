// Son coincidencias documentadas con la medida principal, no adhesiones a los
// costes, efectos simulados ni a todos los detalles de la opción del juego.
const housing2026 = 'https://www.rtve.es/noticias/20261123/29n-vivienda-centro-campana-electoral-propuestas-partidos/17324085.shtml';
const pp2026 = 'https://www.rtve.es/noticias/20261121/programa-pp-derogacion-leyes-sanchez-rebajas-fiscales-control-migratorio/17313953.shtml';
const psoe2026 = 'https://www.rtve.es/noticias/20261121/programa-psoe-elecciones-29-noviembre/17315079.shtml';
const vox2026 = 'https://www.rtve.es/noticias/20261121/programa-electoral-vox-29n/17314739.shtml';
const frente2026 = 'https://electosfera.es/2026/generales/programas/fa-programa-electoral-2026.pdf';
const energy2026 = 'https://material-electrico.cdecomunicacion.es/sector-electrico/212815/elecciones-generales-29-n-las-promesas-de-los-partidos-en-materia-energetica';
const grid2026 = 'https://www.elnacional.cat/oneconomia/es/economia/partidos-plantean-plebiscito-en-energia-29n-nuclear-renovables_1730726_102.html';
const programs2023 = 'https://elpais.com/espana/elecciones-generales/2023-07-13/comparador-de-los-programas-electorales-para-las-elecciones-generales-del-23j.html';
const municipalTourismTax = [
  { partyId: 'psoe', url: housing2026, title: 'PSOE: marco estatal para tasas municipales a pernoctaciones turísticas, programa de 2026' },
];

export const PROPOSAL_SUPPORT = {
  'housing-public': [
    { partyId: 'psoe', url: housing2026, title: 'PSOE: construcción de parque público asequible, programa de 2026' },
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: construcción de vivienda pública para alquiler asequible, programa de 2026' },
  ],
  'housing-market': [
    { partyId: 'pp', url: housing2026, title: 'PP: movilizar suelo y agilizar licencias, programa de 2026' },
    { partyId: 'psoe', url: housing2026, title: 'PSOE: movilización del suelo y simplificación urbanística, programa de 2026' },
  ],
  'housing-aid': [
    { partyId: 'psoe', url: housing2026, title: 'PSOE: límites de alquiler en zonas tensionadas, programa de 2026' },
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: límites del alquiler en zonas tensionadas, programa de 2026' },
    { partyId: 'bildu', url: housing2026, title: 'EH Bildu: topes a las rentas de alquiler, programa de 2026' },
  ],
  'housing-alternative': [
    { partyId: 'psoe', url: housing2026, title: 'PSOE: intermediación pública y garantías para movilizar vivienda vacía, programa de 2026' },
    { partyId: 'pnv', url: housing2026, title: 'PNV: movilización de pisos vacíos con garantías al propietario, programa de 2026' },
  ],
  'health-staff': [
    { partyId: 'pp', url: pp2026, title: 'PP: más profesionales y médicos en atención primaria, programa de 2026' },
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: refuerzo de la atención primaria y sus plantillas, programa de 2026' },
  ],
  'energy-renewable': [
    { partyId: 'psoe', url: energy2026, title: 'PSOE: despliegue renovable y almacenamiento energético, programa de 2026' },
    { partyId: 'frente', url: energy2026, title: 'Frente Amplio: renovables y almacenamiento, programa de 2026' },
  ],
  'energy-target': [
    { partyId: 'pp', url: pp2026, title: 'PP: tarifa social para hogares vulnerables, programa de 2026' },
    { partyId: 'psoe', url: programs2023, title: 'PSOE: bonos sociales eléctrico y térmico, programa de 2023' },
  ],
  'energy-alternative': [
    { partyId: 'psoe', url: programs2023, title: 'PSOE: comunidades energéticas y autoconsumo, programa de 2023' },
    { partyId: 'frente', url: energy2026, title: 'Frente Amplio: ayudas a comunidades energéticas y autoconsumo, programa de 2026' },
  ],
  'tax-cut': [
    { partyId: 'pp', url: pp2026, title: 'PP: rebaja del IRPF para rentas medias y bajas, programa de 2026' },
    { partyId: 'vox', url: vox2026, title: 'Vox: rebaja del IRPF, programa de 2026' },
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: rebaja del IRPF para salarios bajos, programa de 2026' },
  ],
  'tax-fraud': [
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: lucha contra el fraude fiscal, programa de 2026' },
  ],
  'labor-wage': [
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: subida del salario mínimo, programa de 2026' },
    { partyId: 'erc', url: 'https://www.abc.es/espana/cataluna/programa-electoral-erc-elecciones-generales-29n-20261129071500-nt.html', title: 'ERC: elevar el salario mínimo y establecer un mínimo catalán, programa de 2026' },
  ],
  'pensions-index': [
    { partyId: 'pp', url: pp2026, title: 'PP: actualización anual de pensiones con el IPC, programa de 2026' },
    { partyId: 'psoe', url: psoe2026, title: 'PSOE: revalorización de pensiones conforme al IPC, programa de 2026' },
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: revalorización automática de pensiones con el IPC, programa de 2026' },
  ],
  'water-desalination': [
    { partyId: 'psoe', url: programs2023, title: 'PSOE: ampliar desalación y reutilización, programa de 2023' },
  ],
  'water-transfer': [
    { partyId: 'vox', url: vox2026, title: 'Vox: interconectar cuencas de agua, programa de 2026' },
  ],
  'education-ratio': [
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: reducción de ratios y refuerzo docente, programa de 2026' },
  ],
  'education-alternative': [
    { partyId: 'pp', url: pp2026, title: 'PP: escuelas infantiles gratuitas de cero a tres años, programa de 2026' },
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: educación gratuita desde los cero años, programa de 2026' },
  ],
  'rail-local': [
    { partyId: 'psoe', url: psoe2026, title: 'PSOE: mantenimiento ferroviario y modernización de Cercanías, programa de 2026' },
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: inversión ferroviaria y refuerzo de Cercanías, programa de 2026' },
  ],
  'tourism-limit': [
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: limitar pisos turísticos en zonas tensionadas, programa de 2026' },
    { partyId: 'pnv', url: housing2026, title: 'PNV: regular alquileres turísticos, programa de 2026' },
    { partyId: 'vox', url: housing2026, title: 'Vox: regular la proliferación de viviendas turísticas, programa de 2026' },
  ],
  'tourism-tax': municipalTourismTax,
  'visitor-levy': municipalTourismTax,
  'migration-border': [
    { partyId: 'pp', url: pp2026, title: 'PP: refuerzo de agentes en la frontera sur, programa de 2026' },
    { partyId: 'vox', url: vox2026, title: 'Vox: refuerzo de fronteras, programa de 2026' },
  ],
  'rural-tax': [
    { partyId: 'pp', url: pp2026, title: 'PP: incentivos fiscales para actividad en zonas despobladas, programa de 2026' },
  ],
  'justice-alternative': [
    { partyId: 'psoe', url: psoe2026, title: 'PSOE: ampliar la cobertura de justicia gratuita, programa de 2026' },
  ],
  'industry-convert': [
    { partyId: 'psoe', url: energy2026, title: 'PSOE: apoyo a la industria limpia y electrificación, programa de 2026' },
    { partyId: 'frente', url: energy2026, title: 'Frente Amplio: inversión en descarbonización industrial, programa de 2026' },
  ],
  'territorial-common': [
    { partyId: 'pp', url: pp2026, title: 'PP: financiación autonómica acordada multilateralmente, programa de 2026' },
    { partyId: 'psoe', url: psoe2026, title: 'PSOE: nuevo sistema de financiación autonómica con recursos adicionales, programa de 2026' },
  ],
  'technology-rules': [
    { partyId: 'psoe', url: psoe2026, title: 'PSOE: leyes de inteligencia artificial y transparencia algorítmica, programa de 2026' },
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: regulación y transparencia de la inteligencia artificial, programa de 2026' },
  ],
  'care-leave': [
    { partyId: 'frente', url: frente2026, title: 'Frente Amplio: conciliación para cuidadores de personas dependientes, programa de 2026' },
  ],
  'grid-invest': [
    { partyId: 'pp', url: energy2026, title: 'PP: refuerzo y ampliación de la capacidad eléctrica, programa de 2026' },
    { partyId: 'psoe', url: energy2026, title: 'PSOE: inversión en ampliación de redes eléctricas, programa de 2026' },
    { partyId: 'vox', url: energy2026, title: 'Vox: eliminar el límite de inversión en redes eléctricas, programa de 2026' },
    { partyId: 'erc', url: grid2026, title: 'ERC: plan urgente de inversión y modernización de la red, programa de 2026' },
    { partyId: 'junts', url: grid2026, title: 'Junts: promover inversión en redes eléctricas, programa de 2026' },
  ],
  'grid-market': [
    { partyId: 'pp', url: energy2026, title: 'PP: desbloquear conexiones y revisar capacidad reservada, programa de 2026' },
    { partyId: 'junts', url: grid2026, title: 'Junts: simplificar los trámites de acceso a la red, programa de 2026' },
  ],
  'grid-demand': [
    { partyId: 'psoe', url: energy2026, title: 'PSOE: almacenamiento, autoconsumo y gestión de la demanda, programa de 2026' },
    { partyId: 'frente', url: energy2026, title: 'Frente Amplio: autoconsumo compartido, baterías y flexibilidad, programa de 2026' },
  ],
};
