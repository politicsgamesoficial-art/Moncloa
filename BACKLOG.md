# Mejoras del simulador — backlog y plan

**Objetivo:** hacer más legible la gestión económica y parlamentaria, ampliar las decisiones y mostrar el legado y las inversiones sobre un mapa reconocible.

**Arquitectura:** conservar JavaScript nativo, HTML y CSS, sin dependencias de ejecución. El motor calcula el estado, el contenido define políticas y la interfaz presenta los resultados. Mantener la importación de partidas antiguas sin inventar decisiones históricas.

**Alcance:** todos los cambios pedidos en esta conversación; ejecución continua solicitada por el usuario.

## Decisiones de diseño

- El hemiciclo contiene exactamente 350 diputados. El partido del jugador es marrón. Los demás se reparten los escaños restantes por restos mayores: la primera cámara usa los resultados publicados por RTVE el 29 de noviembre de 2026; las siguientes responden a la sociedad y a la economía de la partida. No se presupone que el jugador tenga la mitad.
- Distinguir escaños propios (solo cambian en elecciones), apoyos para reformas y aprobación ciudadana. En segunda investidura basta con más síes que noes. Los apoyos y las abstenciones requieren pactos dentro del margen de negociación; las concesiones presupuestarias y su coste se aplican si se obtiene el mandato.
- El presupuesto es un reparto simulado del gasto, no contabilidad oficial en euros. Sus porcentajes suman 100 y las medidas cambian sus prioridades. Los intereses y las pensiones adicionales pueden dejar a sanidad, educación y protección social con financiación insuficiente, lo que deteriora los servicios cada trimestre.
- La proyección de deuda usa las reglas económicas actuales y los proyectos ya comprometidos, sin anticipar decisiones ni crisis aleatorias; marcar claramente que es un escenario, no una predicción.
- Algunas preguntas tienen una separación mínima de 12 años y otras de 16. Las demás pueden volver en legislaturas posteriores; registrar cuándo se respondieron.
- El perfil del gobierno usa dos ejes y cuatro polos: comunitario ↔ liberal y conservador ↔ progresista. Promediar las políticas realmente adoptadas durante cada legislatura, incluidas las reformas; no inferir el pasado desconocido de partidas antiguas.
- Mostrar infraestructuras con ubicación explícita, tipo y estado de obra, conservándolas al cambiar de legislatura. No convertir ayudas o trámites en obras físicas.
- Repositorio de publicación: https://github.com/politicsgamesoficial-art/Moncloa.git, rama principal `main`. Excluir herramientas locales, cachés y archivos temporales; verificar el juego antes de subir cada conjunto de cambios.

## Backlog

- [x] 1. Gráfica del reparto porcentual actual de los presupuestos.
- [x] 2. Algunas preguntas vuelven transcurridos 12 o 16 años, nunca antes.
- [x] 3. Respuestas más equilibradas: beneficios, costes y alternativas viables.
- [x] 4. Opciones de izquierda, derecha, liberal, nacionalista, comunista e independentista, sin caricaturas ni opción universalmente ganadora.
- [x] 5. La UE no elimina grandes cantidades de deuda gratuitamente: financiación condicionada y cofinanciación.
- [x] 6. Gráfica de deuda desde hoy hasta el final de la legislatura actual y de la siguiente.
- [x] 7. Investidura posible en minoría mediante acuerdos y abstenciones.
- [x] 8. Explicación clara del apoyo político, diferenciándolo de votos, escaños propios y aprobación.
- [x] 9. Mapa ideológico de cuatro polos al terminar cada legislatura, con histórico en el legado.
- [x] 10. Silueta de España más realista, con Baleares, Canarias, Ceuta y Melilla.
- [x] 11. Infraestructuras construidas visibles en las zonas donde se ejecutan.
- [x] 12. Congreso con partidos reales y partido propio marrón; reparto proporcional para cualquier número de escaños propios.
- [x] 13. Favicon inspirado en la fachada de La Moncloa y acorde con la identidad visual de la web.

## Plan de ejecución

### A. Contenido político

**Archivos:** `src/content.js`, `tests/content.test.js`.

- [x] Ampliar opciones específicas por tema, con orientación ideológica explícita, ventajas y costes reales.
- [x] Etiquetar recurrencia, prioridades presupuestarias e infraestructuras con ubicaciones.
- [x] Sustituir rebajas gratuitas de deuda europea por inversiones condicionadas.
- [x] Probar las opciones y los límites de los efectos mediante pruebas acotadas.

**Interfaz:** cada opción puede declarar `ideology: { economic, social, label }`, `budget: { sector: delta }` e `infrastructure: { kind, locations: string[] }`; cada pregunta puede declarar `repeatYears: 12 | 16`.

### B. Geografía

**Archivos:** `src/geography.js`, `tests/geography.test.js`.

- [x] Crear cartografía local con silueta geográfica reconocible y ubicaciones.
- [x] Renderizar marcadores accesibles, distinguiendo obras pendientes y terminadas.
- [x] Comprobar que marcadores y ubicaciones corresponden a los proyectos.

**Interfaz:** `mapSvg(id, projects)` devuelve SVG seguro; `LOCATIONS` contiene ubicaciones con etiquetas y coordenadas; el motor usa las mismas claves.

### C. Motor e integración

**Archivos:** `src/engine.js`, `src/politics.js`, `src/app.js`, `styles.css`, `index.html`, `tests/engine.test.js`, `tests/politics.test.js`, `package.json`.

- [x] Calcular reparto de presupuestos, proyección económica y perfil ideológico sin mutar el estado.
- [x] Separar escaños propios y apoyo parlamentario, conservar la composición de cada cámara y negociar la investidura por partidos.
- [x] Respetar recurrencias de 48/64 trimestres y guardar proyectos e historial ideológico.
- [x] Migrar y validar guardados, incluidas elecciones en minoría.
- [x] Integrar todas las gráficas, mapas, leyendas y explicaciones; adaptar las opciones a un número variable.
- [x] Actualizar las instrucciones de juego y los comandos de comprobación.

## Riesgos y verificación

- Reparto con 0, 1, 175, 176, 349 y 350 escaños propios: siempre 350 enteros no negativos y blancos exactos.
- Investidura con mayoría absoluta, mayoría simple, empate y abstenciones; no confundir pactos de investidura con escaños propios.
- Recurrencia a 12 y 16 años, ausencia de repetición anticipada y continuidad tras guardar/cargar.
- Proyecciones con crecimiento positivo, cero y negativo; fin de legislatura ya alcanzado y proyectos que maduran en la siguiente.
- Partidas v1/v2, estados nuevos, importación corrupta y proyectos con ubicación no válida.
- Tras el último cambio: `npm run check` y los archivos de pruebas afectados; abrir la aplicación en navegador para escritorio y móvil, firmar una medida, consultar los gráficos, el mapa y la investidura.

## Identidad de la partida

- [x] Pedir el nombre del partido ficticio y el nombre del presidente o presidenta antes del primer turno de cada partida.
- [x] Mostrar ambos nombres en el despacho y el partido en el Congreso, sin cambiar su cuota de escaños.
- [x] Conservar los nombres al guardar, importar y cambiar de legislatura. Pedirlos al recuperar una partida antigua que no los tenga, sin reiniciarla.
- [x] Elegir las siglas y un logo del catálogo al empezar. Mostrar ambos en el despacho y el Congreso y conservarlos al guardar; las partidas antiguas pueden completar el logo y las siglas sin perder su progreso.

## Sociedad, economía y elecciones

- [x] Mostrar una leyenda de localidades, tipos de obra y estado de las infraestructuras en ambos mapas de España.
- [x] Calibrar la sociedad con hogares de renta baja, media y alta de la ECV: 30,4 %, 61,5 % y 8,1 %, respectivamente ([análisis de CaixaBank Research, rentas de 2023](https://www.caixabankresearch.com/sites/default/files/content/file/2025/09/03/34411/im09_25_07_ee_focus_8_es.pdf)). Usar esos pesos en la aprobación y separar la referencia estadística de los valores simulados.
- [x] Mantener la referencia real del Congreso inicial; desde las primeras elecciones, repartir los escaños restantes según la situación del país, sin mover diputados entre elecciones ni modificar los 350 totales.
- [x] Añadir alternativas de recorte con ahorro de deuda y contrapartidas en servicios, actividad y apoyo social.
- [x] Dar seguimiento a tecnología, defensa, agricultura, industria, turismo, energía, construcción y transporte. Las medidas y los acontecimientos cambian su actividad e influyen en crecimiento, empleo y prioridades electorales.
- [x] Adaptar los Presupuestos a la mayoría real de la partida: con apoyos suficientes, aprobar las cuentas no obliga a buscar socios.
- [x] Representar el partido ficticio en marrón en los escaños y la leyenda, también al cargar una partida.

**Comprobaciones:** reparto y negociación con la misma cámara tras guardar, recortes en temas distintos, sectores que suben o bajan por medidas y proyectos, y leyenda con obras en marcha y terminadas. No reconstruir datos sectoriales que no existían al guardar.

## Completado — simulación y datos reales

### Datos, sociedad y elecciones

- [x] **Datos de Ateneo del Dato.** Mostrar las referencias de renta y voto y los sondeos sobre vivienda, justicia e inteligencia artificial, con fechas y enlaces. Distinguir resultados de encuestas, estimaciones e hipótesis.
- [x] **Baby boom y pensiones.** Simular la evolución de pensionistas y afiliados con la referencia española, su efecto en cotizaciones y el margen que deja el gasto en pensiones. Añadir una decisión sobre el relevo generacional.
- [x] **Voto por edad y género.** Ponderar las diferencias de voto del 29N de 2026 según el cambio proyectado de la población adulta por edad y sexo. Son brechas en puntos porcentuales, no un reparto total ni una estimación de participación. Los valores son lecturas aproximadas de la gráfica de Ateneo del Dato.

  | Partido | Mujeres menos hombres | Mayores de 65 menos jóvenes de 18 a 24 |
  | --- | ---: | ---: |
  | PP | +3 pp | +19 pp |
  | PSOE | +8 pp | +16 pp |
  | Vox | −6 pp | −15 pp |
  | Frente Amplio | ≈0 pp (ligeramente más hombres) | −6 pp |

  Fuente: Ateneo del Dato, «Brecha de género y edad de los partidos». La serie usa encuestas postelectorales del CIS (2015–2019) y estimaciones ajustadas a resultados (2023 y 29N de 2026).

### Economía y presupuestos

- [x] **Sectores económicos.** Calibrar el estado inicial de tecnología, defensa, agricultura, industria, turismo, energía, construcción y transporte con indicadores recientes de España, sus fuentes y fechas. Las partidas anteriores conservan su escala.
- [x] **Renta disponible ajustada por inflación.** Mostrar la renta nominal y la renta a precios de referencia; la seguridad económica responde al poder adquisitivo.
- [x] **IRPF por nivel de ingresos.** Calibrar la cuota del IRPF con la referencia española de 2024. Los grupos corresponden a declaraciones ordenadas por ingresos: no son porcentajes de toda la población, clases sociales ni tipos impositivos.

  | Grupo de declarantes, por ingresos | Parte de la cuota total de IRPF |
  | --- | ---: |
  | 50 % con menos ingresos | 5 % |
  | 40 % intermedio | 40 % |
  | 9 % siguiente | 34 % |
  | 1 % con más ingresos | 21 % |

  Fuente: Ateneo del Dato, «¿Quién paga el impuesto sobre la renta?». Estimación del ejercicio 2024 a partir de 24,6 millones de declaraciones y los tramos de ingresos de la Agencia Tributaria.

- [x] **Empleo y recaudación.** El aumento del empleo mejora los ingresos por IRPF y cotizaciones sin contar esos ingresos dos veces. Las subidas de cotizaciones decididas por el jugador entran en vigor por fases y reducen la renta neta.
- [x] **Coste de la deuda en el presupuesto.** Los intereses ocupan una partida propia y reducen el margen disponible para el resto del gasto.
- [x] **Opciones para reducir una deuda elevada.** Por encima del 120 % del PIB pueden aparecer hasta dos ocasiones extra de reducir la deuda por legislatura, sin desplazar los Presupuestos.

### Decisiones y acontecimientos

- [x] **Propuestas de los partidos.** Mostrar uno o varios puntos de color cuando se documente una coincidencia entre una respuesta y las propuestas de los seis partidos reales con más escaños en esa cámara. La opción seleccionada muestra las fuentes; los puntos no son votos.
- [x] **Más preguntas y respuestas.** Añadir 22 preguntas con cuatro alternativas cada una. Los Presupuestos se repiten cada legislatura; el resto rota y respeta los plazos especiales de 12 y 16 años.
- [x] **Efectos a medio y largo plazo.** Repartir el impacto de las decisiones y reformas entre la firma y los trimestres posteriores. Los efectos pendientes sobreviven a las elecciones.
- [x] **Manifestaciones.** Introducir protestas probabilísticas, con un máximo de dos legislaturas entre ellas. La protesta señala el problema más grave del trimestre.
- [x] **Defensa y negociación exterior.** El gasto disponible y la actividad de defensa cambian la posición relativa de España, el riesgo de escalada y las condiciones de negociación dentro del simulador.
- [x] **Red eléctrica.** Añadir decisiones sobre el riesgo de apagones, las conexiones de fábricas, las obras y los apoyos al consumo flexible. Las obras terminadas reducen el riesgo simulado de interrupciones.

## Pendiente — dificultad y equilibrio

- [ ] **Niveles de dificultad.** Elegir Fácil, Normal o Difícil al iniciar la partida y conservar el nivel al guardar, importar y cambiar de legislatura. Las partidas anteriores conservan las reglas de Fácil.
- [ ] **Continuidad en el poder.** En Normal y Difícil aumentar la exigencia electoral con el desgaste de los mandatos y la situación del país, y reducir progresivamente el margen para negociar la investidura. Mantener la posibilidad de gobernar en minoría.
- [ ] **Comparación con semillas emparejadas.** Repetir inversión y servicios, ajuste fiscal y estrategia mixta con las mismas 32 semillas de la comparativa anterior. Comparar supervivencia electoral y resultados económicos con idéntico criterio de negociación.

## Pendiente — prioridad posterior: cuentas y ranking

- [x] Inicio y cierre de sesión **con Google**, sin otros proveedores. El modo invitado sigue disponible y los guardados siguen siendo locales.
- [ ] Activar **Supabase Auth** para el sitio en GitHub Pages:
  1. Crear un cliente web en [Google Auth Platform](https://console.cloud.google.com/auth/clients). Autorizar el origen de Pages y la URI de callback de Google que muestra Supabase (`https://<referencia>.supabase.co/auth/v1/callback`). Copiar el ID y el secreto de Google al proveedor Google en Supabase, nunca al repositorio.
  2. En **Authentication → URL Configuration** de Supabase, usar la dirección exacta del juego con barra final como **Site URL** y autorizar ese retorno. Para pruebas, autorizar también `http://127.0.0.1:4173/` si se usa esa dirección local.
  3. En `src/account-config.js`, cambiar el `null` por `{ url: 'https://<referencia>.supabase.co', publishableKey: 'sb_publishable_…' }` con los datos públicos del proyecto. No usar `sb_secret_`, `service_role` ni credenciales de Google. Reiniciar `npm start` o volver a desplegar Pages tras el cambio.
- [ ] Excluir del ranking las partidas locales o importadas, incluidas las jugadas como invitado.
- [ ] Mostrar un **ranking global**, con el mejor resultado de cada jugador, ordenado por trimestres consecutivos en el poder, no por tiempo real. Validar las partidas competitivas en el servidor antes de registrar resultados.

## Estado de verificación

Comprobado: `npm run check` y 69 pruebas automáticas aprobadas, incluidas las legislaturas consecutivas, el umbral del 120 %, las manifestaciones y los efectos diferidos. Se comprobó la migración de partidas antiguas, incluida la v3. En escritorio y móvil se verificaron las fuentes de las propuestas, el reparto del presupuesto, los paneles de sociedad y sectores y la continuidad de una obra eléctrica al recargar.
