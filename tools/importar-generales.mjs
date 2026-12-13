// Importa las 25 preguntas generales (Parte 1) redactadas por el director con Gemini Notebook.
// Sustituye las G01…G25 de data/preguntas.json y deja intactas las divisiones especiales y las de desempate.
// Uso: node tools/importar-generales.mjs [--simular]
//
// Limpieza aplicada a la fuente (regla de interfaz limpia): se quitan las etiquetas entre paréntesis de cada opción
// («Extrovertido fuerte», «Fi 3D/4D — Situacional»…), las marcas de cita [n] y los paréntesis explicativos.
// Pesos: opción fuerte +2.0 al polo y −1.5 al opuesto; moderada +1.0 al polo; «ninguna de las anteriores» = 0.
// El motor suma ±w a los dos polos, así que la fuerte equivale a ±1.75 y la moderada a ±0.5 (separan 3.5 y 1.0).
import { readFileSync, writeFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { leerTabla, preguntaMbti } from './mbti.mjs';

const RUTA = new URL('../data/preguntas.json', import.meta.url);
const RUTA_TIPOS = new URL('../data/tipos.json', import.meta.url);
const L = (s) => s.split(' ');
const FUERTE = 1.75;
const MODERADO = 0.5;

// ------------------------------------------------------------------ fábricas de preguntas
// Dicotomía con polos que ya existen como letra de la dicotomía (E/I, N/S, T/F, J/P).
const dic = (a, b) => [{ dic: { [a]: FUERTE } }, { dic: { [a]: MODERADO } }, { dic: { [b]: FUERTE } }, { dic: { [b]: MODERADO } }, null];
// Dicotomía de Reinin: el rasgo vive en tipos.json como «nombre» con valores «Polo».
const rasgo = (nombre, a, b) => [
  { rasgo: { [`${nombre}:${a}`]: FUERTE } }, { rasgo: { [`${nombre}:${a}`]: MODERADO } },
  { rasgo: { [`${nombre}:${b}`]: FUERTE } }, { rasgo: { [`${nombre}:${b}`]: MODERADO } }, null,
];
// Dimensionalidad: A situacional (Ego +2, Id +1, 1D −1.5), B normativa (2D +2), C experiencial (1D +2, Ego −1.5), D neutra.
const dim = ({ ego, id, uno, dos }) => {
  const poner = (o, lista, w) => lista.forEach((c) => { o[c] = w; });
  const A = {}; poner(A, ego, 2); poner(A, id, 1); poner(A, uno, -1.5);
  const B = {}; poner(B, dos, 2);
  const C = {}; poner(C, uno, 2); poner(C, ego, -1.5);
  return [{ tipos: A }, { tipos: B }, { tipos: C }, null];
};

// ------------------------------------------------------------------ las 25 preguntas
const Q = [
  { tema: 'extra-introvertido', seccion: 1, ef: dic('E', 'I'),
    nota: 'Evita la dicotomía conductual «sociable vs. tímido». Mide si la atención se orienta primero a los objetos y su impacto externo o a las relaciones, distancias y el propio estado interno.',
    texto: 'Cuando entras en una situación nueva o analizas un entorno con varias personas y elementos en juego, ¿qué registra tu atención de forma automática antes de ponerte a reflexionar?',
    op: [
      'Las propiedades visibles de cada elemento o persona, qué está ocurriendo afuera y qué impacto o movimiento directo se está generando en el entorno.',
      'Aunque pueda mantener una actitud reservada o seria en lo social, mi mente se orienta hacia afuera: evalúo las cosas por su alcance, utilidad o efecto real en el mundo antes que por mi estado interno.',
      'Las relaciones implícitas, distancias o coherencias internas entre los elementos, y cómo lo que ocurre encaja o altera mi propio equilibrio y criterio interno.',
      'Incluso cuando interactúo con soltura hacia afuera, mi punto de referencia principal sigue siendo cómo se conectan las cosas entre sí o cómo resuenan con mi marco interno.',
      'Ninguna de las anteriores describe claramente hacia dónde se dirige mi atención inicial.'] },
  { tema: 'racional-irracional', seccion: 1, ef: dic('J', 'P'),
    nota: 'Separa racionalidad/irracionalidad de «ordenado vs. caótico». Mide el criterio estructural: predominio de la meta y la regularidad sobre el contexto (Racional) frente al predominio del contexto sobre la trayectoria fija (Irracional). Incluye matices para éticos racionales más flexibles e irracionales lógicos que buscan claridad.',
    texto: 'Vas avanzando hacia un objetivo con una línea clara en mente, y de pronto cambia el contexto o surge información nueva que altera el escenario. ¿Qué ocurre en tu procesamiento?',
    op: [
      'Siento un freno o fricción interna: necesito reevaluar la situación y reajustar mi plan o postura antes de sentir que volví a encarrilar la dirección.',
      'Me adapto si el trato o el clima humano lo requieren, pero en el fondo sigo midiendo el avance por la meta trazada y me incomoda perder la continuidad de lo que decidí.',
      'Giro sobre la marcha casi sin esfuerzo: el cambio de contexto actualiza mi ruta al instante y prefiero responder al flujo real del momento que sostener una trayectoria rígida.',
      'Aunque me guste la claridad y tener orden en lo que hago, mis ideas y pasos se van reestructurando sobre la marcha según lo que el contexto vaya mostrando.',
      'Ninguna de las anteriores refleja cómo reacciono cuando cambia el escenario.'] },
  { tema: 'estatico-dinamico', seccion: 1, ef: rasgo('estatico_dinamico', 'Estático', 'Dinámico'),
    nota: 'Mide si la mente organiza la realidad mediante «fotografías», propiedades fijas y delimitaciones precisas (Estático) o mediante flujos continuos, transiciones y síntesis de acontecimientos (Dinámico). Filtro clave para separar ILE/IEE de LIE/EIE.',
    texto: 'Cuando recuerdas o le explicas a alguien una etapa importante de tu vida o un episodio complejo, ¿cómo se arma naturalmente el relato en tu cabeza?',
    op: [
      'Como una serie de estados, posiciones o cualidades definidas, como «cómo era la situación», «qué papel tenía cada quien» o «qué propiedades había», saltando de una escena a otra cuando algo cambia.',
      'Tiendo a separar y delimitar con claridad cada elemento o postura antes de conectarlo, como analizando piezas o momentos bien diferenciados.',
      'Como una secuencia continua en movimiento, con ideas como «qué fue llevando a qué» o «cómo evolucionó el clima y la trayectoria», donde un momento se funde con el siguiente sin cortes fijos.',
      'Me resulta más natural captar procesos en curso y cómo interactúan o cambian las cosas con el tiempo que describir características estables aisladas.',
      'No noto ninguno de esos dos patrones al recordar o explicar un episodio.'] },
  { tema: 'decisivo-juicioso', seccion: 1, ef: rasgo('decisivo_juicioso', 'Decisivo', 'Juicioso'),
    nota: 'Evita confundir reflexión con Juicioso (los Decisivos también pueden pensar mucho antes de decidir). Mide la transición psicológica hacia la acción, el manejo de la presión y si el espacio de alternativas abiertas resulta cómodo o estorboso.',
    texto: 'Tienes que tomar una decisión relevante que implica esfuerzo y cambios reales. Cuando la idea empieza a tomar forma, ¿cómo vives el paso entre evaluarla y ejecutarla?',
    op: [
      'Me siento más cómodo cuando la situación avanza hacia un desenlace claro: una vez que la decisión toma forma, paso rápido a ponerla en marcha y me incomoda quedar suspendido en alternativas abiertas.',
      'Puedo tomarme tiempo para reflexionar o calcular antes de moverme, pero cuando doy con la dirección, prefiero comprometer la acción, tomar iniciativa o fijar posición sin darle más vueltas.',
      'Necesito tiempo y calma para explorar, comparar alternativas y dejar que la decisión madure antes de comprometerme; la presión por cerrar o actuar de inmediato me genera fricción interna.',
      'Aunque pueda actuar rápido si la urgencia obliga, lo que me sale de forma natural es pausar entre evaluar y ejecutar para revisar posibilidades o cuidar que las condiciones estén cómodas y listas.',
      'Ninguna de las anteriores describe cómo paso de pensar a actuar.'] },
  { tema: 'cedentista-obstinado', seccion: 1, ef: rasgo('cedentista_obstinado', 'Cedentista', 'Obstinado'),
    nota: 'No mide «terquedad vs. debilidad de carácter», sino cómo reacciona la persona respecto a sus propios planes e intereses cuando la realidad no coopera. Dicotomía de Reinin Yielding/Obstinate.',
    texto: 'Ya habías elegido un rumbo o una meta personal, pero la realidad no acompaña: surgen trabas prácticas, falta de recursos o el proyecto deja de fluir. ¿Qué sueles hacer?',
    op: [
      'Me ajusto rápido a las circunstancias: si por ahí no fluye, cambio de carril, redirijo mi atención hacia otra oportunidad disponible o suelto ese plan sin desgaste excesivo.',
      'Puedo insistir un tiempo si tiene sentido, pero en el fondo soy pragmático con el rumbo: si las condiciones cambian de raíz, prefiero reorientar la meta que estrellarme contra un muro.',
      'Mantengo mi postura y empujo la línea que ya decidí: si me comprometí con ese objetivo o criterio, sigo insistiendo para sacarlo adelante aunque cueste mucho más de lo previsto.',
      'Aunque busque salidas alternas en los detalles, me cuesta mucho soltar un propósito o interés que ya fijé como mío, y tiendo a volver a él hasta resolverlo.',
      'Depende totalmente del caso; no me inclino claramente por ninguna de las dos.'] },

  { tema: 'intuitivo-sensorial', seccion: 2, ef: dic('S', 'N'),
    nota: 'Evita estereotipos de «práctico vs. soñador» y mide si la atención se ancla en propiedades tangibles inmediatas o en trayectorias y posibilidades implícitas.',
    texto: 'Cuando analizas un problema real o escuchas a alguien contar una situación compleja, ¿en qué se apoya tu mente de forma automática para entender lo que está pasando?',
    op: [
      'En los hechos físicos concretos, las condiciones materiales presentes, los detalles observables y lo que se puede comprobar directamente aquí y ahora.',
      'Prefiero partir de ejemplos tangibles y realidades palpables antes de sacar conclusiones; las especulaciones sin base material me parecen poco fiables.',
      'En lo que la situación implica a futuro, las tendencias ocultas, las posibilidades no evidentes o el significado de fondo más allá de los detalles visibles.',
      'Capto rápido patrones generales, alternativas o hacia dónde apunta algo, aunque a veces pase por alto detalles físicos o condiciones concretas del entorno.',
      'Ninguna de las anteriores describe claramente cómo proceso la información.'] },
  { tema: 'logico-etico', seccion: 2, ef: dic('T', 'F'),
    nota: 'Evita confundir Ética Constructivista (que puede sonar seca y directa) con Lógica, o Lógica Emotivista (que puede verse expresiva) con Ética.',
    texto: 'Frente a una decisión difícil que involucra tanto reglas de funcionamiento como personas afectadas, ¿qué criterio tiene la última palabra en tu evaluación interna?',
    op: [
      'La coherencia objetiva, los hechos comprobables o la eficiencia del mecanismo; incluso si el trato es seco, lo prioritario es que el criterio técnico o causal sea válido.',
      'Tiendo a ordenar primero cómo funciona el asunto de forma impersonal y objetiva, aunque después busque suavizar el trato o cuidar la forma.',
      'El impacto en los vínculos, la lealtad, el clima humano o el significado moral; una solución «eficiente» que ignora cómo afecta a las personas pierde validez.',
      'Aunque use argumentos objetivos o tono serio para explicar mi punto, en el fondo evalúo la situación según las intenciones, el trato y la calidad de la relación.',
      'Ninguna de las anteriores refleja cuál es mi criterio de fondo.'] },
  { tema: 'emotivista-constructivista', seccion: 2, ef: rasgo('emotivista_constructivista', 'Emotivista', 'Constructivista'),
    nota: 'Separa a LIE e IEE (Emotivistas: lógica inerte, ética de contacto) de ILE, EIE e ILI (Constructivistas: ética inerte, lógica de contacto).',
    texto: 'Cuando hay un desacuerdo intenso en una conversación, ¿qué parte te cuesta más soltar o reconstruir y qué parte manejas con mayor soltura?',
    op: [
      'Puedo cambiar de tono emocional o suavizar el ambiente rápido para seguir adelante, pero si desmontan o atacan mis criterios y argumentos lógicos, me duele o me cuesta mucho soltarlo.',
      'Me adapto con facilidad al clima emocional de la interacción, aunque tardo en construir mis posturas lógicas y no me gusta improvisarlas bajo presión.',
      'Reconstruir o debatir argumentos lógicos me resulta ligero y no temo cambiar de idea técnica, pero un roce afectivo o un tono hiriente me deja enganchado por dentro y tardo en cambiar de estado.',
      'Entro a una conversación con un estado emocional bastante estable que no cambia fácil según el entorno, mientras que en el plano lógico debato y ajusto ideas con soltura.',
      'Ninguna de las anteriores describe cómo reacciono en un desacuerdo.'] },
  { tema: 'positivista-negativista', seccion: 2, ef: rasgo('positivista_negativista', 'Positivista', 'Negativista'),
    nota: 'No mide optimismo ni pesimismo emocional, sino si la mente procesa primero lo que está presente y converge (Positivista) o lo que falta, falla o es inverso (Negativista).',
    texto: 'Cuando evalúas una propuesta nueva, un plan o a una persona que acabas de conocer, ¿qué registra tu mente primero de forma involuntaria?',
    op: [
      'Lo que sí está presente, las similitudes con lo que funciona y cómo pulir o aprovechar lo que ya existe para llegar a una solución válida.',
      'Suelo partir de una base abierta o afirmativa, con preguntas como «qué aporta esto» o «en qué se parece», y solo después paso a filtrar fallos si hay motivos claros.',
      'Lo que falta, lo que no encaja, los riesgos o el lado inverso que no se está considerando; suelo definir qué es algo descartando primero lo que no es.',
      'Incluso cuando algo parece ir muy bien, noto enseguida los puntos débiles o las posibles pérdidas y prefiero mantener cierta cautela inicial antes de validarlo.',
      'Ninguna de las anteriores refleja cómo evalúo propuestas o personas.'] },
  { tema: 'proceso-resultado', seccion: 2, ef: rasgo('proceso_resultado', 'Proceso', 'Resultado'),
    nota: 'Mide si la atención se centra en el evento en curso y sus etapas (Proceso) o en el actor, el hito y el producto final (Resultado).',
    texto: 'Al involucrarte en una tarea o proyecto que te importa, ¿qué forma de avanzar te resulta más natural?',
    op: [
      'Me sumerjo en el desarrollo continuo paso a paso; me importa cómo va evolucionando el proceso por dentro y prefiero ir refinando sobre la marcha sin apurar el cierre.',
      'Suelo describir y pensar las cosas desde lo que está ocurriendo en el trayecto y sus matices intermedios más que desde la meta final aislada.',
      'Me enfoco en el objetivo concreto y el producto terminado, en «quién hizo qué y qué resultado dio»; prefiero cerrar hitos rápidos para evaluar el impacto y pasar al siguiente ciclo.',
      'Tiendo a ir directo al desenlace o a las conclusiones prácticas primero, y solo reviso los detalles intermedios si hace falta corregir el resultado.',
      'Ninguna de las anteriores describe cómo avanzo en un proyecto.'] },

  { tema: 'dim-Fi', seccion: 3,
    ef: dim({ ego: L('ESI EII SEE IEE'), id: L('SEI IEI ESE EIE'), uno: L('ILE SLE LIE LSE'), dos: L('LII LSI ILI SLI') }),
    nota: 'Neutraliza el sesgo de apego evitativo o desconfiado. Un Fi fuerte que se protege sigue teniendo alta resolución de matices y distancias, mientras que un Fi 1D pierde la brújula o traslada el problema a hechos lógicos ante señales ambiguas.',
    texto: 'Alguien cercano dice apreciarte, pero sus actos recientes son fríos o contradictorios con sus palabras. Más allá de si te duele, te cierras o te pones a la defensiva, ¿cómo se reordena tu lectura interna de la situación?',
    op: [
      'Aunque marque distancia para protegerme, capto enseguida los matices del vínculo: recalibro qué nivel de cercanía corresponde ahora sin verlo en blanco y negro y distingo qué parte de su trato es genuina y qué parte no.',
      'Evalúo si sus actos cruzaron una línea clara de respeto, lealtad o trato correcto; si cumple con esos códigos básicos mantengo el vínculo por principio, y si los rompe aplico una regla firme de distancia.',
      'Si rompe con lo que ya viví antes me descoloca o me cuesta leer qué siente realmente: tiendo a deducirlo como una cadena lógica de causa y efecto, del tipo «si hizo X, entonces Y», o necesito que me aclaren de frente en qué punto estamos para recuperar certeza.',
      'Ninguna de las anteriores describe cómo proceso una señal ambigua en un vínculo.'] },
  { tema: 'dim-Ti', seccion: 3,
    ef: dim({ ego: L('LII LSI ILE SLE'), id: L('ILI SLI LIE LSE'), uno: L('IEE SEE ESE EIE'), dos: L('EII ESI SEI IEI') }),
    nota: 'Separa LIE (Ti 3D Id) e ILE (Ti 3D Ego) de IEE y SEE (Ti 1D PoLR) y EIE/ESE (Ti 1D Sugestiva), midiendo si la persona modifica sistemas con autonomía o depende de marcos establecidos o criterios personales.',
    texto: 'Te toca resolver un problema usando un reglamento o sistema técnico que tiene vacíos y contradicciones internas, y nadie te da una pauta oficial de cómo aplicarlo. ¿Qué ocurre en tu cabeza?',
    op: [
      'Detecto rápido dónde falla la coherencia interna y rearmo o adapto las reglas sobre la marcha para que el esquema funcione con consistencia en ese caso concreto, sin sentir inseguridad por salirme del manual.',
      'Busco primero cómo se aplica normalmente ese tipo de regla o qué estándar aceptado existe; si el manual no lo contempla, dudo de si mi solución es formalmente correcta hasta validarla contra una norma clara.',
      'Los esquemas impersonales cerrados me resultan artificiales o desgastantes: siento que «cada quien tiene su lógica», así que o me apoyo en lo que ya me funcionó por experiencia personal o agradezco que alguien me dé una estructura clara en la cual sostenerme.',
      'Ninguna de las anteriores refleja cómo manejo un sistema lógico con vacíos.'] },
  { tema: 'dim-Te', seccion: 3,
    ef: dim({ ego: L('LIE LSE ILI SLI'), id: L('ILE SLE LII LSI'), uno: L('SEI IEI ESI EII'), dos: L('ESE EIE SEE IEE') }),
    nota: 'Evita confundir Te Movilizadora (IEE, SEE) o Te Rol (EIE, ESE) con Te Ego (LIE, LSE, ILI, SLI). Mide si la persona optimiza y recorta pasos sobrantes por criterio propio o se aferra a procedimientos estándar o pide instrucciones.',
    texto: 'Estás en una tarea práctica y notas que el procedimiento habitual tiene pasos lentos o inútiles para las condiciones reales de ese momento. ¿Cómo decides qué hacer?',
    op: [
      'Recorto o modifico el método de inmediato según lo que exige el caso concreto: si una secuencia tiene eslabones sobrantes que no aportan resultado, los elimino sin dudar.',
      'Aunque me active resolver cosas prácticas, prefiero respetar el procedimiento probado o el estándar aceptado, el «así es como se hace bien»; inventar un método nuevo desde cero sin referencia me genera duda.',
      'Si la situación práctica se sale de lo que ya conozco por experiencia, me cuesta calibrar qué es lo más eficiente por mi cuenta: o me bloqueo buscando «cómo se supone que se hace», o agradezco que alguien práctico me oriente paso a paso.',
      'Ninguna de las anteriores describe cómo actúo frente a un procedimiento práctico.'] },
  { tema: 'dim-Fe', seccion: 3,
    ef: dim({ ego: L('ESE EIE SEI IEI'), id: L('SEE IEE ESI EII'), uno: L('ILI SLI LII LSI'), dos: L('LIE LSE ILE SLE') }),
    nota: 'No mide «extraversión» ni «ser expresivo». Mide si la persona modula el clima emocional con matices situacionales (3D/4D), usa guiones sociales aprendidos (2D), o queda en estupor o sobrecarga ante demandas emocionales inéditas (1D).',
    texto: 'Alguien rompe a llorar o descarga una frustración intensa frente a ti por algo que no tiene una solución práctica inmediata; solo está descargando lo que siente. ¿Qué ocurre por dentro en ese instante?',
    op: [
      'Sintonizo rápido con la temperatura emocional del momento y modulo mi tono, ritmo o respuesta con naturalidad para contener, acompañar o redirigir ese estado según lo que pide la situación.',
      'Reviso mentalmente cuál es la respuesta socialmente adecuada en ese caso, como animar, dar palabras correctas de apoyo o mantener la compostura, pero me cuesta improvisar matices emocionales si el guion habitual no funciona.',
      'Suelo quedar en blanco o tenso preguntándome «¿y qué se supone que debo responder o hacer aquí?»; si no hay algo concreto que resolver, la demanda emocional sostenida me satura o me deja sin saber cómo reaccionar.',
      'Ninguna de las anteriores refleja cómo reacciono ante una descarga emocional así.'] },
  { tema: 'dim-Si', seccion: 3,
    ef: dim({ ego: L('SEI SLI ESE LSE'), id: L('ESI LSI SEE SLE'), uno: L('LIE EIE ILE IEE'), dos: L('ILI IEI LII EII') }),
    nota: 'Evita el error de «se me olvida comer» (que mezcla 1D PoLR con 1D Sugestiva y 2D). Mide si el bienestar físico se ajusta con flexibilidad situacional (3D/4D), bajo estándares rígidos de «vida sana» o estética (2D), o con oscilación extrema e idiosincrásica (1D).',
    texto: 'Cambias de entorno, por ejemplo con un viaje largo, una mudanza o una semana con horarios y comida totalmente distintos a los tuyos, y tu cuerpo empieza a acusar el desajuste. ¿Cómo lo gestionas?',
    op: [
      'Reajusto con soltura y sin esfuerzo qué necesito en ese contexto concreto, ya sea qué comer, cómo descansar o cómo acomodar el espacio, para recuperar equilibrio físico y comodidad al momento.',
      'Intento aplicar reglas o hábitos aprendidos de cuidado y orden, como «hay que dormir X horas, comer balanceado, mantener esto limpio»; cuando el entorno impide cumplir el estándar, me cuesta adaptarme con fluidez.',
      'Oscilo entre descuidar por completo mis señales físicas hasta saturarme o seguir manías muy personales y rígidas sobre lo que tolero o rechazo, sin un punto medio estable de qué es «lo normal».',
      'Ninguna de las anteriores describe cómo manejo los desajustes físicos en un entorno cambiante.'] },
  { tema: 'dim-Ne', seccion: 3,
    ef: dim({ ego: L('ILE IEE LII EII'), id: L('LIE EIE ILI IEI'), uno: L('ESI LSI SEI SLI'), dos: L('SEE SLE ESE LSE') }),
    nota: 'Separa Ne PoLR (ESI, LSI) y Ne Sugestiva (SEI, SLI) de Ne 2D y Ne Ego (ILE, IEE, LII, EII), evitando confundir ansiedad clínica con falta de mapa situacional en Ne.',
    texto: 'Un plan en el que confiabas se cierra de golpe y las salidas conocidas no aplican: no hay precedentes claros de cómo resolverlo. ¿Qué hace tu mente frente a esa incertidumbre?',
    op: [
      'Se abre de forma natural a generar ángulos nuevos, reinterpretar el potencial de la situación y cambiar de dirección en cualquier momento sin sentir que el suelo desaparece.',
      'Busco definiciones claras, opciones ya probadas o la intención concreta de lo que ocurre, con preguntas como «qué significa esto exactamente»; si todo queda ambiguo y sin sentido definido, me incomoda hasta encontrar una explicación estándar.',
      'La falta de precedentes me genera rechazo o bloqueo: desconfío de escenarios hipotéticos sin base tangible y o prefiero no especular, con un «cuando pase veré», o agradezco que alguien más me muestre perspectivas nuevas que yo solo no veo.',
      'Ninguna de las anteriores refleja cómo reacciono cuando se cierran las salidas conocidas.'] },

  { tema: 'ayuda-puntos-debiles', seccion: 4, ef: [null, null, null, null], neutra: true,
    nota: 'PENDIENTE DE MOTOR: funciona como control de consistencia para las divisiones especiales (bandera superIdReceptive). Si marca A o C valida las preguntas de PoLR ↔ Sugestiva; si marca B, el motor no debe penalizar demasiado rápido por respuestas defensivas en la Sugestiva. De momento no puntúa.',
    texto: 'Piensa en esos ámbitos de la vida donde sabes que no eres naturalmente hábil. Cuando alguien cercano interviene con consejos directos, correcciones o haciéndose cargo de esa parte por ti, ¿qué diferencia a lo que agradeces de lo que te irrita?',
    op: [
      'Hay un terreno donde agradezco de verdad que alguien tome las riendas, me guíe o incluso me corrija con franqueza, y lo siento como un alivio y una muestra de cuidado; en otro ámbito distinto, las exigencias o consejos insistentes me generan fastidio, sensación de incompetencia o ganas de cumplir rápido para que me dejen en paz.',
      'En general, cuando alguien me corrige o quiere resolver algo que me cuesta, primero siento recelo o necesidad de demostrar que puedo cumplir con lo esperado por mi cuenta, y solo después evalúo si su ayuda me sirve.',
      'Tiendo a confiar rápido y absorber casi sin filtro las indicaciones de alguien cercano en aquello que me falta, al punto de perder impulso si nadie me orienta o me da tranquilidad en ese terreno.',
      'Ninguna de las anteriores refleja cómo reacciono cuando alguien interviene en mis puntos débiles.'] },
  { tema: 'reconocimiento-externo', seccion: 4, ef: [null, null, null], neutra: true,
    nota: 'PENDIENTE DE MOTOR: filtro de confirmación para las divisiones especiales. Si marca B (activación de la 6.ª función, Movilizadora), el motor debe exigir al menos 2 confirmaciones de Ego antes de dar por válida una función que coincida con su 6.ª posición (por ejemplo Te en IEE/SEE o Se en LIE/EIE). De momento no puntúa.',
    texto: 'Piensa en un terreno que te entusiasma y en el que sueles esforzarte para demostrar capacidad. Si llevas tiempo trabajando en ello pero no recibes ningún reconocimiento ni señal de aprobación de nadie, y además alguien critica tu desempeño ahí, ¿qué ocurre contigo?',
    op: [
      'Aunque me importe mejorar, mi criterio interno sobre si algo está bien hecho se mantiene firme; sigo adelante por convicción o interés propio sin que la falta de aplauso apague mi motor.',
      'La falta de reconocimiento me desinfla rápido y una crítica en ese punto me pega más de lo que quisiera admitir: cuando alguien valida que lo hago bien me enciendo al máximo, pero si siento indiferencia o desaprobación pierdo impulso.',
      'Depende totalmente de qué tema sea; no tengo un patrón único frente a la falta de reconocimiento.'] },
  { tema: 'democratico-aristocratico', seccion: 4, ef: rasgo('democratico_aristocratico', 'Democrático', 'Aristocrático'),
    nota: 'Separa Alpha/Gamma (Democráticos: evalúan a las personas por cualidades individuales aisladas) de Beta/Delta (Aristocráticos: perciben a las personas a través de su pertenencia a grupos, categorías, círculos o jerarquías). Corte directo para separar LIE (Democrático) de EIE e IEE (Aristocráticos).',
    texto: 'Cuando conoces gente nueva o evalúas el valor de alguien en un entorno social o laboral, ¿qué pesa más en tu percepción automática?',
    op: [
      'Sus cualidades, capacidades o trato individual concreto, sin importarme de qué círculo viene, qué título tiene o a qué grupo pertenece; trato igual al director que al recién llegado si su criterio o trato me convence.',
      'Me fijo primero en lo que cada persona hace o sabe hacer por sí misma; aunque note jerarquías o grupos, no suelo encasillar a alguien por el colectivo al que pertenece.',
      'Capto de inmediato a qué círculo, categoría o nivel pertenece cada quien y cómo se distribuyen los roles o jerarquías del grupo; me resulta natural ubicar a las personas dentro de su contexto colectivo.',
      'Aunque intente ser imparcial, percibo con mucha claridad la afinidad de «los míos» frente a otros grupos, o las diferencias de estatus, escuela y pertenencia al relacionarme.',
      'Ninguna de las anteriores describe cómo percibo a las personas en un entorno nuevo.'] },
  { tema: 'despreocupado-previsor', seccion: 4, ef: rasgo('despreocupado_previsor', 'Despreocupado', 'Previsor'),
    nota: 'No mide «irresponsabilidad vs. precaución». Mide si la mente resuelve cada situación nueva armando un algoritmo local con lo que hay a mano (Carefree) o si intenta encajar el caso nuevo dentro de un gran algoritmo previo y anticipar escenarios (Farsighted). Separa LIE (Carefree) de ILI y LII (Farsighted).',
    texto: 'Te aparece una tarea o problema nuevo que no estaba en tu rutina habitual. ¿Cómo se organiza tu cabeza para resolverlo?',
    op: [
      'Lo resuelvo sobre la marcha como un movimiento local usando lo que tengo a mano aquí y ahora; si mañana cambia el contexto, armaré otra solución distinta sin buscar una regla única para siempre.',
      'Prefiero improvisar una salida práctica para el caso inmediato antes que diseñar un método general que cubra todos los escenarios futuros posibles.',
      'Primero pienso cómo encaja este caso en el panorama general o en mi esquema previo, y trato de ajustar el algoritmo para que sirva a futuro y me evite imprevistos o sobrecargas más adelante.',
      'Me cuesta avanzar si no anticipo antes las consecuencias a mediano plazo o si siento que estoy improvisando parches aislados sin un marco coherente que los ordene.',
      'Ninguna de las anteriores describe cómo abordo una tarea nueva.'] },

  { tema: 'dim-Se', seccion: 5,
    ef: dim({ ego: L('SLE SEE LSI ESI'), id: L('LSE ESE SLI SEI'), uno: L('LII EII ILI IEI'), dos: L('ILE IEE LIE EIE') }),
    nota: 'Separa Se Ego (3D/4D: calibra presión y territorio según el contexto) de Se 2D (Rol/Movilizadora: oscila entre evitar el choque y sobreactuar firmeza rígida) y Se 1D (PoLR/Sugestiva: se bloquea ante la presión directa o agradece que otro marque firmeza).',
    texto: 'Alguien empieza a invadir tu espacio, imponerte condiciones o disputar terreno en una situación donde no hay reglas claras de quién manda. ¿Qué ocurre en tu procesamiento en ese momento?',
    op: [
      'Leo rápido la correlación de fuerzas del momento y calibro cuánta presión aplicar, cuándo ceder terreno y cuándo frenar al otro sin perder compostura ni sobreactuar.',
      'Oscilo entre evitar el roce hasta el límite o responder con firmeza tajante según una idea fija de «cómo hay que hacerse respetar», pero me cuesta graduar la intensidad justa para cada caso.',
      'La presión o confrontación directa me drena o me paraliza rápido: o me cierro por completo para defender mi autonomía sin negociar, o agradezco mucho que alguien de confianza imponga orden y límites por mí.',
      'Ninguna de las anteriores describe cómo proceso una disputa de espacio o autoridad.'] },
  { tema: 'dim-Ni', seccion: 5,
    ef: dim({ ego: L('ILI IEI LIE EIE'), id: L('LII EII ILE IEE'), uno: L('LSE ESE SLE SEE'), dos: L('SLI SEI LSI ESI') }),
    nota: 'Separa Ni Ego (3D/4D: lee tendencias y momento oportuno de forma continua) de Ni 2D (Rol/Movilizadora: usa nociones rígidas de «previsión o puntualidad») y Ni 1D (LSE, ESE PoLR y SLE, SEE Sugestiva: dependencia experiencial del ritmo del tiempo).',
    texto: 'Tienes que decidir si esperar el momento adecuado o actuar ya en un asunto con señales cambiantes y sin plazos definidos. ¿Cómo maneja tu mente el factor tiempo?',
    op: [
      'Percibo casi de forma continua hacia dónde madura la situación y cuándo se abre o se cierra la ventana oportuna, ajustando el ritmo sin ansiedad por no tener fechas fijas.',
      'Me apoyo en reglas aprendidas sobre previsión, puntualidad o lecciones pasadas, del tipo «si pasa X, suele venir Y»; si el ritmo se vuelve muy ambiguo, me cuesta calcular cuándo es el momento justo.',
      'No confiaría en «presentimientos» del futuro sin hechos tangibles: o siento apuro constante por no perder el tren y me agobia la espera incierta, o agradezco que alguien me advierta qué conviene evitar a futuro.',
      'Ninguna de las anteriores refleja cómo evalúo el momento oportuno.'] },
  { tema: 'alegre-serio', seccion: 5, ef: rasgo('alegre_serio', 'Alegre', 'Serio'),
    nota: 'Separa Alpha/Beta (Subjetivistas: Ti + Fe valoradas) de Gamma/Delta (Objetivistas: Te + Fi valoradas). Corta limpio a ILE/EIE de LIE/IEE sin depender de si la persona es «chistosa» o «solemne». Dicotomía de Reinin Merry/Serious.',
    texto: 'Al conversar en grupo o resolver un desacuerdo de fondo, ¿qué tipo de validación pesa más para ti de manera natural?',
    op: [
      'Que compartamos una misma comprensión conceptual y sintonía emocional del momento; me entusiasma alinear definiciones, como «qué entendemos por X», y mover el ánimo común.',
      'Tiendo a explicar primero el marco lógico detrás de lo que digo y valoro que el ambiente sea expresivo o animado, más allá de las reglas formales de cortesía.',
      'Que haya hechos concretos comprobables y respeto por la distancia y el vínculo personal real; prefiero hablar de cosas prácticas y lealtades reales antes que debatir conceptos o animar el clima.',
      'Valoro que cada quien hable claro y directo sobre lo que funciona y dónde está parado en la relación, sin necesidad de generar entusiasmo grupal ni unificar definiciones teóricas.',
      'Ninguna de las anteriores describe qué tipo de sintonía priorizo.'] },
  { tema: 'preguntador-declarador', seccion: 5, ef: rasgo('preguntador_declarador', 'Preguntador', 'Declarador'),
    nota: 'No mide si haces preguntas por educación, sino cómo circula tu pensamiento al comunicarte: buscando diálogo y contraste abierto para afinar ideas (Preguntador) o exponiendo un bloque continuo con postura definida (Declarador). Dicotomía de Reinin Asking/Declaring. ATENCIÓN: la nota original dice que ILI es Preguntador, pero las listas de tipos lo dan como Declarador; el importador usa las listas.',
    texto: 'Cuando estás explicando una idea importante o tratando de aclarar un tema con alguien, ¿cómo fluye naturalmente tu forma de conversar?',
    op: [
      'Necesito el rebote constante: lanzo preguntas, tanteo qué piensa el otro, cambio el ángulo con sus respuestas y construyo la idea en formato de ida y vuelta.',
      'Aunque tenga una idea formada, suelo abrir espacio para contrastar y verificar cómo lo ve el interlocutor antes de dar el tema por cerrado.',
      'Suelo desarrollar mi punto de corrido como un bloque completo: prefiero exponer la idea entera sin que me interrumpan a mitad, y solo después escuchar otra postura igual de completa.',
      'Tiendo a afirmar lo que pienso de manera directa y continua; las conversaciones llenas de interrupciones o preguntas sueltas sin concluir me cortan el hilo.',
      'Ninguna de las anteriores describe mi ritmo al conversar.'] },
  { tema: 'tactico-estrategico', seccion: 5, ef: rasgo('tactico_estrategico', 'Estratégico', 'Táctico'),
    nota: 'Mide si la atención se fija con claridad en la meta final por encima del camino concreto (Estratégico) o en los pasos y maniobras inmediatas ajustando el destino según el terreno (Táctico). Ayuda a separar LIE (Estratégico) de ILE, ILI e IEE (Tácticos).',
    texto: 'Al proyectar un trabajo largo o un cambio de vida importante, ¿qué parte tienes nítida en la cabeza y qué parte dejas más flexible?',
    op: [
      'Tengo clarísimo el objetivo final y hacia dónde quiero llegar; los pasos intermedios los puedo cambiar, delegar o improvisar con tal de alcanzar ese punto.',
      'Suelo partir de la meta o imagen final y luego busco qué ruta me acerca más rápido a ella, aunque no tenga todos los detalles del camino resueltos.',
      'Tengo mucha claridad en los pasos inmediatos, el método y lo que toca hacer hoy para avanzar bien; la meta final a muy largo plazo puede ir ajustándose según lo que dé el terreno.',
      'Prefiero asegurar primero cada maniobra o etapa cercana antes de comprometerme con una visión lejana rígida.',
      'Ninguna de las anteriores refleja cómo organizo metas y pasos.'] },
];

// ------------------------------------------------------------------ redacción accesible (Gemini Notebook, versión 2)
// El texto visible (enunciado y opciones) se lee de docs/fuentes-gemini/generales-accesibles.json; los efectos (pesos) no cambian.
const ACCESIBLES = JSON.parse(readFileSync(new URL('../docs/fuentes-gemini/generales-accesibles.json', import.meta.url), 'utf8'));
Q.forEach((q, i) => {
  const v = ACCESIBLES[String(i + 1)];
  if (!v) throw new Error(`Falta la versión accesible de G${i + 1}`);
  if (v.opciones.length !== q.op.length) throw new Error(`G${i + 1}: ${v.opciones.length} opciones en la versión accesible y ${q.op.length} en el banco`);
  const sinMarcas = (t) => t.replace(/\*/g, ''); // la web no interpreta Markdown: sin asteriscos
  q.texto = sinMarcas(v.enunciado);
  q.op = v.opciones.map(sinMarcas);
});

// ------------------------------------------------------------------ rasgos de Reinin nuevos (listas del director) → tipos.json
const RASGOS_NUEVOS = {
  cedentista_obstinado: ['Cedentista', L('ILE SEI SLE IEI LIE ESI LSE EII'), 'Obstinado'],
  democratico_aristocratico: ['Democrático', L('ILE SEI ESE LII SEE ILI LIE ESI'), 'Aristocrático'],
  despreocupado_previsor: ['Despreocupado', L('ILE SEI EIE LSI LIE ESI IEE SLI'), 'Previsor'],
  alegre_serio: ['Alegre', L('ILE SEI ESE LII EIE LSI SLE IEI'), 'Serio'],
  preguntador_declarador: ['Preguntador', L('ILE LII EIE IEI SEE ESI LSE SLI'), 'Declarador'],
  tactico_estrategico: ['Estratégico', L('SEI LII EIE SLE SEE LIE EII SLI'), 'Táctico'],
};

// ------------------------------------------------------------------ construcción
// G17 y G18 (Super-Ego/Super-Id y Movilizadora/Base) no puntuaban y solo añadían ruido: se retiran del flujo.
// Conservan su texto en el arreglo Q (y en generales-accesibles.json) por trazabilidad; los ids de las demás NO se renumeran.
export const OMITIDAS = new Set([17, 18]);
const RUTA_MBTI = new URL('../docs/fuentes-gemini/mbti-tabla.md', import.meta.url);
/** La pregunta MBTI (la última de las generales) solo existe si el director aportó la tabla de correspondencias. */
function generalMbti(ordenSiguiente) {
  if (!existsSync(RUTA_MBTI)) return null;
  const codigos = JSON.parse(readFileSync(RUTA_TIPOS, 'utf8')).tipos.map((t) => t.codigo);
  const { tabla, errores } = leerTabla(readFileSync(RUTA_MBTI, 'utf8'), codigos);
  if (errores.length) throw new Error(`docs/fuentes-gemini/mbti-tabla.md:\n  ${errores.join('\n  ')}`);
  return preguntaMbti(tabla, { orden: ordenSiguiente });
}
export function construirGenerales() {
  const base = construirGeneralesBase();
  const mbti = generalMbti(base.length + 1);
  return mbti ? [...base, mbti] : base;
}
function construirGeneralesBase() {
  return Q.map((q, i) => ({ q, i })).filter(({ i }) => !OMITIDAS.has(i + 1)).map(({ q, i }, k) => ({
    id: `G${String(i + 1).padStart(2, '0')}`,
    parte: 'general',
    orden: k + 1,
    seccion: q.seccion,
    tema: q.tema,
    tipo: 'choice',
    texto: q.texto,
    // Las 23 generales ya NO llevan «Ninguna de las anteriores»: quien las contestaba todas así no dejaba evidencia y el resultado
    // salía arbitrario. El texto de la opción neutra se conserva en el arreglo Q por trazabilidad, pero no entra al banco.
    opciones: q.op.map((texto, j) => ({ texto, ef: q.ef[j] })).filter((o) => o.ef).map((o) => ({ texto: o.texto, efectos: o.ef })),
    nota: q.nota,
  }));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const simular = process.argv.includes('--simular');
  const banco = JSON.parse(readFileSync(RUTA, 'utf8'));
  const nuevas = construirGenerales();
  const resto = banco.preguntas.filter((q) => q.parte !== 'general');
  banco.preguntas = [...nuevas, ...resto];
  const textoTipos = readFileSync(RUTA_TIPOS, 'utf8');
  const datos = JSON.parse(textoTipos);
  for (const [nombre, [a, lista, b]] of Object.entries(RASGOS_NUEVOS)) {
    for (const t of datos.tipos) t.rasgos[nombre] = lista.includes(t.codigo) ? a : b;
  }
  const lineas = textoTipos.split('\n').map((l) => { // tipos.json va una línea por tipo: se conserva ese formato
    const c = l.match(/"codigo":\s*"([A-Z]{3})"/);
    if (!c || !l.trim().startsWith('{')) return l;
    const t = datos.tipos.find((x) => x.codigo === c[1]);
    const coma = l.trimEnd().endsWith(',') ? ',' : '';
    return '    { ' + Object.entries(t).map(([k, x]) => `"${k}": ${JSON.stringify(x)}`).join(', ') + ' }' + coma;
  });
  console.log(`${nuevas.length} generales + ${resto.length} del resto = ${banco.preguntas.length} preguntas; ${Object.keys(RASGOS_NUEVOS).length} rasgos nuevos en tipos.json`);
  if (!simular) {
    writeFileSync(RUTA, JSON.stringify(banco) + '\n');
    writeFileSync(RUTA_TIPOS, lineas.join('\n'));
    console.log('data/preguntas.json y data/tipos.json actualizados.');
  }
}
