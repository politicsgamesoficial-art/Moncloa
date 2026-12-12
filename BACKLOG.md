# Mejoras del simulador — backlog y plan

**Objetivo:** hacer más legible la gestión económica y parlamentaria, ampliar las decisiones y mostrar el legado y las inversiones sobre un mapa reconocible.

**Arquitectura:** conservar JavaScript nativo, HTML y CSS, sin dependencias de ejecución. El motor calcula el estado, el contenido define políticas y la interfaz presenta los resultados. Mantener la importación de partidas antiguas sin inventar decisiones históricas.

**Alcance:** todos los cambios pedidos en esta conversación; ejecución continua solicitada por el usuario.

## Decisiones de diseño

- El hemiciclo contiene exactamente 350 diputados. El partido del jugador es marrón. Los demás se reparten los escaños restantes por restos mayores: la primera cámara usa los resultados publicados por RTVE el 29 de noviembre de 2026; las siguientes responden a la sociedad y a la economía de la partida. No se presupone que el jugador tenga la mitad.
- Distinguir escaños propios (solo cambian en elecciones), apoyos para reformas (pueden cambiar por pactos) y aprobación ciudadana. En segunda investidura basta con más síes que noes, no necesariamente 176 síes; permitir negociar votos y abstenciones de partidos concretos.
- El presupuesto es un reparto simulado del gasto, no contabilidad oficial en euros. Sus porcentajes suman 100 y las medidas cambian sus prioridades.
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

## Pendiente — cuentas y ranking

- [ ] Configurar **Supabase** cuando se vaya a desplegar la base de datos. El juego seguirá en GitHub Pages; no publicar credenciales privadas en el repositorio.
- [ ] Implementar inicio y cierre de sesión **con Google**, sin otros proveedores.
- [ ] Mantener **jugar como invitado** sin cuenta y excluir esas partidas del ranking. Las partidas locales o importadas no se convierten en competitivas.
- [ ] Mostrar un **ranking global**, con el mejor resultado de cada jugador, ordenado por trimestres consecutivos en el poder, no por tiempo real. Validar las partidas competitivas en el servidor antes de registrar resultados.

## Estado de verificación

Comprobado: `npm run check` y 39 pruebas automáticas aprobadas. Verificación visual en escritorio y móvil; investidura por mayoría simple, continuidad del legado, obras terminadas en el mapa e importación confirmada de una partida válida tras detectar un guardado corrupto.
