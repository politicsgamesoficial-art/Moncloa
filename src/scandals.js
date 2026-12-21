const responses = [
  ['disclose', 'Transparencia'],
  ['audit', 'Control parcial'],
  ['cover', 'Encubrimiento'],
];

function caseFile(id, portfolio, title, brief, options, leak) {
  return {
    id: `scandal-${id}`, portfolio, title, brief, category: 'Escándalo ficticio',
    context: 'La falta de confianza institucional agrava las pérdidas que cause tu respuesta.',
    options: options.map(([label, description, effects, advantage, disadvantage], index) => {
      const [action, approach] = responses[index];
      const risksLeak = action === 'cover';
      return {
        id: `scandal-${id}-${action}`, label, description, effects, advantage, risksLeak,
        ideology: { label: approach },
        disadvantage: risksLeak ? `${disadvantage} Pueden aparecer nuevas pruebas varios trimestres después, incluso en campaña.` : disadvantage,
      };
    }),
    leak,
  };
}

export const COVERT_CAMPAIGN_SCANDAL = {
  title: 'La factura de la campaña sucia',
  leak: {
    text: 'La prensa vincula dinero público con una campaña de desprestigio en redes contra la oposición, con cuentas falsas y filtraciones interesadas.',
    effects: { approval: -9, trust: -12, cohesion: -6 },
  },
};

export const SCANDALS = [
  caseFile('autovia', 'economy', 'La mordida de la autovía',
    'La prensa tiene un audio en el que se habla de comisiones por una obra pública. En la grabación se oye a un intermediario discutir el pago con un responsable de la adjudicación.', [
      ['Entregar el audio y suspender la adjudicación', 'Remites la grabación y los expedientes a la fiscalía y suspendes la adjudicación mientras se investiga.',
        { trust: 7, approval: -4, cohesion: -3 }, 'La investigación puede arrancar con las pruebas sobre la mesa.', 'El retraso de la obra enfrenta a los municipios que la esperan.'],
      ['Auditar el contrato sin parar la obra', 'Un equipo externo revisará los pagos con la obra en marcha, pero su encargo no abarca el audio ni a los cargos implicados.',
        { trust: 2, approval: -2, cohesion: 1 }, 'La obra sigue y se abren las cuentas a revisión.', 'La revisión limitada decepciona a quienes exigen responsabilidades.'],
      ['Negar el trato de favor y mantener la obra', 'El Gobierno pone en duda el alcance de la grabación y no anuncia ninguna revisión.',
        { approval: 2, cohesion: 2, trust: -2 }, 'Evitas que la obra se pare por ahora.', 'Negarte a revisar los pagos erosiona la confianza.'],
    ], { chance: .7, text: 'Sale el audio completo junto con facturas que vinculan las comisiones a la adjudicación.', effects: { approval: -8, trust: -10, cohesion: -5 } }),

  caseFile('fundacion', 'education', 'El sobre de la fundación',
    'Una filtración contable apunta a donaciones opacas de empresas reguladas a una fundación de becas cercana al Gobierno. El supervisor debe decidir pronto sobre varias de ellas.', [
      ['Publicar los donantes y devolver sus aportaciones', 'Publicas el listado de aportaciones y pides a la fundación que devuelva el dinero de las empresas afectadas.',
        { trust: 8, approval: -2, cohesion: -5 }, 'La ciudadanía puede comprobar quién financió la fundación.', 'Los programas que dependían del dinero pierden apoyos y financiación.'],
      ['Congelar las aportaciones y revisar las cuentas', 'Suspendes nuevas aportaciones y encargas una revisión independiente sin difundir aún los nombres de los donantes.',
        { trust: 3, approval: -3, cohesion: 1 }, 'Frenas nuevas aportaciones sin cerrar los programas de golpe.', 'Queda sin aclarar si alguna empresa recibió un trato de favor.'],
      ['Avalar las cuentas sin publicar los donantes', 'El Gobierno respalda el informe interno de la fundación y da por respondidas las preguntas.',
        { approval: 1, cohesion: 3, trust: -2 }, 'Los programas y quienes los sostienen ganan tiempo.', 'El informe no permite verificar de dónde salió el dinero.'],
    ], { chance: .6, text: 'Los extractos de la fundación revelan transferencias de empresas que esperaban decisiones del supervisor.', effects: { approval: -7, trust: -9, cohesion: -5 } }),

  caseFile('sanidad', 'health', 'Contratos a dedo en sanidad',
    'Varios hospitales compraron material mediante contratos directos de urgencia. Personal de compras alerta de prórrogas sin justificar y precios muy dispares.', [
      ['Publicar los contratos y volver a licitarlos', 'Abres los expedientes y convocas concursos para sustituir los contratos cuestionados.',
        { trust: 7, approval: -6, cohesion: -2 }, 'Se pueden comparar precios y revisar las adjudicaciones.', 'Cambiar de proveedores retrasa suministros que los hospitales necesitan ahora.'],
      ['Mantener el suministro bajo control independiente', 'Mantienes los contratos básicos hasta asegurar el suministro y sometes cada prórroga a una revisión externa.',
        { trust: 2, approval: 1, cohesion: -3 }, 'Los hospitales siguen recibiendo el material.', 'Los centros que pagaron sobreprecios deben convivir con los mismos proveedores.'],
      ['Defender las adjudicaciones de urgencia', 'El ministerio sostiene que las compras fueron inevitables y mantiene las prórrogas sin revisar los expedientes.',
        { approval: 3, cohesion: 1, trust: -2 }, 'Por ahora no hay cambios de suministro ni nuevos trámites.', 'Sin explicaciones sobre los precios, cae la confianza.'],
    ], { chance: .65, text: 'Órdenes de compra y correos revelan que se avisó de los sobreprecios antes de renovar los contratos.', effects: { approval: -10, trust: -8, cohesion: -4 } }),

  caseFile('piso', 'interior', 'El piso del ministro',
    'El ministro del Interior vive en un piso alquilado muy por debajo del precio de mercado. La propiedad pertenece a una sociedad que tiene expedientes abiertos ante su ministerio.', [
      ['Publicar el contrato y pedir la dimisión', 'Publicas la renta pactada y la declaración de intereses y pides al ministro que deje el cargo.',
        { trust: 6, approval: -2, cohesion: -5 }, 'La ciudadanía obtiene los datos y hay una consecuencia inmediata.', 'La dimisión divide a quienes defendían la gestión del ministro.'],
      ['Retirar al ministro de los expedientes y tasar el piso', 'Le apartas de los expedientes de la sociedad mientras se encarga una tasación independiente.',
        { trust: 2, approval: -2, cohesion: 1 }, 'Reduces el conflicto de intereses sin paralizar el ministerio.', 'El contrato sigue sin aclararse del todo.'],
      ['Cerrar filas y presentar el alquiler como un asunto privado', 'El Gobierno respalda al ministro y no publica el contrato ni abre una revisión.',
        { approval: 1, cohesion: 3, trust: -2 }, 'Evitas una crisis de gobierno inmediata.', 'La falta de explicaciones agrava la diferencia de trato percibida.'],
    ], { chance: .55, text: 'Se publican el contrato de alquiler y mensajes del propietario sobre los expedientes abiertos.', effects: { approval: -6, trust: -8, cohesion: -5 } }),

  caseFile('caja-b', 'economy', 'La caja B del partido',
    'El extesorero del partido de gobierno amenaza con hablar. Afirma que conserva apuntes de una contabilidad paralela y justificantes de pagos en efectivo.', [
      ['Entregar la contabilidad y abrir una investigación', 'Aportas los libros oficiales a la fiscalía, pides acceso a los justificantes y apartas a las personas investigadas.',
        { trust: 8, approval: -5, cohesion: -6 }, 'Cualquier comparación con los apuntes tendrá respaldo documental.', 'El partido se divide y arrastra a parte de su electorado.'],
      ['Relevar a la dirección financiera y encargar una auditoría', 'Un auditor externo revisará la contabilidad del partido antes de que se publiquen las conclusiones.',
        { trust: 3, approval: -3, cohesion: -2 }, 'Hay control externo sin una ruptura inmediata del partido.', 'La falta de resultados públicos prolonga el desgaste.'],
      ['Restar crédito al extesorero y cerrar el debate', 'La dirección niega las acusaciones y evita pronunciarse sobre los justificantes.',
        { approval: 2, cohesion: 4, trust: -3 }, 'Mantienes unido al partido de cara al siguiente trimestre.', 'No aclarar las cuentas daña la credibilidad de las instituciones.'],
    ], { chance: .75, text: 'El extesorero publica los apuntes y presenta justificantes que cuadran con los pagos en efectivo.', effects: { approval: -10, trust: -12, cohesion: -7 } }),

  caseFile('giratorias', 'ecology', 'Puertas giratorias',
    'Un exsecretario de Estado ficha por una eléctrica regulada pocos meses después de dejar el cargo. Desde el ministerio supervisó decisiones que afectaban a esa empresa.', [
      ['Publicar el expediente y suspender la autorización', 'Haces pública la evaluación de incompatibilidades y suspendes el permiso mientras se revisa el fichaje.',
        { trust: 7, approval: -2, cohesion: -4 }, 'Queda a la vista cómo se tramitó el fichaje.', 'La suspensión enfrenta a quienes defienden el control público y a quienes temen un parón regulatorio.'],
      ['Apartar a los cargos vinculados y revisar el fichaje', 'Los cargos vinculados dejan de intervenir y un panel revisa la autorización sin suspenderla todavía.',
        { trust: 2, approval: -3, cohesion: 1 }, 'El regulador puede seguir trabajando sin las personas cuestionadas.', 'El exsecretario sigue en la empresa mientras dura la revisión.'],
      ['Dar por bueno el fichaje sin publicar el expediente', 'El Gobierno invoca el permiso concedido y descarta revisar cómo se tramitó.',
        { approval: 1, cohesion: 2, trust: -2 }, 'Mantienes por ahora la continuidad regulatoria.', 'Sin el expediente, nadie puede comprobar que el permiso se tramitó con independencia.'],
    ], { chance: .6, text: 'Se publican mensajes sobre el fichaje enviados cuando el exsecretario aún supervisaba a la eléctrica.', effects: { approval: -7, trust: -8, cohesion: -4 } }),
];
