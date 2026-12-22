import { moreDecisions } from './questions.js';

export const METRICS = {
  approval: { label: 'Aprobación', unit: '%', min: 0, max: 100, start: 52, better: 1, description: 'Respaldo ciudadano a tu gobierno. Influye en el resultado electoral.' },
  growth: { label: 'Crecimiento', unit: '%', min: -12, max: 12, start: 1.9, better: 1, description: 'Evolución anual del PIB simulado. Ayuda a reducir el paro y la deuda.' },
  unemployment: { label: 'Desempleo', unit: '%', min: 2, max: 40, start: 11.2, better: -1, description: 'Población activa sin empleo. Un paro elevado desgasta al gobierno.' },
  debt: { label: 'Deuda pública', unit: '% PIB', min: 20, max: 220, start: 105.2, better: -1, description: 'Deuda respecto al PIB. Más inversión cuesta dinero; una deuda elevada resta confianza.' },
  services: { label: 'Servicios públicos', unit: '/100', min: 0, max: 100, start: 58, better: 1, description: 'Capacidad de la sanidad, la educación y las redes de protección social.' },
  cohesion: { label: 'Cohesión social', unit: '/100', min: 0, max: 100, start: 55, better: 1, description: 'Convivencia, equilibrio territorial y acceso a oportunidades.' },
  climate: { label: 'Transición ecológica', unit: '/100', min: 0, max: 100, start: 49, better: 1, description: 'Resiliencia frente a la sequía y avance de la descarbonización.' },
  trust: { label: 'Confianza institucional', unit: '/100', min: 0, max: 100, start: 57, better: 1, description: 'Credibilidad de las instituciones. Cuenta en las urnas junto a la aprobación y la cohesión.' },
  seats: { label: 'Apoyo parlamentario', unit: 'escaños', min: 0, max: 350, start: 178, better: 1, description: 'Diputados que apoyan al gobierno. Necesitas 176 para aprobar reformas.' },
};

export const GAME_MODES = {
  easy: { label: 'Fácil', seats: METRICS.seats.start, description: 'Puedes aprobar reformas y presupuestos con tu mayoría propia.' },
  medium: { label: 'Medio', seats: 165, partners: 2, description: 'Negocia la investidura y el apoyo a las cuentas con uno o dos socios.' },
  hard: { label: 'Difícil', seats: 2, description: 'Empiezas en la oposición con dos diputados. Vota en el Congreso y busca la investidura tras las elecciones.' },
};

const option = (id, label, description, effects, delayed = null, advantage, disadvantage, groupEffects) => ({ id, label, description, effects, delayed, advantage, disadvantage, groupEffects });
const later = (turns, effects, text) => ({ turns, effects, text });

export const DECISIONS = [
  {
    id: 'housing', repeatYears: 12, category: 'Vivienda', title: 'Un país para vivir. No solo para invertir.',
    brief: 'Los alquileres suben y los jóvenes retrasan su emancipación. Las calles piden una respuesta. El Consejo de Ministros espera tu decisión.',
    context: 'La vivienda enfrenta a inquilinos, propietarios y socios de gobierno. No hay una solución sin costes.',
    options: [
      option('housing-public', 'Construir un parque público de vivienda', 'La construcción pública reserva hogares asequibles durante décadas, aunque los solares y las obras tardarán en convertirse en llaves para las familias.', { debt: 2.4, approval: 3, cohesion: 3, seats: -2 }, later(3, { cohesion: 6, approval: 4, services: 2 }, 'Las primeras viviendas públicas se entregan: mejora el acceso a un hogar.'), 'Amplía la oferta pública asequible.', 'La inversión eleva la deuda y tensiona la coalición.', { low: { approval: 2, income: 20, security: 2 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: -1, income: -10, security: 0 } }),
      option('housing-market', 'Liberar suelo y agilizar las licencias', 'Liberar suelo acelera la promoción privada y la contratación, pero puede extender la urbanización sin asegurar precios accesibles para quienes más lo necesitan.', { growth: 0.4, debt: -0.5, cohesion: -3, climate: -2, seats: 2 }, later(2, { unemployment: -0.4, approval: 1 }, 'La construcción gana actividad y genera empleo.'), 'Aumenta la actividad constructora.', 'Reduce garantías de asequibilidad y presiona el territorio.', { low: { approval: -2, income: -10, security: -1 }, middle: { approval: -1, income: -5, security: -1 }, high: { approval: 2, income: 25, security: 1 } }),
      option('housing-aid', 'Pactar ayudas al alquiler y límites en zonas tensas', 'Las ayudas y los límites pretenden contener el esfuerzo de los inquilinos en mercados tensionados, aunque requieren presupuesto y pueden desincentivar parte de la oferta.', { debt: 1.2, approval: 4, cohesion: 1, trust: -1, seats: -1 }, null, 'Alivia el alquiler de los hogares.', 'Exige gasto y enfrenta a propietarios y socios.', { low: { approval: 3, income: 35, security: 2 }, middle: { approval: 2, income: 20, security: 1 }, high: { approval: -2, income: -25, security: -1 } }),
      option('housing-alternative', 'Movilizar viviendas vacías mediante acuerdos municipales y rehabilitación', 'Los ayuntamientos financiarán reformas y ofrecerán garantías a propietarios que cedan pisos vacíos con alquiler limitado; la rehabilitación tarda y requiere recursos de gestión local.', {"debt":1,"cohesion":3,"climate":1,"trust":1}, later(2, {"services":2,"approval":2}, 'Las primeras viviendas rehabilitadas salen al alquiler asequible.'), 'Recupera viviendas existentes para alquiler asequible.', 'La rehabilitación cuesta dinero y limita ingresos de propietarios.', { low: { approval: 2, income: 25, security: 2 }, middle: { approval: 1, income: 12, security: 1 }, high: { approval: -1, income: -15, security: -1 } }),
    ],
  },
  {
    id: 'health', category: 'Sanidad', title: 'Las listas de espera no pueden esperar.',
    brief: 'Los hospitales alertan del agotamiento de sus plantillas. Las comunidades reclaman financiación y la oposición exige resultados.',
    context: 'Una respuesta rápida no siempre construye un sistema más resistente.',
    options: [
      option('health-staff', 'Reforzar la atención primaria y las plantillas', 'Los contratos estables refuerzan centros de salud y plantillas hospitalarias, mejorando la atención pública; el aumento sostenido de personal obliga a dedicar más recursos presupuestarios.', { services: 7, debt: 1.8, approval: 3, unemployment: -0.2 }, null, 'Refuerza la capacidad sanitaria pública.', 'La contratación permanente aumenta el gasto.', { low: { approval: 2, income: 0, security: 2 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 1 } }),
      option('health-contract', 'Concertar intervenciones con centros privados', 'Los conciertos compran intervenciones a clínicas privadas para reducir demoras rápidamente, aunque cuestan recursos públicos y generan disputas sobre la capacidad del sistema público.', { services: 3, approval: 2, debt: 0.8, cohesion: -2, seats: -3 }, null, 'Reduce listas de espera a corto plazo.', 'La coalición se divide y los conciertos cuestan dinero.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 1, income: 0, security: 0 } }),
      option('health-digital', 'Reorganizar la asistencia y digitalizar las citas', 'La reorganización de agendas y la digitalización de citas requieren adaptación de profesionales y pacientes; sus beneficios aparecen más tarde y parte de la población encontrará barreras.', { debt: 0.5, trust: 1, approval: -1 }, later(2, { services: 5, approval: 2 }, 'La nueva gestión de citas reduce demoras en atención primaria.'), 'Mejora la gestión de citas con el tiempo.', 'La espera inicial y la adaptación digital generan rechazo.', { low: { approval: -1, income: 0, security: -1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 1, income: 0, security: 0 } }),
      option('health-alternative', 'Financiar equipos móviles y atención domiciliaria', 'Equipos compartidos entre municipios atenderán a pacientes frágiles en sus domicilios y zonas aisladas; el despliegue consume recursos y deja menos margen para ampliar hospitales.', {"services":4,"debt":1.1,"cohesion":2,"approval":1}, null, 'Acerca la atención a pacientes con movilidad reducida.', 'Su despliegue exige gasto y desplaza recursos hospitalarios.', { low: { approval: 2, income: 0, security: 2 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('health-cuts', 'Reducir contrataciones y prestaciones sanitarias', 'La contención de plantillas y prestaciones reduce el gasto sanitario, pero prolonga las esperas y debilita la atención pública.', { debt: -1.2, services: -5, approval: -3, unemployment: 0.2 }, null, 'Reduce las necesidades de financiación.', 'Deteriora la atención y el empleo sanitario.', { low: { approval: -3, income: -10, security: -3 }, middle: { approval: -2, income: -5, security: -2 }, high: { approval: -1, income: 0, security: -1 } }),
    ],
  },
  {
    id: 'energy', category: 'Energía', title: 'La factura entra en el Consejo de Ministros.',
    brief: 'Una subida del gas encarece la electricidad. Familias e industria reclaman protección antes del invierno.',
    context: 'Proteger el presente y cambiar el modelo energético compiten por el mismo presupuesto.',
    options: [
      option('energy-subsidy', 'Bonificar temporalmente la factura', 'La bonificación reduce temporalmente la factura eléctrica de hogares y empresas durante el invierno, pero también subsidia consumos elevados y retrasa incentivos al ahorro energético.', { approval: 4, growth: 0.2, debt: 1.6, climate: -2 }, null, 'Reduce rápidamente la factura energética.', 'La ayuda general cuesta dinero y favorece consumos altos.', { low: { approval: 2, income: 30, security: 1 }, middle: { approval: 2, income: 25, security: 1 }, high: { approval: 2, income: 40, security: 1 } }),
      option('energy-renewable', 'Acelerar renovables y almacenamiento', 'La inversión acelera parques renovables y almacenamiento para reducir la dependencia exterior; el desembolso es inmediato y algunos territorios rechazan la ocupación de suelo.', { debt: 1.4, climate: 5, seats: -2 }, later(2, { growth: 0.4, climate: 4, approval: 2 }, 'Los nuevos parques y baterías reducen la dependencia energética.'), 'Reduce la dependencia energética a medio plazo.', 'Aumenta la deuda y provoca conflictos territoriales.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 1, income: 0, security: 0 }, high: { approval: 1, income: 5, security: 0 } }),
      option('energy-target', 'Proteger solo a hogares vulnerables', 'La ayuda se concentra en hogares vulnerables para contener el gasto público y proteger suministros básicos, mientras muchas familias de renta media quedan fuera.', { debt: 0.6, cohesion: 3, approval: -1, trust: 2 }, null, 'Protege suministros de hogares vulnerables.', 'Las rentas medias soportan la factura sin ayuda.', { low: { approval: 3, income: 35, security: 3 }, middle: { approval: -2, income: -10, security: -1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('energy-alternative', 'Impulsar comunidades energéticas locales', 'Las comunidades vecinales recibirán préstamos y asistencia para instalar generación compartida; abaratan parte del consumo, pero requieren inversión pública y no llegan de inmediato a todos.', {"debt":0.9,"climate":4,"cohesion":2}, later(2, {"approval":2,"growth":0.2}, 'Las comunidades energéticas empiezan a producir electricidad compartida.'), 'Permite compartir generación y ahorro local.', 'La financiación cuesta y los resultados tardan.', { low: { approval: 1, income: 10, security: 1 }, middle: { approval: 2, income: 15, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'tax', category: 'Fiscalidad', title: '¿Quién paga el siguiente paso?',
    brief: 'Hacienda propone una reforma tributaria. Hay margen para recaudar más o para estimular el consumo, pero no para ambas cosas a la vez.',
    context: 'Los efectos fiscales también repercuten en la confianza y la actividad.',
    options: [
      option('tax-progressive', 'Elevar la contribución de las rentas altas', 'Una contribución mayor de las rentas altas proporciona recursos para las cuentas públicas y reduce desigualdades, aunque parte de la inversión y del apoyo parlamentario puede resentirse.', { debt: -1.7, cohesion: 4, growth: -0.2, seats: -3, approval: 1 }, null, 'Reduce la deuda y mejora la cohesión.', 'Las rentas altas pagan más y algunos socios se oponen.', { low: { approval: 2, income: 0, security: 1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: -4, income: -55, security: -2 } }),
      option('tax-cut', 'Bajar el impuesto sobre la renta', 'La rebaja del impuesto aumenta la renta disponible de quienes tributan y sostiene el consumo, pero reduce ingresos públicos y obliga a contener servicios.', { approval: 4, growth: 0.3, debt: 2, services: -2 }, null, 'Aumenta la renta disponible de contribuyentes.', 'Eleva la deuda y reduce recursos para servicios.', { low: { approval: 0, income: 5, security: -1 }, middle: { approval: 2, income: 25, security: 0 }, high: { approval: 3, income: 55, security: 1 } }),
      option('tax-fraud', 'Reforzar la lucha contra el fraude', 'Más inspectores y mejores herramientas persiguen rentas ocultas y recuperan ingresos con el tiempo; la contratación cuesta inicialmente y aumenta la presión sobre contribuyentes inspeccionados.', { debt: 0.4, trust: 3 }, later(2, { debt: -1.8, services: 2 }, 'La inspección recupera ingresos antes ocultos al fisco.'), 'Recupera ingresos fiscales y confianza institucional.', 'La inspección exige gasto inicial y controles adicionales.', { low: { approval: 1, income: 0, security: 0 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: -1, income: -10, security: 0 } }),
      option('tax-alternative', 'Rebajar impuestos indirectos básicos y gravar bienes de lujo', 'Hacienda reducirá la carga sobre productos esenciales y compensará parte con un gravamen a bienes de lujo; la recaudación inicial cae y algunos comercios protestan.', {"approval":1,"cohesion":3,"debt":0.8,"growth":0.1}, null, 'Alivia el coste de productos esenciales.', 'Reduce ingresos públicos y encarece bienes de lujo.', { low: { approval: 3, income: 25, security: 2 }, middle: { approval: 2, income: 15, security: 1 }, high: { approval: -2, income: -30, security: -1 } }),
    ],
  },
  {
    id: 'labor', category: 'Empleo', title: 'El empleo crece. La estabilidad, no tanto.',
    brief: 'Los sindicatos piden salarios dignos y las empresas reclaman flexibilidad. La negociación colectiva está al límite.',
    context: 'Repartir los beneficios del crecimiento puede tensionar la contratación.',
    options: [
      option('labor-wage', 'Subir el salario mínimo con fuerza', 'Una subida intensa del salario mínimo eleva los ingresos de trabajadores peor pagados y mejora su posición negociadora, aunque algunas pequeñas empresas pueden reducir contratación.', { cohesion: 5, approval: 3, growth: -0.2, unemployment: 0.3, seats: -2 }, null, 'Mejora los salarios más bajos.', 'Aumenta costes laborales y puede frenar contrataciones.', { low: { approval: 3, income: 50, security: 2 }, middle: { approval: 1, income: 5, security: 0 }, high: { approval: -1, income: -10, security: -1 } }),
      option('labor-hiring', 'Bonificar la contratación indefinida', 'Las bonificaciones premian contratos indefinidos y facilitan nuevas contrataciones, pero reducen ingresos fiscales y algunas empresas recibirán ayudas por puestos que habrían creado igualmente.', { unemployment: -0.7, growth: 0.2, debt: 1.2, cohesion: 1 }, null, 'Favorece el empleo estable.', 'Su coste fiscal beneficia también a empresas ya dispuestas a contratar.', { low: { approval: 2, income: 15, security: 2 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 1, income: 10, security: 0 } }),
      option('labor-pact', 'Negociar un pacto de rentas', 'El Gobierno reúne a sindicatos y empresas para repartir aumentos salariales y contener márgenes; el acuerdo estabiliza expectativas, pero exige renuncias a trabajadores y empleadores.', { trust: 3, cohesion: 2, seats: 3, approval: -1 }, null, 'Refuerza el diálogo y la estabilidad salarial.', 'Los salarios suben menos de lo reclamado.', { low: { approval: -1, income: 5, security: 0 }, middle: { approval: -1, income: 5, security: 0 }, high: { approval: -1, income: -10, security: 0 } }),
      option('labor-alternative', 'Crear una garantía pública de formación y recolocación', 'Los trabajadores de sectores en declive accederán a orientación, formación remunerada y apoyo a la movilidad; la cobertura exige presupuesto y no garantiza empleo inmediato.', {"debt":1,"services":3,"cohesion":2}, later(2, {"unemployment":-0.4,"growth":0.2}, 'Los participantes completan su formación y encuentran nuevos empleos.'), 'Facilita la transición hacia nuevos empleos.', 'La formación cuesta y la recolocación tarda.', { low: { approval: 2, income: 15, security: 2 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'pensions', repeatYears: 16, category: 'Pensiones', title: 'Un compromiso entre generaciones.',
    brief: 'El envejecimiento presiona las cuentas de la Seguridad Social. Millones de pensionistas miran al Gobierno.',
    context: 'Sostenibilidad y suficiencia necesitan un equilibrio que dure más de una legislatura.',
    options: [
      option('pensions-index', 'Revalorizar todas las pensiones', 'Todas las pensiones se actualizan para proteger el poder adquisitivo de los jubilados, incluidas las más elevadas; el compromiso incrementa de forma duradera el gasto público.', { approval: 4, debt: 2, cohesion: 1 }, null, 'Protege las pensiones frente a la pérdida de poder adquisitivo.', 'Eleva el gasto incluso en pensiones altas.', { low: { approval: 2, income: 20, security: 2 }, middle: { approval: 2, income: 25, security: 1 }, high: { approval: 1, income: 30, security: 1 } }),
      option('pensions-minimum', 'Priorizar las pensiones mínimas', 'La subida se concentra en pensiones mínimas para proteger a quienes tienen menos recursos, mientras pensionistas con prestaciones medias reciben una mejora menor.', { cohesion: 4, debt: 0.7, approval: -1 }, null, 'Protege a pensionistas con menos ingresos.', 'Las pensiones medias quedan fuera de la mejora.', { low: { approval: 3, income: 35, security: 3 }, middle: { approval: -2, income: 0, security: -1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('pensions-reform', 'Pactar una reforma gradual de las cotizaciones', 'Una negociación gradual aumenta las cotizaciones para reforzar los ingresos de la Seguridad Social; trabajadores y empresas afrontan mayores costes antes de percibir beneficios.', { trust: 3, debt: -0.8, growth: -0.2, seats: 2, approval: -2 }, null, 'Mejora la financiación del sistema de pensiones.', 'Reduce ingresos disponibles y encarece la contratación.', { low: { approval: -1, income: -5, security: -1 }, middle: { approval: -2, income: -15, security: -1 }, high: { approval: -2, income: -25, security: -1 } }),
      option('pensions-alternative', 'Compatibilizar jubilación parcial y relevo generacional', 'La jubilación parcial se vinculará a contratos de relevo y a una transferencia ordenada de experiencia; requiere incentivos públicos y no resuelve toda la presión demográfica.', {"debt":0.8,"unemployment":-0.3,"cohesion":2,"growth":0.1}, null, 'Facilita el relevo entre generaciones.', 'Los incentivos elevan el gasto y limitan la cobertura.', { low: { approval: 1, income: 10, security: 1 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'water', repeatYears: 12, category: 'Agua', title: 'El agua ya es una cuestión de Estado.',
    brief: 'Los embalses encadenan meses difíciles. Regantes, ciudades y ecosistemas compiten por un recurso escaso.',
    context: 'La adaptación al clima requiere inversión y decisiones territoriales incómodas.',
    options: [
      option('water-desalination', 'Invertir en reutilización y desalación', 'Las plantas de desalación y reutilización diversifican el suministro en zonas expuestas a la sequía; requieren inversión inicial y consumen energía antes de asegurar nuevos caudales.', { climate: 6, debt: 1.8, growth: 0.1 }, later(2, { cohesion: 2, climate: 3 }, 'Las nuevas instalaciones aseguran agua en las zonas más expuestas.'), 'Aumenta la resiliencia frente a la sequía.', 'Las instalaciones requieren inversión y energía.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('water-limits', 'Limitar los consumos y compensar al campo', 'Las restricciones preservan las reservas disponibles y compensan parte de las pérdidas agrarias, pero reducen actividad y obligan a hogares y explotaciones a adaptar consumos.', { climate: 5, approval: -3, growth: -0.3, debt: 0.5 }, null, 'Protege reservas y compensa parte del daño agrario.', 'Las restricciones reducen actividad y provocan protestas.', { low: { approval: -2, income: -10, security: -1 }, middle: { approval: -2, income: -10, security: -1 }, high: { approval: -1, income: -10, security: 0 } }),
      option('water-transfer', 'Impulsar un pacto de trasvases', 'El pacto traslada agua hacia regiones deficitarias y sostiene su actividad, pero enfrenta territorios y puede aumentar la presión sobre cuencas de origen.', { growth: 0.2, cohesion: -5, seats: -4, climate: -2, approval: 1 }, null, 'Alivia la escasez en regiones receptoras.', 'Genera agravios territoriales y presión ambiental.', { low: { approval: -1, income: 0, security: -1 }, middle: { approval: 0, income: 5, security: 0 }, high: { approval: 1, income: 15, security: 0 } }),
      option('water-alternative', 'Modernizar regadíos con límites verificables de extracción', 'Las explotaciones recibirán apoyo para ahorrar agua, condicionado a controles de extracción; la modernización requiere inversión y algunas fincas deberán reducir su consumo permitido.', {"debt":1,"climate":4,"growth":0.1,"trust":1}, null, 'Reduce pérdidas de agua en el regadío.', 'La adaptación cuesta y limita extracciones agrícolas.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: -1, income: -10, security: 0 } }),
    ],
  },
  {
    id: 'education', repeatYears: 16, category: 'Educación', title: 'El futuro se sienta en un aula.',
    brief: 'El abandono escolar persiste y faltan plazas de formación profesional. Las familias esperan un acuerdo que no vuelva a cambiar.',
    context: 'La inversión educativa tarda en aparecer en las cifras económicas.',
    options: [
      option('education-fp', 'Ampliar la FP y las becas', 'La ampliación de plazas de formación profesional y becas abre oportunidades a estudiantes con menos recursos; requiere financiación ahora y sus frutos laborales llegan después.', { services: 4, debt: 1.2, cohesion: 2 }, later(3, { unemployment: -0.8, growth: 0.3 }, 'La primera promoción de la nueva FP se incorpora al mercado laboral.'), 'Amplía oportunidades de formación y empleo.', 'Su coste es inmediato y los resultados tardan.', { low: { approval: 2, income: 10, security: 2 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('education-ratio', 'Reducir las ratios y contratar docentes', 'La contratación de docentes reduce el número de alumnos por aula y permite atención más personalizada, pero supone un incremento permanente de gasto educativo.', { services: 7, debt: 1.8, approval: 2 }, null, 'Mejora la atención en las aulas.', 'La contratación docente aumenta el gasto estructural.', { low: { approval: 2, income: 0, security: 2 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('education-pact', 'Buscar un pacto educativo de mínimos', 'Un acuerdo de mínimos estabiliza las reglas educativas y facilita su continuidad entre gobiernos, aunque sus concesiones dejan fuera inversiones y cambios reclamados por las familias.', { trust: 4, seats: 4, services: 1, approval: -1 }, null, 'Aporta estabilidad a la política educativa.', 'La inversión limitada decepciona a parte de las familias.', { low: { approval: -1, income: 0, security: 0 }, middle: { approval: -1, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('education-alternative', 'Extender la educación infantil de cero a tres años', 'Se crearán plazas asequibles de educación infantil en barrios y municipios con menos cobertura; el despliegue exige financiación estable y personal especializado.', {"services":4,"cohesion":3,"debt":1.5,"unemployment":-0.1}, null, 'Reduce barreras de conciliación y acceso temprano.', 'Las plazas y el personal exigen gasto sostenido.', { low: { approval: 3, income: 30, security: 2 }, middle: { approval: 2, income: 20, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'rail', category: 'Transportes', title: 'La próxima parada es una decisión política.',
    brief: 'Los usuarios de Cercanías denuncian retrasos. A la vez, varias regiones reclaman nuevas conexiones de alta velocidad.',
    context: 'Las grandes obras atraen titulares; el mantenimiento sostiene la vida cotidiana.',
    options: [
      option('rail-local', 'Priorizar Cercanías y mantenimiento', 'Renovar vías, trenes y mantenimiento de Cercanías mejora la fiabilidad de desplazamientos cotidianos; la prioridad consume recursos que otras regiones reclaman para nuevas líneas.', { services: 5, climate: 2, debt: 1.1, approval: 2 }, null, 'Mejora la fiabilidad de los desplazamientos diarios.', 'La inversión desplaza otras conexiones ferroviarias.', { low: { approval: 2, income: 10, security: 1 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('rail-fast', 'Construir nuevas líneas de alta velocidad', 'Las nuevas líneas de alta velocidad conectan territorios y generan obra, pero absorben mucha inversión y sus beneficios aparecen solo cuando entren en servicio.', { debt: 2.2, seats: 4, growth: 0.2 }, later(3, { cohesion: 3, climate: 2 }, 'Las nuevas conexiones ferroviarias empiezan a operar.'), 'Amplía conexiones ferroviarias entre territorios.', 'Las obras elevan la deuda y tardan en operar.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 1, income: 0, security: 0 }, high: { approval: 1, income: 5, security: 0 } }),
      option('rail-fares', 'Bonificar el transporte público', 'La bonificación reduce el coste de viajar en transporte público y atrae usuarios, aunque el gasto fiscal no resuelve la saturación de trenes y autobuses.', { approval: 4, climate: 3, debt: 1, services: -1 }, null, 'Reduce el gasto de transporte de los hogares.', 'La demanda adicional agrava la saturación.', { low: { approval: 3, income: 25, security: 2 }, middle: { approval: 2, income: 15, security: 1 }, high: { approval: 1, income: 5, security: 0 } }),
      option('rail-alternative', 'Integrar billetes y horarios entre operadores', 'Un abono coordinado permitirá combinar trenes y autobuses metropolitanos con transbordos más sencillos; requiere compensar a operadores y negociar ingresos entre administraciones.', {"debt":0.7,"services":3,"climate":2,"trust":1}, null, 'Facilita transbordos y desplazamientos combinados.', 'La integración cuesta y complica el reparto de ingresos.', { low: { approval: 2, income: 15, security: 1 }, middle: { approval: 2, income: 12, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'tourism', category: 'Turismo', title: 'Récord de visitantes. ¿Y de bienestar?',
    brief: 'El turismo impulsa la economía, pero varios barrios denuncian saturación, ruido y pérdida de vivienda residencial.',
    context: 'Las regiones más dependientes del sector temen perder actividad.',
    options: [
      option('tourism-limit', 'Regular los pisos turísticos y los aforos', 'Limitar pisos turísticos y aforos reduce la presión sobre barrios residenciales, aunque propietarios y negocios dependientes de visitantes pueden perder ingresos y actividad.', { cohesion: 4, climate: 2, growth: -0.3, seats: -2 }, null, 'Reduce la presión turística sobre los barrios.', 'Limita ingresos turísticos y crecimiento.', { low: { approval: 2, income: 10, security: 1 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: -2, income: -25, security: -1 } }),
      option('tourism-promote', 'Promocionar España y ampliar capacidad', 'Una campaña internacional y mayor capacidad alojativa atraen visitantes y empleo, pero intensifican la presión sobre vivienda, recursos y convivencia en destinos saturados.', { growth: 0.5, unemployment: -0.3, cohesion: -4, climate: -3 }, null, 'Impulsa la actividad y el empleo turístico.', 'Aumenta la saturación y el impacto ambiental.', { low: { approval: -1, income: 5, security: -1 }, middle: { approval: -1, income: 5, security: -1 }, high: { approval: 2, income: 30, security: 1 } }),
      option('tourism-tax', 'Pactar una tasa para financiar servicios locales', 'Una tasa acordada con los destinos financia limpieza y servicios municipales vinculados a los visitantes, aunque encarece estancias y puede encontrar resistencia empresarial.', { debt: -0.6, services: 3, cohesion: 2, approval: -1 }, null, 'Financia servicios en municipios turísticos.', 'Encarece estancias y genera oposición del sector.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: -1, income: -10, security: 0 } }),
      option('tourism-alternative', 'Diversificar el turismo hacia temporadas y destinos menos saturados', 'El Gobierno financiará acuerdos con destinos interiores y operadores para repartir visitantes durante el año; la promoción cuesta recursos y no elimina toda la presión residencial.', {"debt":0.7,"growth":0.2,"cohesion":2,"climate":-1}, null, 'Reparte actividad más allá de los destinos saturados.', 'Las campañas cuestan y pueden trasladar presión a otros municipios.', { low: { approval: 1, income: 5, security: 1 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 1, income: 10, security: 0 } }),
    ],
  },
  {
    id: 'migration', category: 'Migraciones', title: 'Gestionar la llegada. Construir la convivencia.',
    brief: 'Las zonas de acogida están al límite y varios sectores necesitan trabajadores. El debate se polariza.',
    context: 'La coordinación territorial importa tanto como los recursos.',
    options: [
      option('migration-integrate', 'Reforzar la acogida y las vías de empleo legal', 'La acogida y las vías de empleo legal facilitan la integración y cubren vacantes, pero requieren gasto inicial y aumentan la presión sobre servicios locales.', { cohesion: 5, services: -1, debt: 0.8, approval: -2 }, later(2, { growth: 0.3, unemployment: -0.2 }, 'Los programas de inserción cubren vacantes en sectores con falta de personal.'), 'Facilita la integración y la cobertura de vacantes.', 'La acogida inicial exige recursos y suscita oposición.', { low: { approval: 1, income: 5, security: 1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('migration-border', 'Priorizar el control y la vigilancia fronteriza', 'El aumento de vigilancia fronteriza pretende controlar las llegadas con más medios materiales y humanos, pero cuesta dinero y puede deteriorar la convivencia y la confianza.', { approval: 2, cohesion: -4, debt: 0.6, trust: -1 }, null, 'Refuerza la capacidad de vigilancia fronteriza.', 'El gasto y la tensión social tienen un coste.', { low: { approval: -2, income: 0, security: -1 }, middle: { approval: -1, income: 0, security: 0 }, high: { approval: 1, income: 0, security: 0 } }),
      option('migration-europe', 'Negociar un reparto europeo y autonómico', 'El Gobierno negocia un reparto de responsabilidades con comunidades y socios europeos para aliviar territorios de llegada, aunque los acuerdos retrasan recursos necesarios ahora.', { seats: 3, trust: 3, cohesion: 1, approval: -1 }, null, 'Comparte responsabilidades entre territorios.', 'La negociación retrasa la respuesta inmediata.', { low: { approval: -1, income: 0, security: -1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('migration-alternative', 'Crear permisos temporales vinculados a derechos laborales', 'Un programa de contratación temporal con inspección y alojamiento coordinado cubrirá necesidades estacionales; exige gasto de supervisión y puede dejar fuera a quienes carezcan de contrato.', {"debt":0.6,"growth":0.2,"trust":2,"cohesion":1}, null, 'Abre vías laborales legales con protección.', 'La supervisión cuesta y la cobertura queda limitada.', { low: { approval: 1, income: 10, security: 1 }, middle: { approval: 0, income: 5, security: 0 }, high: { approval: 1, income: 10, security: 0 } }),
    ],
  },
  {
    id: 'rural', category: 'Territorio', title: 'La España que no quiere vaciarse.',
    brief: 'Varios pueblos pierden su última oficina bancaria y su consultorio. Los alcaldes reclaman oportunidades, no discursos.',
    context: 'Garantizar servicios con baja densidad de población es costoso.',
    options: [
      option('rural-services', 'Garantizar consultorios y transporte rural', 'Mantener consultorios y transporte en municipios pequeños acerca servicios esenciales y reduce aislamiento, pero su prestación dispersa exige una financiación pública sostenida.', { services: 4, cohesion: 4, debt: 1.2, seats: 2 }, null, 'Acerca atención y transporte a pueblos pequeños.', 'El mantenimiento de servicios dispersos cuesta más.', { low: { approval: 2, income: 10, security: 2 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('rural-tax', 'Ofrecer ventajas fiscales para instalar empresas', 'Las ventajas fiscales atraen empresas a municipios rurales y pueden generar puestos de trabajo, aunque reducen ingresos públicos antes de que llegue la inversión.', { growth: 0.3, debt: 0.9, cohesion: 1 }, later(2, { unemployment: -0.4, cohesion: 2 }, 'Nuevas empresas abren actividad en municipios rurales.'), 'Incentiva inversión y empleo rural.', 'Reduce ingresos fiscales y beneficia a empresas instaladas.', { low: { approval: 1, income: 5, security: 1 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 2, income: 20, security: 1 } }),
      option('rural-hubs', 'Concentrar recursos en cabeceras comarcales', 'Concentrar recursos en cabeceras comarcales permite atender más trámites con menos centros, pero obliga a desplazarse más lejos a quienes viven en pueblos pequeños.', { debt: -0.5, services: 2, cohesion: -3, approval: -2 }, null, 'Concentra recursos y contiene gasto.', 'Aleja servicios de pueblos pequeños.', { low: { approval: -3, income: -10, security: -2 }, middle: { approval: -2, income: -5, security: -1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('rural-alternative', 'Desplegar oficinas y servicios itinerantes comarcales', 'Unidades móviles llevarán trámites, asesoramiento y atención bancaria concertada a pueblos sin oficina; el servicio reduce desplazamientos, pero sus visitas periódicas no sustituyen una sede permanente.', {"debt":0.7,"services":3,"cohesion":3,"trust":1}, null, 'Acerca trámites a municipios sin oficina.', 'Las visitas cuestan y no ofrecen atención permanente.', { low: { approval: 2, income: 10, security: 2 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'justice', category: 'Instituciones', title: 'La justicia también necesita tiempo. Y medios.',
    brief: 'Los juzgados acumulan asuntos pendientes. Las fuerzas políticas vuelven a bloquear una renovación institucional.',
    context: 'La independencia judicial no se resuelve con una rueda de prensa.',
    options: [
      option('justice-pact', 'Negociar una renovación con garantías', 'La renovación pactada incorpora garantías institucionales y desbloquea nombramientos, pero exige concesiones políticas y no proporciona por sí sola más personal a los juzgados.', { trust: 7, seats: 3, approval: -1 }, null, 'Recupera confianza mediante una renovación pactada.', 'Las concesiones políticas no reducen por sí solas la carga judicial.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('justice-staff', 'Dotar de personal y tecnología a los juzgados', 'La contratación y la tecnología ayudan a tramitar asuntos pendientes y mejorar el servicio judicial, aunque requieren presupuesto y no resuelven el bloqueo institucional.', { trust: 3, services: 3, debt: 1 }, null, 'Aumenta la capacidad de los juzgados.', 'La inversión no desbloquea la renovación institucional.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 1, income: 0, security: 0 } }),
      option('justice-confront', 'Mantener el pulso con la oposición', 'El Gobierno mantiene el enfrentamiento con la oposición para movilizar a sus partidarios, mientras continúan el bloqueo de nombramientos y el desgaste institucional.', { approval: 2, trust: -7, cohesion: -3, seats: -3 }, null, 'Moviliza a parte de las bases.', 'Prolonga el bloqueo y deteriora la confianza.', { low: { approval: -1, income: 0, security: -1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('justice-alternative', 'Ampliar mediación y asistencia jurídica gratuita', 'Se reforzarán servicios de mediación y orientación jurídica para resolver conflictos y facilitar acceso a personas con menos recursos; el programa cuesta y no sustituye a los juzgados.', {"debt":0.8,"services":3,"cohesion":2,"trust":1}, null, 'Facilita el acceso a orientación y mediación.', 'Requiere financiación y no resuelve el bloqueo judicial.', { low: { approval: 2, income: 10, security: 2 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'europe', category: 'Unión Europea', title: 'Bruselas pide una hoja de ruta.',
    brief: 'La Comisión ofrece financiación ligada a reformas. A cambio, exige compromisos fiscales y plazos verificables.',
    context: 'Los fondos amplían el margen, pero no son un cheque en blanco.',
    options: [
      option('europe-reform', 'Acordar reformas y captar los fondos', 'El acuerdo acepta supervisión europea y cofinancia inversiones nacionales; los desembolsos dependen de hitos verificables y exigen concesiones parlamentarias.', { debt: 0.9, trust: 2, seats: -3 }, later(2, { growth: 0.3, services: 2 }, 'Los proyectos cofinanciados cumplen sus hitos y mejoran la productividad.'), 'Permite inversiones con financiación compartida.', 'Exige aportación nacional y condiciones europeas.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 0 }, high: { approval: 1, income: 5, security: 0 } }),
      option('europe-time', 'Negociar un calendario más flexible', 'Un calendario más flexible facilita el consenso interno y reparte la ejecución de reformas, pero retrasa parte de la financiación y de las inversiones previstas.', { seats: 3, trust: 1, growth: 0.1 }, null, 'Preserva margen para pactar las reformas.', 'Retrasa la llegada de fondos e inversiones.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('europe-refuse', 'Rechazar las condiciones y financiarse en solitario', 'Renunciar a las condiciones europeas deja libertad para diseñar el presupuesto nacional, pero obliga a buscar financiación más cara y debilita la confianza exterior.', { approval: 2, debt: 1.8, trust: -4, growth: -0.2 }, null, 'Preserva autonomía para fijar prioridades.', 'Aumenta la deuda y reduce confianza y crecimiento.', { low: { approval: -1, income: 0, security: -1 }, middle: { approval: -1, income: 0, security: -1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('europe-alternative', 'Priorizar proyectos europeos de eficiencia energética', 'España solicitará financiación para rehabilitar edificios y redes energéticas bajo hitos verificables; los proyectos reducirán consumos, pero requieren cofinanciación y supervisión europea.', {"debt":0.5,"climate":3,"trust":2,"seats":-1}, later(2, {"growth":0.2,"services":1}, 'Los proyectos europeos de eficiencia energética empiezan a funcionar.'), 'Financia inversiones que reducen consumo energético.', 'Exige aportación nacional y controles externos.', { low: { approval: 1, income: 10, security: 1 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'flood', category: 'Emergencias', title: 'Después de la riada, las decisiones.',
    brief: 'Las lluvias han dañado infraestructuras y viviendas. Los afectados necesitan ayuda, y los técnicos piden no reconstruir el mismo riesgo.',
    context: 'La emergencia y la prevención necesitan respuestas diferentes.',
    options: [
      option('flood-adapt', 'Reconstruir fuera de zonas inundables', 'La reconstrucción reubica viviendas e infraestructuras fuera de zonas inundables para reducir daños futuros, aunque cuesta más y retrasa el regreso de familias desplazadas.', { climate: 7, debt: 1.7, approval: -1, trust: 3 }, null, 'Reduce la exposición a futuras inundaciones.', 'La reubicación cuesta y retrasa el regreso.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 0, income: 0, security: 1 }, high: { approval: -1, income: -10, security: 0 } }),
      option('flood-fast', 'Priorizar ayudas y reconstrucción inmediata', 'Las ayudas y reparaciones inmediatas permiten recuperar hogares y negocios rápidamente, pero reconstruir en lugares expuestos mantiene el riesgo de daños futuros.', { approval: 4, growth: 0.2, debt: 1.6, climate: -2 }, null, 'Acelera la recuperación de hogares y negocios.', 'Mantiene la exposición a futuras riadas.', { low: { approval: 2, income: 20, security: 1 }, middle: { approval: 2, income: 20, security: 1 }, high: { approval: 1, income: 20, security: 0 } }),
      option('flood-coordinate', 'Pactar un fondo común con las comunidades', 'Un fondo compartido con las comunidades reparte el coste de la emergencia y mejora la coordinación, aunque requiere aportaciones públicas y negociaciones sobre su distribución.', { cohesion: 4, seats: 4, debt: 0.8, trust: 2 }, null, 'Comparte costes y mejora la coordinación territorial.', 'El fondo exige gasto y acuerdos de reparto.', { low: { approval: 1, income: 10, security: 1 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('flood-alternative', 'Financiar alertas tempranas y seguros asequibles', 'Se invertirán recursos en avisos y cobertura aseguradora para hogares expuestos, con primas apoyadas públicamente; reduce pérdidas futuras, pero no reconstruye de inmediato las viviendas dañadas.', {"debt":0.9,"climate":3,"trust":2,"services":1}, null, 'Reduce pérdidas mediante alertas y cobertura.', 'Cuesta dinero y no sustituye la reconstrucción urgente.', { low: { approval: 2, income: 10, security: 2 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'industry', category: 'Industria', title: 'Una fábrica. Miles de futuros.',
    brief: 'Una gran planta amenaza con trasladar la producción. El Gobierno puede intervenir, pero otras empresas reclamarán el mismo trato.',
    context: 'Salvar empleo hoy puede comprometer recursos para la economía de mañana.',
    options: [
      option('industry-rescue', 'Condicionar ayudas al mantenimiento del empleo', 'La ayuda pública exige a la planta mantener empleo durante un periodo pactado, protegiendo puestos actuales pero comprometiendo recursos y abriendo debate sobre trato preferente.', { unemployment: -0.4, debt: 1.4, approval: 3, trust: -1 }, null, 'Protege empleos actuales con condiciones.', 'El rescate cuesta y puede generar trato desigual.', { low: { approval: 2, income: 15, security: 2 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 1, income: 10, security: 0 } }),
      option('industry-convert', 'Financiar la reconversión industrial verde', 'La financiación orienta la planta hacia producción verde y nuevas líneas industriales, aunque la transición destruye algunos puestos inicialmente y exige recursos públicos.', { unemployment: 0.3, climate: 5, debt: 1.2 }, later(3, { growth: 0.5, unemployment: -0.7 }, 'La reconversión industrial abre nuevas líneas de producción.'), 'Impulsa una industria menos contaminante.', 'La reconversión cuesta y pierde empleos al principio.', { low: { approval: -1, income: -10, security: -1 }, middle: { approval: 0, income: 0, security: -1 }, high: { approval: 1, income: 5, security: 0 } }),
      option('industry-training', 'Apoyar a trabajadores, no a la empresa', 'La ayuda se dirige a formación y recolocación de la plantilla en lugar de rescatar a la empresa; algunos trabajadores perderán su empleo antes de encontrar otro.', { cohesion: 2, debt: 0.6, unemployment: 0.3, approval: -2 }, null, 'Apoya directamente a los trabajadores afectados.', 'No evita los despidos iniciales.', { low: { approval: -1, income: -10, security: 0 }, middle: { approval: -1, income: -10, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('industry-alternative', 'Facilitar una cooperativa de trabajadores y proveedores', 'El Estado respaldará crédito para que trabajadores y proveedores adquieran parte de la planta; comparten decisiones y riesgo, pero el aval puede convertirse en coste público.', {"debt":0.9,"cohesion":3,"unemployment":-0.2,"trust":1}, null, 'Da participación a trabajadores y proveedores.', 'El aval expone recursos públicos a pérdidas.', { low: { approval: 2, income: 10, security: 1 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: -1, income: -10, security: 0 } }),
      option('industry-public', 'Nacionalizar la planta con control de la plantilla', 'El Estado comprará la planta y compartirá su gestión con representantes de la plantilla; protege capacidad industrial, pero compromete capital público y asume pérdidas posibles.', { debt: 2.2, unemployment: -0.3, cohesion: 3, growth: -0.2, seats: -3 }, null, 'Conserva el empleo bajo propiedad pública.', 'La compra y las pérdidas recaen en el presupuesto.', { low: { approval: 2, income: 15, security: 2 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: -2, income: -20, security: -1 } }),
    ],
  },
  {
    id: 'budget', category: 'Presupuestos', title: 'Las cuentas no se aprueban solas.',
    brief: 'El Gobierno debe decidir cómo financiar sus prioridades y reunir los apoyos necesarios para las cuentas.',
    context: 'Cada fórmula presupuestaria tiene consecuencias políticas y económicas.',
    options: [
      { ...option('budget-majority', 'Aprobar las cuentas con los apoyos disponibles', 'El Gobierno presenta unas cuentas que financian servicios y prioridades públicas con los apoyos parlamentarios disponibles, sin exigir concesiones adicionales.', { debt: 1, services: 3, approval: 1 }, null, 'Financia servicios y da continuidad a las prioridades.', 'Aumenta las necesidades de financiación.', { low: { approval: 2, income: 10, security: 2 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 0, income: 0, security: 0 } }), requiresMajority: true },
      option('budget-pact', 'Negociar inversiones con otros partidos', 'Las inversiones territoriales suman votos a la propuesta, pero elevan la deuda y suscitan críticas de regiones que reciben menos.', { seats: 8, debt: 1.5, cohesion: -2, approval: -1 }, null, 'Amplía el respaldo parlamentario para las cuentas.', 'Eleva la deuda y provoca agravios territoriales.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('budget-broad', 'Buscar un acuerdo transversal con reglas comunes', 'Un acuerdo transversal fija reglas comunes y aporta estabilidad institucional, aunque obliga al Gobierno a renunciar a parte de su programa para atraer otros apoyos.', { seats: 4, trust: 4, approval: -2, services: 1 }, null, 'Refuerza la confianza y amplía apoyos.', 'Obliga a renunciar a medidas del programa.', { low: { approval: -1, income: 0, security: 0 }, middle: { approval: -1, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('budget-extend', 'Prorrogar las cuentas vigentes', 'Prorrogar las cuentas evita aprobar un nuevo presupuesto y contiene parte del gasto, pero deja partidas desactualizadas y reduce servicios y apoyos para gobernar.', { debt: -0.8, seats: -6, services: -3, trust: -2 }, null, 'Contiene el gasto presupuestario inmediato.', 'Deteriora servicios y reduce apoyos parlamentarios.', { low: { approval: -2, income: 0, security: -2 }, middle: { approval: -1, income: 0, security: -1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('budget-alternative', 'Pactar presupuestos temporales con revisión semestral', 'Un acuerdo limitado financiará servicios esenciales durante seis meses y someterá nuevas inversiones a revisión parlamentaria; mantiene margen de negociación, pero retrasa proyectos ambiciosos.', {"seats":2,"services":1,"trust":2,"debt":0.5}, null, 'Evita una prórroga completa de las cuentas.', 'Retrasa inversiones y exige nuevas negociaciones.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('budget-cuts', 'Congelar partidas no iniciadas ni comprometidas', 'Con las cuentas vigentes se congelan partidas no iniciadas ni comprometidas para contener el gasto, a costa de retrasar proyectos y actividad.', { debt: -1.4, growth: -0.3, services: -2, approval: -2 }, null, 'Reduce la necesidad de nueva deuda.', 'Retrasa proyectos y debilita servicios y actividad.', { low: { approval: -2, income: -10, security: -2 }, middle: { approval: -1, income: -5, security: -1 }, high: { approval: -1, income: -5, security: 0 } }),
    ],
  },
  {
    id: 'technology', category: 'Ciencia', title: 'El talento pide algo más que aplausos.',
    brief: 'Centros de investigación pierden personal. Las empresas tecnológicas piden reglas claras para invertir en inteligencia artificial.',
    context: 'La innovación recompensa la constancia, no solo el anuncio.',
    options: [
      option('technology-public', 'Estabilizar la carrera científica', 'Los contratos estables y proyectos públicos retienen investigadores y fortalecen centros científicos, pero necesitan financiación inmediata y su impacto económico se verá más adelante.', { debt: 1.3, services: 2, trust: 2 }, later(3, { growth: 0.5, unemployment: -0.3 }, 'Los nuevos proyectos de investigación atraen talento y actividad.'), 'Estabiliza carreras científicas y retiene talento.', 'Aumenta la deuda antes de generar resultados.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 1, income: 10, security: 0 } }),
      option('technology-business', 'Ofrecer incentivos a la inversión tecnológica', 'Los incentivos fiscales atraen inversión tecnológica y actividad empresarial, aunque consumen recursos públicos y pueden concentrar beneficios en empresas y profesionales mejor situados.', { growth: 0.4, debt: 0.8, cohesion: -2 }, null, 'Estimula la inversión tecnológica privada.', 'Concentra beneficios y cuesta recursos fiscales.', { low: { approval: -1, income: 0, security: -1 }, middle: { approval: 1, income: 5, security: 0 }, high: { approval: 2, income: 30, security: 1 } }),
      option('technology-rules', 'Priorizar derechos y supervisión de la IA', 'La supervisión de inteligencia artificial protege derechos y mejora la confianza en su uso, pero exige controles que pueden ralentizar inversiones y despliegues empresariales.', { trust: 5, cohesion: 2, growth: -0.1, seats: 1 }, null, 'Refuerza garantías y supervisión de la IA.', 'Los controles ralentizan parte de la implantación.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: -1, income: -5, security: 0 } }),
      option('technology-alternative', 'Crear centros públicos de transferencia tecnológica para pymes', 'Centros compartidos ayudarán a pequeñas empresas a aplicar investigación y herramientas digitales con formación; su financiación cuesta y los beneficios no llegan inmediatamente.', {"debt":1,"services":2,"cohesion":2}, later(2, {"growth":0.3,"unemployment":-0.2}, 'Las pymes incorporan tecnologías desarrolladas con los centros compartidos.'), 'Acerca innovación y formación a pequeñas empresas.', 'Los centros cuestan y tardan en generar resultados.', { low: { approval: 1, income: 5, security: 1 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 1, income: 10, security: 0 } }),
      option('technology-cuts', 'Reducir subvenciones y contratos de investigación', 'La reducción de ayudas y contratos científicos contiene el gasto, pero perjudica al empleo investigador y retrasa la innovación.', { debt: -0.8, growth: -0.2, unemployment: 0.2, trust: -2 }, null, 'Contiene la financiación pública de ciencia.', 'Reduce empleo investigador y actividad tecnológica.', { low: { approval: -1, income: -5, security: -1 }, middle: { approval: -2, income: -15, security: -2 }, high: { approval: -1, income: -10, security: -1 } }),
    ],
  },
  {
    id: 'territorial', category: 'Autonomías', title: 'Diecisiete voces. Una mesa.',
    brief: 'La financiación autonómica vuelve al centro del debate. Todas las comunidades consideran insuficiente su asignación.',
    context: 'Un acuerdo bilateral puede facilitar el gobierno y dificultar el consenso nacional.',
    options: [
      option('territorial-common', 'Convocar un acuerdo multilateral de financiación', 'Una mesa multilateral acuerda criterios comunes de financiación autonómica y reparte recursos adicionales, pero requiere más gasto y concesiones de todas las comunidades.', { cohesion: 5, trust: 3, debt: 1.1, seats: 2 }, null, 'Mejora la cohesión con criterios compartidos.', 'El acuerdo exige más recursos y concesiones.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('territorial-bilateral', 'Pactar con los socios que sostienen al Gobierno', 'El acuerdo bilateral garantiza votos de socios parlamentarios y recursos para sus territorios, pero otras comunidades denuncian agravios y pérdida de equidad.', { seats: 7, cohesion: -5, approval: -2 }, null, 'Refuerza la mayoría parlamentaria.', 'Alimenta agravios entre territorios.', { low: { approval: -1, income: 0, security: -1 }, middle: { approval: -1, income: 0, security: -1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('territorial-delay', 'Mantener el sistema y posponer la reforma', 'Mantener el sistema actual evita un desembolso inmediato mientras se pospone la negociación, pero prolonga desigualdades percibidas y debilita apoyos y confianza.', { debt: -0.4, cohesion: -4, seats: -3, trust: -2 }, null, 'Evita un aumento inmediato del gasto.', 'Prolonga el conflicto territorial y el desgaste político.', { low: { approval: -2, income: 0, security: -1 }, middle: { approval: -1, income: 0, security: -1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('territorial-alternative', 'Crear un fondo transitorio con criterios de necesidad', 'Un fondo temporal repartirá recursos según población ajustada y necesidades de servicios mientras se negocia el sistema completo; cuesta dinero y no satisface todas las reivindicaciones.', {"debt":0.9,"cohesion":3,"services":1,"seats":1}, null, 'Alivia necesidades urgentes con criterios comunes.', 'Aumenta el gasto sin resolver toda la reforma.', { low: { approval: 2, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('territorial-sovereignty', 'Negociar una consulta pactada sobre el futuro territorial', 'El Gobierno abrirá una negociación legal con representantes independentistas para acordar una consulta y sus garantías; puede canalizar el conflicto, pero divide a la cámara y exige concesiones difíciles.', { trust: 2, cohesion: -3, seats: -4, approval: -2 }, null, 'Abre una vía negociada para decidir el futuro territorial.', 'Divide apoyos y requiere un acuerdo jurídico amplio.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('territorial-national', 'Reforzar competencias comunes y garantizar igualdad de servicios', 'Una ley de estándares comunes reforzará la coordinación estatal de servicios y limitará diferencias territoriales; algunas comunidades rechazan perder margen de decisión.', { services: 2, cohesion: -3, trust: -1, seats: -2, debt: 0.5 }, null, 'Establece garantías comunes de acceso.', 'Reduce autonomía y genera resistencia territorial.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'security', category: 'Seguridad', title: 'Seguridad sin renunciar a las garantías.',
    brief: 'Una sucesión de incidentes aumenta la preocupación ciudadana. Hay presión para responder con rapidez.',
    context: 'La prevención es menos visible que el despliegue, pero puede ser más duradera.',
    options: [
      option('security-local', 'Reforzar proximidad y prevención social', 'La policía de proximidad trabaja junto a servicios sociales y entidades vecinales para prevenir incidentes, pero requiere personal, coordinación y recursos presupuestarios sostenidos.', { services: 3, cohesion: 3, debt: 0.9, approval: 1 }, null, 'Mejora prevención y presencia en los barrios.', 'La coordinación y el personal aumentan el gasto.', { low: { approval: 2, income: 0, security: 2 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('security-penalties', 'Endurecer sanciones y ampliar la vigilancia', 'Más sanciones y vigilancia ofrecen una respuesta visible a los incidentes, pero incrementan el gasto y despiertan preocupación por derechos y relaciones comunitarias.', { approval: 3, trust: -3, cohesion: -2, debt: 0.5 }, null, 'Ofrece una respuesta de seguridad visible.', 'La vigilancia deteriora confianza y convivencia.', { low: { approval: -2, income: -5, security: -2 }, middle: { approval: -1, income: 0, security: -1 }, high: { approval: 1, income: 0, security: 0 } }),
      option('security-justice', 'Acelerar investigación y atención a las víctimas', 'Más recursos para investigación y atención a víctimas mejoran la respuesta institucional y el acompañamiento, aunque requieren financiación y no resuelven por sí solos la prevención.', { trust: 4, services: 2, debt: 0.8 }, null, 'Refuerza investigación y apoyo a víctimas.', 'Exige gasto y no sustituye la prevención.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 1, income: 0, security: 1 } }),
      option('security-alternative', 'Abrir programas municipales de mediación y empleo juvenil', 'Los municipios recibirán fondos para mediación vecinal y oportunidades laborales de jóvenes en zonas vulnerables; la prevención tarda y algunos reclaman medidas policiales inmediatas.', {"debt":0.8,"cohesion":3,"services":2,"approval":-1}, later(2, {"trust":2,"unemployment":-0.2}, 'Los programas juveniles y de mediación reducen conflictos locales.'), 'Aborda conflictos y oportunidades en barrios vulnerables.', 'Cuesta dinero y sus resultados no son inmediatos.', { low: { approval: 2, income: 10, security: 2 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'agriculture', category: 'Agricultura', title: 'El campo vuelve a la carretera.',
    brief: 'Los agricultores denuncian bajos márgenes y exceso de trámites. Las exigencias ambientales añaden presión.',
    context: 'La competitividad del campo y la conservación del territorio están conectadas.',
    options: [
      option('agriculture-green', 'Pagar la transición a prácticas sostenibles', 'Las ayudas compensan a agricultores que adopten prácticas sostenibles y protejan recursos naturales, pero requieren presupuesto y obligan a las explotaciones a cambiar métodos de producción.', { climate: 5, cohesion: 2, debt: 1.1, seats: 1 }, null, 'Financia prácticas agrícolas más sostenibles.', 'El programa cuesta y exige adaptación a las explotaciones.', { low: { approval: 1, income: 5, security: 1 }, middle: { approval: 1, income: 10, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('agriculture-rules', 'Relajar exigencias y reducir trámites', 'La reducción de trámites y exigencias ambientales alivia costes productivos del campo, pero disminuye la protección de suelos, agua y ecosistemas.', { growth: 0.3, approval: 2, climate: -5 }, null, 'Reduce cargas para las explotaciones.', 'Debilita la protección ambiental.', { low: { approval: 0, income: 0, security: -1 }, middle: { approval: 1, income: 5, security: 0 }, high: { approval: 2, income: 15, security: 0 } }),
      option('agriculture-chain', 'Reforzar la vigilancia de la cadena alimentaria', 'Más vigilancia de contratos y precios en la cadena alimentaria protege la posición de productores, aunque exige inspección y encuentra resistencia de grandes distribuidores.', { cohesion: 3, trust: 2, growth: -0.1, debt: 0.3 }, null, 'Refuerza la posición negociadora de productores.', 'La inspección cuesta y enfrenta a la distribución.', { low: { approval: 1, income: 5, security: 1 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: -1, income: -10, security: 0 } }),
      option('agriculture-alternative', 'Impulsar cooperativas de transformación y venta local', 'Se financiarán instalaciones compartidas para que productores transformen y vendan parte de su cosecha directamente; la inversión requiere tiempo y puede desplazar intermediarios locales.', {"debt":0.9,"cohesion":3,"growth":0.1,"services":1}, null, 'Mejora la capacidad de negociación y transformación del campo.', 'Las instalaciones cuestan y perjudican a algunos intermediarios.', { low: { approval: 1, income: 10, security: 1 }, middle: { approval: 2, income: 15, security: 1 }, high: { approval: -1, income: -10, security: 0 } }),
    ],
  },
  {
    id: 'defense', category: 'Exterior', title: 'Los compromisos también cuestan.',
    brief: 'Tus aliados piden más inversión en defensa. Los socios parlamentarios prefieren priorizar el gasto social.',
    context: 'La política exterior condiciona la industria y los equilibrios internos.',
    options: [
      option('defense-increase', 'Aumentar el presupuesto y la producción nacional', 'El aumento del presupuesto y los pedidos nacionales cumplen compromisos con aliados y sostienen actividad industrial, pero elevan la deuda y dividen a la mayoría parlamentaria.', { growth: 0.3, debt: 1.7, seats: -4, cohesion: -2 }, null, 'Refuerza compromisos exteriores y producción nacional.', 'Aumenta la deuda y enfrenta a socios parlamentarios.', { low: { approval: -1, income: 0, security: -1 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 1, income: 10, security: 0 } }),
      option('defense-gradual', 'Pactar una senda gradual con los aliados', 'Una senda gradual permite planificar aumentos de defensa y cumplir hitos con aliados, aunque compromete gasto futuro y no elimina las discrepancias políticas.', { trust: 3, debt: 0.7, seats: -1 }, null, 'Da previsibilidad a los compromisos de defensa.', 'Compromete recursos y genera fricciones parlamentarias.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 0, income: 0, security: 0 } }),
      option('defense-civil', 'Priorizar diplomacia, cooperación y protección civil', 'La diplomacia, la cooperación y la protección civil reciben prioridad presupuestaria, mejorando capacidades civiles pero generando desacuerdos con aliados que esperan más gasto militar.', { services: 3, cohesion: 2, debt: 0.6, trust: -2, seats: 2 }, null, 'Refuerza cooperación y protección civil.', 'Genera fricción con algunos aliados.', { low: { approval: 1, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('defense-alternative', 'Compartir compras y mantenimiento de defensa con socios europeos', 'Las adquisiciones y el mantenimiento conjuntos buscarán reducir duplicidades industriales y reforzar la cooperación europea; requieren aportaciones públicas y limitan la autonomía de compra nacional.', {"debt":0.8,"trust":2,"growth":0.1,"seats":-2}, null, 'Reduce duplicidades mediante compras compartidas.', 'Compromete gasto y limita decisiones nacionales.', { low: { approval: 0, income: 0, security: 0 }, middle: { approval: 0, income: 0, security: 0 }, high: { approval: 1, income: 5, security: 0 } }),
      option('defense-cuts', 'Reducir pedidos y gasto de defensa', 'Se reducen pedidos presupuestados de defensa para contener el gasto; los proveedores industriales y sus trabajadores pierden actividad.', { debt: -1, growth: -0.1, unemployment: 0.3, trust: -1 }, null, 'Reduce las necesidades de financiación.', 'Debilita la actividad y el empleo de proveedores.', { low: { approval: -1, income: -10, security: -1 }, middle: { approval: -1, income: -10, security: -1 }, high: { approval: -1, income: -15, security: 0 } }),
    ],
  },
  {
    id: 'care', category: 'Cuidados', title: 'Cuidar también sostiene un país.',
    brief: 'Las familias asumen cada vez más horas de cuidados. La dependencia y la conciliación reclaman un hueco en la agenda.',
    context: 'El trabajo que no se ve también tiene un coste económico.',
    options: [
      option('care-network', 'Ampliar la red pública de dependencia', 'La ampliación de servicios públicos de dependencia profesionaliza los cuidados y descarga a las familias, pero requiere personal estable y financiación adicional a largo plazo.', { services: 6, cohesion: 3, debt: 1.6, unemployment: -0.2 }, null, 'Amplía atención profesional y alivia a familias.', 'Exige gasto sostenido en personal y servicios.', { low: { approval: 3, income: 20, security: 3 }, middle: { approval: 2, income: 15, security: 2 }, high: { approval: 1, income: 5, security: 1 } }),
      option('care-leave', 'Ampliar permisos de conciliación', 'Los permisos más largos permiten dedicar tiempo a familiares dependientes sin abandonar inmediatamente el empleo, aunque aumentan costes para empresas y presupuestos públicos.', { cohesion: 5, approval: 2, growth: -0.2, debt: 0.8 }, null, 'Facilita tiempo para atender a familiares.', 'Eleva costes laborales y presupuestarios.', { low: { approval: 2, income: 10, security: 2 }, middle: { approval: 2, income: 10, security: 1 }, high: { approval: -1, income: -10, security: 0 } }),
      option('care-benefit', 'Dar ayudas directas a las familias cuidadoras', 'Las transferencias llegan pronto a familias cuidadoras y compensan parte de sus gastos, pero no crean plazas ni reducen por sí solas las listas de espera.', { approval: 3, debt: 0.9, cohesion: 1, services: -1 }, null, 'Compensa gastos inmediatos de cuidados.', 'No amplía la capacidad de atención.', { low: { approval: 3, income: 30, security: 2 }, middle: { approval: 1, income: 15, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('care-alternative', 'Crear una red de respiro y relevo para cuidadores', 'Los servicios locales ofrecerán atención temporal a personas dependientes para que sus cuidadores descansen o trabajen; requiere financiación y su cobertura será inicialmente limitada.', {"debt":1,"services":4,"cohesion":2,"unemployment":-0.1}, null, 'Ofrece descanso y apoyo temporal a cuidadores.', 'La cobertura cuesta y comienza de forma limitada.', { low: { approval: 2, income: 15, security: 2 }, middle: { approval: 2, income: 10, security: 2 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  {
    id: 'digital', category: 'Administración', title: 'Una cita previa no debería ser una barrera.',
    brief: 'Ciudadanos y pequeñas empresas se pierden entre trámites. La digitalización ha dejado atrás a parte de la población.',
    context: 'Una administración eficiente también tiene que ser accesible.',
    options: [
      option('digital-hybrid', 'Combinar ventanillas presenciales y trámites digitales', 'Las ventanillas presenciales se mantienen junto a servicios digitales para facilitar trámites a personas con distintas capacidades, aunque sostener ambos canales exige inversión y personal.', { services: 5, trust: 3, debt: 0.8, cohesion: 2 }, null, 'Mantiene el acceso presencial y digital.', 'Duplicar canales requiere personal y presupuesto.', { low: { approval: 2, income: 0, security: 2 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('digital-automate', 'Automatizar y unificar los trámites', 'La automatización unifica trámites y ahorra recursos administrativos, pero las personas sin medios o conocimientos digitales afrontan mayores dificultades durante la transición.', { debt: -0.7, growth: 0.2, cohesion: -3, approval: -1 }, null, 'Reduce costes y simplifica procesos digitales.', 'Amplía inicialmente la brecha digital.', { low: { approval: -3, income: -5, security: -2 }, middle: { approval: -1, income: 0, security: -1 }, high: { approval: 1, income: 5, security: 0 } }),
      option('digital-train', 'Formar y acompañar a quienes necesitan ayuda', 'La formación y el acompañamiento ayudan gradualmente a usar servicios digitales con menor desembolso inicial, pero quienes necesitan asistencia presencial seguirán encontrando limitaciones.', { cohesion: 3, trust: 2, debt: 0.3 }, later(2, { services: 3 }, 'Los programas de acompañamiento facilitan el acceso a los servicios públicos.'), 'Ayuda a adquirir competencias digitales.', 'La adaptación tarda y no sustituye todas las ventanillas.', { low: { approval: 2, income: 0, security: 1 }, middle: { approval: 1, income: 0, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
      option('digital-alternative', 'Simplificar trámites y compartir datos con consentimiento', 'La administración eliminará documentos duplicados y compartirá información entre organismos con consentimiento; simplifica gestiones, pero exige adaptar sistemas y establecer controles de privacidad.', {"debt":0.6,"services":3,"trust":2,"growth":0.1}, null, 'Reduce documentos y desplazamientos innecesarios.', 'Adaptar sistemas y proteger datos exige inversión.', { low: { approval: 1, income: 5, security: 1 }, middle: { approval: 1, income: 5, security: 1 }, high: { approval: 0, income: 0, security: 0 } }),
    ],
  },
  ...moreDecisions(option, later),
];

export const REFORMS = [
  { id: 'transparency', name: 'Gobierno abierto', tag: 'Instituciones', description: 'Contratos públicos transparentes y control independiente.', effects: { trust: 8, approval: 1, debt: 0.7, seats: -2 } },
  { id: 'research', name: 'Pacto por la ciencia', tag: 'Productividad', description: 'Financiación estable para investigación e innovación.', effects: { growth: 0.4, services: 2, debt: 2, seats: -3 }, delayed: later(3, { growth: 0.5, unemployment: -0.5 }, 'El pacto por la ciencia empieza a transformar investigación en empleo.') },
  { id: 'green', name: 'Horizonte renovable', tag: 'Transición ecológica', description: 'Una red energética más limpia, conectada y resiliente.', effects: { climate: 10, debt: 2.2, approval: -1, seats: -2 }, delayed: later(2, { growth: 0.3, climate: 3 }, 'La nueva red renovable reduce costes y emisiones.') },
  { id: 'territory', name: 'País de oportunidades', tag: 'Cohesión', description: 'Servicios esenciales y conectividad en la España rural.', effects: { cohesion: 8, services: 3, debt: 1.8, seats: 3 } },
];

export const EVENTS = [
  { title: 'Un verano de sequía reduce la actividad agrícola.', effects: { growth: -0.3, climate: -4, approval: -1 }, mitigator: 'climate' },
  { title: 'La demanda europea impulsa las exportaciones españolas.', effects: { growth: 0.4, unemployment: -0.3, approval: 1 } },
  { title: 'Llegan fondos europeos sujetos a cofinanciación y objetivos de inversión.', effects: { debt: 0.5, trust: 1 }, delayed: later(2, { growth: 0.2, services: 1 }, 'Las inversiones europeas cofinanciadas completan sus objetivos.') },
  { title: 'La energía importada se encarece en los mercados internacionales.', effects: { growth: -0.3, debt: 0.5, approval: -2 }, mitigator: 'climate' },
  { title: 'Una temporada turística fuerte sostiene la actividad y el empleo.', effects: { growth: 0.3, unemployment: -0.2, climate: -1 } },
  { title: 'La desaceleración europea enfría los pedidos de la industria.', effects: { growth: -0.4, unemployment: 0.3 }, mitigator: 'trust' },
];

// Las coordenadas ideológicas describen la medida concreta, no una identidad partidista.
const orientations = [
  [-75, 35, 'Intervención pública y protección social', 'housing-public health-staff education-ratio care-network industry-public'],
  [-50, 45, 'Protección social progresista', 'housing-aid health-alternative energy-target labor-wage pensions-minimum migration-integrate justice-alternative security-alternative care-alternative'],
  [-45, 25, 'Inversión pública y cohesión', 'housing-alternative labor-alternative education-fp education-alternative rural-services flood-adapt territorial-alternative care-leave'],
  [-35, 40, 'Transición ecológica compartida', 'energy-renewable energy-alternative water-desalination agriculture-green industry-convert green'],
  [-35, 20, 'Economía social y cooperativa', 'industry-alternative agriculture-alternative'],
  [-25, 30, 'Servicios y garantías públicas', 'rail-local rail-fares justice-staff security-local security-justice digital-hybrid digital-train technology-public research territory'],
  [-20, 45, 'Derechos y regulación', 'technology-rules tourism-limit agriculture-chain transparency'],
  [-30, 15, 'Redistribución fiscal', 'tax-progressive tax-alternative pensions-index'],
  [-10, 20, 'Acuerdo social', 'labor-pact pensions-reform pensions-alternative education-pact budget-broad budget-majority territorial-common flood-coordinate'],
  [5, 25, 'Cooperación institucional', 'migration-europe europe-time defense-alternative'],
  [20, 10, 'Integración europea con disciplina fiscal', 'europe-reform'],
  [-20, 35, 'Inversión europea para la transición', 'europe-alternative'],
  [10, 30, 'Innovación y servicios accesibles', 'health-digital rail-alternative rural-alternative digital-alternative technology-alternative'],
  [15, 15, 'Inversión y cooperación territorial', 'water-alternative rail-fast tourism-tax budget-pact budget-alternative'],
  [30, 15, 'Flexibilidad y apoyo a la empresa', 'labor-hiring industry-rescue rural-tax technology-business tourism-alternative'],
  [65, 10, 'Liberalización económica', 'housing-market tax-cut'],
  [45, 0, 'Colaboración con proveedores privados', 'health-contract'],
  [35, -25, 'Orden y responsabilidad fiscal', 'migration-border security-penalties budget-extend territorial-delay'],
  [35, -35, 'Prioridad nacional y seguridad', 'territorial-national defense-increase'],
  [-10, 30, 'Autodeterminación negociada', 'territorial-sovereignty'],
  [0, 10, 'Autogobierno y negociación bilateral', 'territorial-bilateral'],
  [40, 10, 'Eficiencia administrativa', 'digital-automate'],
  [-15, 5, 'Soberanía presupuestaria', 'europe-refuse'],
  [10, -5, 'Apoyo temporal general', 'energy-subsidy flood-fast'],
  [15, 0, 'Gestión y contención del gasto', 'rural-hubs'],
  [-10, 10, 'Regulación y prevención', 'water-limits'],
  [20, -10, 'Infraestructura y coordinación nacional', 'water-transfer'],
  [45, -10, 'Competitividad y desregulación', 'agriculture-rules tourism-promote'],
  [-15, 20, 'Apoyo a trabajadores', 'industry-training care-benefit'],
  [5, 5, 'Inspección y confianza institucional', 'tax-fraud justice-pact'],
  [15, -5, 'Control de fronteras y contratación regulada', 'migration-alternative'],
  [15, -15, 'Compromisos de defensa graduales', 'defense-gradual'],
  [-20, 35, 'Diplomacia y protección civil', 'defense-civil'],
  [0, -20, 'Confrontación institucional', 'justice-confront'],
  [0, 15, 'Prevención y seguros', 'flood-alternative'],
  [40, -10, 'Contención presupuestaria', 'budget-cuts health-cuts technology-cuts'],
  [10, 20, 'Contención del gasto de defensa', 'defense-cuts'],
];

const policies = new Map([...DECISIONS.flatMap(decision => decision.options), ...REFORMS].map(item => [item.id, item]));
for (const [economic, social, label, ids] of orientations) {
  for (const id of ids.split(' ')) policies.get(id).ideology = { economic, social, label };
}

// Las variaciones representan prioridades relativas, no importes contables.
const budgetPriorities = [
  [{ housing: 3 }, 'housing-public housing-aid housing-alternative'],
  [{ housing: -1 }, 'housing-market'],
  [{ health: 3 }, 'health-staff health-contract health-alternative'],
  [{ health: 2, administration: 1 }, 'health-digital'],
  [{ climate: 2, social: 1 }, 'energy-subsidy energy-renewable energy-alternative'],
  [{ social: 2 }, 'energy-target pensions-index pensions-minimum pensions-alternative care-benefit'],
  [{ administration: 2 }, 'tax-fraud justice-pact justice-staff digital-automate digital-train digital-alternative transparency'],
  [{ social: 2, education: 1 }, 'labor-alternative industry-training'],
  [{ social: 2 }, 'labor-hiring pensions-reform'],
  [{ climate: 2, infrastructure: 2 }, 'water-desalination water-alternative'],
  [{ climate: 2, social: 1 }, 'water-limits agriculture-green'],
  [{ infrastructure: 2 }, 'water-transfer rail-local rail-fast'],
  [{ education: 3 }, 'education-fp education-ratio education-alternative'],
  [{ infrastructure: 1, climate: 1 }, 'rail-fares rail-alternative'],
  [{ administration: 1, social: 1 }, 'tourism-tax tourism-alternative migration-europe territorial-alternative'],
  [{ social: 2, administration: 1 }, 'migration-integrate migration-alternative'],
  [{ defense: 2 }, 'migration-border defense-increase defense-gradual defense-alternative security-penalties'],
  [{ health: 1, infrastructure: 1 }, 'rural-services rural-hubs territory'],
  [{ administration: 1, social: 1 }, 'rural-alternative justice-alternative security-justice'],
  [{ infrastructure: 2, climate: 1 }, 'europe-reform europe-alternative flood-adapt flood-fast green'],
  [{ social: 1, infrastructure: 1 }, 'flood-coordinate flood-alternative'],
  [{ infrastructure: 2 }, 'industry-rescue industry-convert industry-alternative industry-public budget-pact'],
  [{ education: 2, administration: 1 }, 'technology-public technology-alternative research'],
  [{ health: 1, education: 1 }, 'territorial-common territorial-national budget-broad budget-alternative'],
  [{ social: 2, administration: 1 }, 'security-local security-alternative'],
  [{ infrastructure: 1, social: 1 }, 'agriculture-alternative'],
  [{ social: 2, defense: -1 }, 'defense-civil'],
  [{ social: 3 }, 'care-network care-leave care-alternative'],
  [{ administration: 2, social: 1 }, 'digital-hybrid'],
  [{ health: 1, education: 1, social: 1 }, 'budget-majority'],
  [{ infrastructure: -2, administration: -1 }, 'budget-cuts'],
  [{ health: -3 }, 'health-cuts'],
  [{ defense: -3 }, 'defense-cuts'],
  [{ education: -2, administration: -1 }, 'technology-cuts'],
];
for (const [budget, ids] of budgetPriorities) {
  for (const id of ids.split(' ')) policies.get(id).budget = { ...budget };
}

// Solo los proyectos que construyen o rehabilitan instalaciones físicas figuran en el mapa.
const works = [
  ['housing-public', 'vivienda pública', ['madrid', 'barcelona', 'valencia'], 'Madrid, Barcelona y Valencia'],
  ['housing-alternative', 'rehabilitación de vivienda', ['madrid', 'malaga'], 'Madrid y Málaga'],
  ['energy-renewable', 'renovables y almacenamiento', ['zaragoza', 'seville'], 'Zaragoza y Sevilla'],
  ['energy-alternative', 'generación comunitaria', ['bilbao', 'palma'], 'Bilbao y Palma'],
  ['water-desalination', 'desalación y reutilización', ['murcia', 'malaga'], 'Murcia y Málaga'],
  ['water-alternative', 'modernización de regadíos', ['murcia', 'zaragoza'], 'Murcia y Zaragoza'],
  ['education-fp', 'centros de FP', ['valladolid', 'seville'], 'Valladolid y Sevilla'],
  ['education-alternative', 'escuelas infantiles', ['madrid', 'ceuta'], 'Madrid y Ceuta'],
  ['rail-local', 'renovación ferroviaria', ['madrid', 'barcelona'], 'Madrid y Barcelona'],
  ['rail-fast', 'ferrocarril de alta velocidad', ['madrid', 'coruna'], 'Madrid y A Coruña'],
  ['europe-alternative', 'rehabilitación energética', ['valencia', 'bilbao'], 'Valencia y Bilbao'],
  ['flood-adapt', 'reconstrucción adaptada', ['valencia', 'murcia'], 'Valencia y Murcia'],
  ['flood-fast', 'reparación tras inundaciones', ['valencia', 'murcia'], 'Valencia y Murcia'],
  ['technology-alternative', 'centros tecnológicos', ['zaragoza', 'bilbao'], 'Zaragoza y Bilbao'],
  ['agriculture-alternative', 'instalaciones cooperativas', ['seville', 'murcia'], 'Sevilla y Murcia'],
  ['green', 'red eléctrica renovable', ['zaragoza', 'valencia'], 'Zaragoza y Valencia'],
];
for (const [id, kind, locations, places] of works) {
  const item = policies.get(id);
  item.infrastructure = { kind, locations };
  item.description += ` Las obras se realizan en ${places}.`;
  if (!item.delayed) item.delayed = later(2, { trust: 1 }, `Finalizan las obras de ${kind} en ${places}.`);
}

// Deltas de actividad sectorial sobre índices de base 100, no porcentajes del PIB.
const sectorPolicies = [
  [{ construction: 3 }, 'housing-public housing-market housing-alternative rail-fast flood-fast'],
  [{ construction: -2 }, 'budget-cuts'],
  [{ technology: 5 }, 'technology-business'],
  [{ technology: -5 }, 'technology-cuts'],
  [{ technology: -2 }, 'technology-rules'],
  [{ technology: 2 }, 'technology-public technology-alternative digital-automate'],
  [{ defense: 5, industry: 2 }, 'defense-increase'],
  [{ defense: 2 }, 'defense-gradual defense-alternative'],
  [{ defense: -5, industry: -2 }, 'defense-cuts'],
  [{ agriculture: 3 }, 'agriculture-green agriculture-rules agriculture-alternative water-transfer'],
  [{ agriculture: -4 }, 'water-limits'],
  [{ agriculture: 2 }, 'water-alternative'],
  [{ industry: 5 }, 'industry-rescue industry-alternative industry-public'],
  [{ industry: -4 }, 'industry-training'],
  [{ industry: -2 }, 'industry-convert'],
  [{ tourism: -4 }, 'tourism-limit'],
  [{ tourism: 5 }, 'tourism-promote'],
  [{ tourism: -2 }, 'tourism-tax'],
  [{ tourism: 3 }, 'tourism-alternative'],
  [{ energy: 2 }, 'energy-subsidy energy-renewable energy-alternative'],
  [{ transport: 4 }, 'rail-local rail-fares rail-alternative'],
  [{ construction: 2, energy: 2 }, 'europe-alternative'],
];
for (const [sectorEffects, ids] of sectorPolicies) {
  for (const id of ids.split(' ')) policies.get(id).sectorEffects = { ...sectorEffects };
}

const delayedSectors = [
  [{ construction: 4 }, 'housing-public housing-alternative'],
  [{ energy: 5 }, 'energy-renewable green'],
  [{ energy: 3 }, 'energy-alternative'],
  [{ transport: 5 }, 'rail-fast'],
  [{ technology: 5 }, 'research'],
  [{ technology: 3 }, 'technology-public technology-alternative'],
  [{ industry: 5 }, 'industry-convert'],
];
for (const [sectorEffects, ids] of delayedSectors) {
  for (const id of ids.split(' ')) policies.get(id).delayed.sectorEffects = { ...sectorEffects };
}

EVENTS[0].sectorEffects = { agriculture: -5 };
EVENTS[1].sectorEffects = { industry: 4 };
EVENTS[2].delayed.sectorEffects = { construction: 2, technology: 2 };
EVENTS[3].sectorEffects = { energy: -3, industry: -2 };
EVENTS[4].sectorEffects = { tourism: 5, transport: 2 };
EVENTS[5].sectorEffects = { industry: -5 };
