// Referencias de España, no valores simulados. Las tasas sectoriales son
// variaciones interanuales del indicador indicado, no crecimiento del PIB sectorial.
export const SECTOR_REFERENCES = {
  technology: {
    indicator: 'Afiliación de autónomos en telecomunicaciones, programación, consultoría e infraestructura informática (proxy parcial de tecnología)',
    value: '+15,7 % interanual',
    period: 'Noviembre de 2026 respecto a noviembre de 2025',
    url: 'https://revista.seg-social.es/-/afiliaci%C3%B3n-noviembre-2026',
    annualChange: 15.7
  },
  defense: {
    indicator: 'Facturación de la industria de defensa y seguridad, incluida la parte militar aeronáutica y espacial; estimación PwC para TEDAE',
    value: '9.364 millones de euros; +16,4 % interanual',
    period: '2024 respecto a 2023',
    url: 'https://www.defensa.gob.es/Galerias/gabinete/red/2025/11/p-44-46-red-432-tedae.pdf',
    annualChange: 16.4
  },
  agriculture: {
    indicator: 'Afiliación media del Régimen General en agricultura, ganadería, silvicultura y pesca (excluye autónomos)',
    value: '+7,4 % interanual',
    period: 'Noviembre de 2026 respecto a noviembre de 2025',
    url: 'https://revista.seg-social.es/-/afiliaci%C3%B3n-noviembre-2026',
    annualChange: 7.4
  },
  industry: {
    indicator: 'Índice general de cifra de negocios industrial, serie corregida de efectos estacionales y de calendario',
    value: '+0,3 % en la media anual; datos provisionales',
    period: 'Año 2025 respecto a 2024',
    url: 'https://www.ine.es/dyngs/Prensa/es/ICN1225.htm',
    annualChange: 0.3
  },
  tourism: {
    indicator: 'Llegadas de turistas internacionales con pernoctación (proxy de turismo; excluye turismo nacional)',
    value: '96.770.515 turistas; +3,2 % interanual; datos provisionales',
    period: 'Año 2025 respecto a 2024',
    url: 'https://www.ine.es/dyngs/Prensa/FRONTUR1225.htm',
    annualChange: 3.2
  },
  energy: {
    indicator: 'Demanda eléctrica nacional sin autoconsumo (proxy de energía, no del conjunto energético)',
    value: '256.086 GWh; +2,8 % interanual sin corrección',
    period: 'Año 2025 respecto a 2024',
    url: 'https://www.ree.es/es/sala-de-prensa/actualidad/nota-de-prensa/2026/03/el-sistema-electrico-espanol-en-2025-aumenta-la-demanda-de-electricidad-la-generacion-y-la-potencia-instalada',
    annualChange: 2.8
  },
  construction: {
    indicator: 'Afiliación media en construcción, suma del Régimen General y autónomos',
    value: '+7,6 % interanual',
    period: 'Noviembre de 2026 respecto a noviembre de 2025',
    url: 'https://revista.seg-social.es/-/afiliaci%C3%B3n-noviembre-2026',
    annualChange: 7.6
  },
  transport: {
    indicator: 'Afiliación en transporte y almacenamiento del Régimen General (proxy de actividad del transporte)',
    value: '+6,9 % interanual',
    period: 'Diciembre de 2025 respecto a diciembre de 2024',
    url: 'https://revista.seg-social.es/-/la-seguridad-social-suma-en-2025-medio-millon-de-afiliados-por-cuarto-a%C3%B1o-consecutivo-y-se-acerca-a-los-21-9-millones-de-ocupados',
    annualChange: 6.9
  }
};

// Afiliados y personas pensionistas contributivas, en millones. No son el
// número de pensiones: una persona puede percibir más de una prestación.
// Los porcentajes de 65+ son la estructura proyectada por el INE en 2024,
// calculados sumando las edades de 65 y más y dividiendo por el total de
// cada año; son un escenario condicionado, no observaciones ni predicciones.
export const DEMOGRAPHIC_REFERENCE = {
  affiliates: 22.613129,
  pensioners: 9.6,
  period: 'Noviembre de 2026: afiliación media observada y pensionistas contributivos redondeados; proyección INE 2024-2074 a 1 de enero',
  affiliatesUrl: 'https://revista.seg-social.es/-/afiliaci%C3%B3n-noviembre-2026',
  pensionersUrl: 'https://revista.seg-social.es/-/nomina-pensiones-noviembre-2026',
  projectionUrl: 'https://www.ine.es/jaxi/Tabla.htm?L=0&tpx=79964',
  oldAgeShares: { 2024: 20.42, 2030: 22.37, 2040: 27.02, 2050: 30.31, 2060: 30.35, 2070: 29.99, 2074: 30.29 },
  // Proporciones sobre residentes de 18 o más años, calculadas de la misma
  // tabla del INE. No son inscripciones en el censo electoral ni participación.
  adultShares: {
    2024: { older: 24.4541, women: 51.5005 },
    2030: { older: 26.1936, women: 51.4369 },
    2040: { older: 31.267, women: 51.5241 },
    2050: { older: 35.316, women: 51.6334 },
    2060: { older: 35.201, women: 51.6274 },
    2070: { older: 34.722, women: 51.5138 },
    2074: { older: 35.1489, women: 51.4542 }
  }
};

// La distribución es una estimación gráfica de Ateneo, no tipos efectivos
// ni cuotas de toda la población. La URL enlaza los datos de base de AEAT.
export const IRPF_REFERENCE = {
  period: 'Ejercicio 2024; estimación de Ateneo del Dato según la gráfica aportada',
  declarations: 24600000,
  url: 'https://sede.agenciatributaria.gob.es/AEAT/Contenidos_Comunes/La_Agencia_Tributaria/Estadisticas/Publicaciones/sites/irpf/2024/jrubik44f38c9763dcbab3c37bf89a198eb3c9df86509c.html',
  groups: [
    { label: '50 % con menos ingresos', share: 50, quota: 5 },
    { label: '40 % intermedio', share: 40, quota: 40 },
    { label: '9 % siguiente', share: 9, quota: 34 },
    { label: '1 % con más ingresos', share: 1, quota: 21 }
  ]
};

// Lectura aproximada en puntos porcentuales de la gráfica proporcionada:
// mujeres menos hombres y mayores de 65 menos jóvenes de 18 a 24 años.
// El enlace lleva a la encuesta CIS de base, no a la gráfica de Ateneo;
// sus brechas ajustadas no son resultados observados ni porcentajes de voto total.
export const VOTE_REFERENCE = {
  period: '29 de noviembre de 2026; estimaciones ajustadas a resultados, lectura aproximada de la gráfica de Ateneo',
  url: 'https://www.cis.es/documents/d/guest/es3584mar_A-pdf',
  groups: {
    pp: { gender: 3, age: 19 },
    psoe: { gender: 8, age: 16 },
    vox: { gender: -6, age: -15 },
    frente: { gender: 0, age: -6 }
  }
};

// Las dos primeras entradas transcriben las imágenes aportadas: no se ha
// localizado un enlace permanente a ellas. Los enlaces son fuentes de base,
// no atribuyen a la AEAT o al CIS las estimaciones propias de Ateneo.
export const ATENEO_REFERENCES = [
  {
    title: '¿Quién paga el impuesto sobre la renta?',
    period: 'Ejercicio 2024',
    detail: 'España, ámbito de la estadística AEAT: estimación de Ateneo sobre 24,6 millones de declaraciones. Los grupos 50 %, 40 %, 9 % y 1 % concentran respectivamente el 5 %, 40 %, 34 % y 21 % de la cuota. Gráfica aportada; enlace a la estadística base, no a la gráfica.',
    url: 'https://sede.agenciatributaria.gob.es/AEAT/Contenidos_Comunes/La_Agencia_Tributaria/Estadisticas/Publicaciones/sites/irpf/2024/jrubik44f38c9763dcbab3c37bf89a198eb3c9df86509c.html'
  },
  {
    title: 'Brecha de género y edad de los partidos',
    period: 'Elecciones del 29 de noviembre de 2026',
    detail: 'España: lecturas aproximadas en puntos porcentuales de una estimación ajustada de Ateneo. La serie combina postelectorales CIS de 2015–2019 con estimaciones ajustadas a resultados de 2023 y 2026. Gráfica aportada; enlace a la encuesta CIS, no a la gráfica.',
    url: 'https://www.cis.es/documents/d/guest/es3584mar_A-pdf'
  },
  {
    title: 'Hipótesis Rufián: ¿Un frente de izquierdas?',
    period: 'Febrero de 2026; barómetro CIS de enero de 2026',
    detail: 'España: estimación hipotética de Ateneo con metodología propia, no resultado electoral; un frente de izquierdas obtendría entre 59 y 63 escaños.',
    url: 'https://ateneodeldato.com/hipotesis-rufian-un-frente-de-izquierdas/'
  },
  {
    title: 'Barómetro de vivienda: prórroga del alquiler',
    period: 'Abril de 2026',
    detail: 'Sondeo de Ateneo para The Left: cerca del 74 % de los encuestados estaba de acuerdo con que los inquilinos pudieran prorrogar su contrato hasta dos años. Es opinión declarada, no apoyo oficial de los partidos.',
    url: 'https://ateneodeldato.com/la-prorroga-de-los-alquileres/'
  },
  {
    title: 'Percepción de imparcialidad de la justicia',
    period: 'Junio de 2026',
    detail: 'Encuesta de Ateneo para elDiario.es (1.500 personas): el 47,8 % no consideraba imparcial a la justicia y el 34,9 % consideraba objetiva la actuación de jueces y fiscales.',
    url: 'https://ateneodeldato.com/la-mayoria-de-espanoles-duda-sobre-la-imparcialidad-de-la-justicia/'
  },
  {
    title: 'Barómetro sobre tecnoligarcas e inteligencia artificial',
    period: 'Septiembre de 2026',
    detail: 'Sondeo de Ateneo en España: el 80 % confiaría poco o nada en una IA para decidir su voto; el 44 % cree que España depende demasiado de las grandes tecnológicas de EE. UU. y China.',
    url: 'https://ateneodeldato.com/publicamos-en-abierto-los-resultados-de-nuestro-barometro-de-septiembre-sobre-tecnoligarcas-e-ia-en-espana/'
  }
];
