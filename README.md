# Test adaptativo de Sociónica (16 sociotipos · 32 subtipos)

Web estática (HTML + CSS + JavaScript moderno, **sin build ni backend**). Todo se calcula en el navegador.

**Estado:** motor, modelo e interfaz listos. `data/preguntas.json` contiene el **banco real completo**: 23 preguntas generales (Parte 1, orden fijo; G17 y G18 se retiraron del flujo) y 16 módulos especiales de 22 preguntas (352), aportados por el director con Gemini Notebook. Los módulos se importan con `npm run modulos` desde `docs/fuentes-gemini/modulos-20/`. El resultado aún necesita calibración con respuestas de personas reales.

## Cómo funciona: dos tests en uno

| Parte | Preguntas | Qué hace |
|---|---|---|
| **1. General** | 20 | Embudo adaptativo: deja probabilidades para los 16 sociotipos. |
| **2. Prueba de contraste** | 15 | La **división del sociotipo más probable**: tesis y antítesis de su estructura. Suma y resta probabilidad a **todos** los tipos (con más peso que la Parte 1) y afina el subtipo. Puede dar la vuelta al resultado. |
| **3. Segunda comprobación** | 15 | Solo si hace falta (ver abajo): la división de otro sociotipo. |

La persona responde **46** en el recorrido normal (24 generales —23 de dicotomías y la pista MBTI— + 22 del módulo de su tipo) y **64 como máximo** (casos extremos: 24 + 8 de sondeo + 22 + 8 de Parte 3 + 2 de desempate). **El algoritmo decide el recorrido:** tras la 4.ª o la 8.ª pregunta de un módulo puede pasar al de otro sociotipo que se parezca más a la persona (hasta 16 preguntas de sondeo en total; si las respuestas vuelven a un módulo ya visitado, se retoma sin repetir preguntas) y, al completar el módulo, confirma, da la vuelta o duda:

- **Confirmado → termina en 46.** El tipo probado sigue líder con probabilidad ≥ `umbralConfianza`, ventaja ≥ `margenMinimo` y pocas contradicciones.
- **Vuelta → Parte 3.** El líder ya no es el tipo probado (la prueba apunta a otro, p. ej. de LII a ILI): se hace la división del nuevo líder, que contiene la antítesis del anterior.
- **Duda → Parte 3.** El líder sigue siendo el probado pero sin ventaja clara: se hace la división del otro tipo más probable.

Cada uno de los **16 módulos** (22 preguntas por sociotipo, 352 en total, en este orden: ventana de 8 (3 del par de Negocios, 3 cuasi-idénticas y 2 que separan al tipo de los dos que más se le parecen por función Movilizadora), que se sirve en el orden P07, P01, P04, P08, P02, P05, P03, P06 para que las tres familias de rivales aparezcan en las 4 primeras (los ids conservan el número de la fuente), subtipo ×5, 1 de Negocios, 1 cuasi-idéntica, espejo ×3 y pariente ×4) pone a prueba la estructura de su tipo, resuelve su subtipo y ya lleva incluido su propio desempate contra los tipos más parecidos. Como sus preguntas también puntúan a otros sociotipos (son antítesis), un módulo aporta evidencia indirecta sobre los demás. Durante la Parte 2 la web **no nombra el sociotipo** probado, para no sesgar; solo aparece en el resultado.

**Resultado:** variante principal `<TIPO>-<función>` (p. ej. `ESI-Fi`) **acompañada siempre de su notación Jung** (`ISFj`; se deriva del modelo y se puede sobrescribir con un campo `jung` en `data/tipos.json`). Incluye el recorrido («Cómo llegamos aquí»: qué marcaba la Parte 1, qué probó la Parte 2, si el resultado se mantuvo o cambió), el ranking de las **32 variantes** (`P(tipo)·P(subtipo|tipo)`), el desglose del Modelo A y una **carta compartible** (PNG) con los tres personajes del tipo.

El subtipo se reparte entre las dos partes: la Parte 1 da una pista (vector de elementos IME) y la división del tipo probado la afina con preguntas que miden Base frente a Creativa (`minimoSubtipoEspecial` por división). Un **candado anti-espejo** comprueba al cerrar que, si domina el subtipo creativo, la dicotomía Racional/Irracional respalde al tipo y no a su espejo (ESI↔SEE, ILE↔LII…).

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html`, `css/`, `js/app.js` | La web (portada, test, pantalla entre partes, resultado). Mobile-first, claro/oscuro. |
| `js/engine.js` | Motor adaptativo (partes, puntuación, enrutamiento, subtipo, anti-espejo). Sin DOM. |
| `js/model.js` | Modelo A derivado de (base, creativa): posiciones, dimensión, anillo, dicotomías, notación Jung, tipo espejo. |
| `js/schema.js` | Validador del banco de preguntas. |
| `js/avatars.js`, `js/share.js` | Personajes y tarjeta/texto compartible. |
| `data/tipos.json` | Los 16 sociotipos (base, creativa, quadra, apodo, descripcionBase y descripcionCreativa = {nombre, esencia, sello, fortalezas}, rasgos). |
| `data/config.json` | Todos los parámetros del algoritmo. |
| `data/preguntas.json` | Banco de preguntas (generales reales + divisiones especiales de relleno). |
| `assets/avatars/` | 48 WebP de 456×480: `ILE-1.webp`, `ILE-2.webp`, `ILE-3.webp`… (tres personajes por sociotipo). |
| `assets/fuentes/` | Ilustraciones originales de @binkybee_art (no se publican): `tipos/<TIPO>.jpg` (fuente actual) y `hojas/` (versión anterior por quadra). |
| `css/quadras.css` | Paleta de las 4 quadras, muestreada del propio arte. |
| `maquetas/` | Tres direcciones de diseño exploradas (Teatro, Tablero, Carta). Se retiran antes de publicar. |
| `tests/`, `tools/` | Pruebas, validador, simulador y utilidades. |

## Uso

```bash
npm start            # servidor en http://localhost:8080 (127.0.0.1); añade ?debug para ver el estado del motor
npm test             # pruebas del motor, el modelo, el banco y la web
npm run validar      # valida data/preguntas.json
npm run fuzz          # 3000 partidas con respondientes de todo tipo: comprueba invariantes del motor y la recarga
npm run simular      # simula respondientes (46–64 preguntas, recorridos, calibración del Softmax)
npm run calibrar     # respondientes realistas y barrido de parámetros (ver «Módulos de 20 y corte temprano»)
npm run modulos      # importa los 16 módulos de 20 desde docs/fuentes-gemini/modulos-20/
npm run placeholder  # regenera SOLO las preguntas de relleno ("relleno": true) y conserva las reales
npm run bustos       # recalcula el encuadre del busto de portada de los 48 avatares (assets/avatars/bustos.json); ajustes manuales por imagen en tools/bustos-ajustes.json
npm run demo         # servidor local con las maquetas incluidas
npm run avatares     # vuelve a recortar los 48 personajes de assets/fuentes/ (requiere ffmpeg)
```

No abras `index.html` con doble clic: el navegador bloquea la carga de los JSON; usa un servidor.

## Formato de `data/preguntas.json`

```json
{ "preguntas": [ { "...": "..." }, { "...": "..." } ] }
```

| Campo | Obligatorio | Significado |
|---|---|---|
| `id` | sí | Único. |
| `parte` | sí | `"general"` (Parte 1) o `"especial"` (divisiones de la Parte 2 y 3). |
| `paraTipo` | si es `especial` | Código del sociotipo de cuya división forma parte (`"ESI"`). Solo se usa para decidir en qué división entra: **no limita los efectos**. |
| `tipo` | sí | `"likert"` (1-5) o `"choice"` (2-4 opciones). |
| `texto` | sí | Enunciado. |
| `tema` | no | Etiqueta para no repetir el mismo tema seguido. |
| `peso` | no | Multiplicador (1 por defecto). |

**Likert** lleva `efectos`; **choice** lleva `opciones: [{ texto, efectos }]`. Los textos de estos ejemplos son marcadores:

```json
{ "id": "G01", "parte": "general", "tipo": "likert", "tema": "…", "texto": "…",
  "efectos": { "ime": { "Ne": 1 }, "dic": { "N": 0.5 } } }

{ "id": "ESI-03", "parte": "especial", "paraTipo": "ESI", "tipo": "choice", "texto": "…",
  "opciones": [
    { "texto": "…", "efectos": { "tipos": { "ESI": 2, "SEE": -1 } } },
    { "texto": "…", "efectos": { "tipos": { "SEE": 2, "ESI": -1 }, "ime": { "Se": 1 } } } ] }
```

### Campos opcionales de pregunta
| Campo | Uso |
|---|---|
| `orden` | Solo en `general`: entero ≥ 1 único. Si existe, la Parte 1 sirve las preguntas por ese orden (sin adaptación); las que no lo llevan siguen el selector adaptativo. |
| `seccion` | Agrupación editorial (no afecta al motor). |
| `relleno` | `true` en preguntas de prueba: la web ignora su texto y muestra «Pregunta N» / «Opción A…». |
| `nota` | Base teórica o comentario del autor; no se muestra al usuario. |

### Posiciones del Modelo A (5–8)
Rol y Vulnerable son los «hermanos» (N↔S, T↔F) de Base y Creativa con la misma actitud; el anillo vital repite esos cuatro con la actitud opuesta: **Sugestiva = ¬Rol, Movilizadora = ¬Vulnerable, Ignorante = ¬Base, Demostrativa = ¬Creativa** (ILE: Ne Ti Se Fi · Si Fe Ni Te). Así, la Sugestiva y la Movilizadora de un tipo son la Base y la Creativa de su dual. Las listas del director coinciden con esta derivación (tests en `tests/engine.test.mjs`).

### Claves de `efectos`

| Clave | Forma | Qué hace |
|---|---|---|
| `tipos` | `{"ESI": 2, "SEE": -1}` | Suma/resta puntos a sociotipos concretos. En las especiales es donde viven la **tesis** y la **antítesis**. |
| `ime` | `{"Fi": 1}` | Puntúa un elemento. Alimenta el vector IME (subtipo) y reparte puntos por la posición que ocupa en cada tipo (`pesosPosicion`). |
| `dic` | `{"J": 1}` | Dicotomía `E/I N/S T/F J/P` (T lógico, F ético, J racional, P irracional). |
| `quadra` | `{"Gamma": 1}` | Suma a la quadra y resta ⅓ a las demás. |
| `temperamento` | `{"IJ": 1}` | Igual, con `EJ EP IJ IP`. |
| `rasgo` | `{"estatico_dinamico:Estático": 1}` | Dicotomías de Reinin u otras. **Solo puntúa si el tipo define ese rasgo en `tipos.json`.** |
| `nivel` | `[{elemento, nivel, actitud?, peso?}]` | **Dimensionalidad.** `nivel`: 1 = experiencia (1D), 2 = normas (2D), 3 = situación (3D/4D). `actitud` opcional: `rechazo` (PoLR) o `alivio` (Sugestiva). |
| `subtipo` | `{"lean": 1}` | Solo en divisiones: positivo → Creativa, negativo → Base. |

**Puntuación de `nivel`** (según el nivel que el tipo tiene en ese elemento): exacta `+w`; mismo nivel con la actitud de otra posición `+0,4·w`; adyacentes `0`; **contradicción severa (1D vs 3D+) `−2,5·w`** y suma una contradicción al tipo. En las divisiones, además, las respuestas pesan `pesoEspecial` veces más y lo que contradice al tipo probado se amplifica ×2,5.

### Guía de redacción

- **Tesis y antítesis:** cada pregunta de una división debe separar a su tipo de aquellos con los que más se confunde (`tipos` con pesos positivos y negativos). El validador avisa si más de la mitad de una división solo puntúa a su propio tipo.
- **Subtipo:** al menos `minimoSubtipoEspecial` preguntas por división deben medir Base frente a Creativa (efecto `ime` sobre sus dos funciones, o `subtipo`).
- **No** preguntes «¿qué tan bueno eres en X?»: una función 1D acumula experiencia y se sobreestima. Mide el nivel con situaciones inéditas, complejidad creciente o ruptura de reglas, y crúzalo con la reacción (`actitud`).

### Cobertura mínima y recomendada

`general` ≥ 20 (mejor ≥ 40) y, **por cada uno de los 16 sociotipos**, `especial` ≥ 15 (mejor ≥ 18, para que la división se adapte en vez de repetirse). El validador marca **error** por debajo del mínimo y **aviso** por debajo de lo recomendado.

## Sustituir el banco

1. Añade las preguntas reales a `data/preguntas.json` (sin `"relleno": true`). `npm run placeholder` rellena solo las divisiones que aún no tienen 15 reales y nunca toca las reales; cuando no quede ninguna de relleno, el aviso de versión de prueba desaparece.
2. `npm run validar`: corrige errores y revisa avisos.
3. `npm test` y `npm run simular` (calibra `temperatura`, `pesoEspecial` y los umbrales en `config.json`; hoy solo están ajustados con respondientes sintéticos).
4. Los progresos guardados de otro banco se descartan solos (huella del banco).

## Importar una división especial (formato Gemini Notebook)
Cada división (15 preguntas de un sociotipo) se guarda tal cual en `docs/fuentes-gemini/<quadra>-<TIPO>.md` y se importa con:

```bash
npm run importar -- docs/fuentes-gemini/alpha-LII.md [más archivos] [--dry]
```

El importador entiende la «Plantilla Maestra» (cabecera `### Módulo Especial: LII`, bloques, `**P5 — título**`, enunciado en cursiva, opciones `* **A)** …`, y `> *Mapeo:* \`A (+2.0 LII, -1.0 ILE)\``). Genera `E-<TIPO>-01…15` con `orden` 1–15 (se sirven siempre en ese orden), copia los textos literales (quita citas `[n]`, la etiqueta interna final, el énfasis `*…*`, **los paréntesis con jerga entre comillas de código** como «(`Fe` Rol)» o «(`LSE-Te: Administrador`)» —delatarían qué mide cada opción— las comillas de código sueltas y, en los enunciados, la cláusula «Ambos … comparten Fe y Ni en el Ego, pero» cuando nombra jerga; el original sigue en `docs/fuentes-gemini/`), traduce los pesos al efecto `tipos` y las fichas `LII-Ti` / `LII-Ne` a sesgo de subtipo (Base = negativo, Creativa = positivo; si nombra a otro tipo, `subtipo.porTipo`). Sustituye solo la división de ese tipo, así que es idempotente. Avisa si una etiqueta «(Se PoLR: LII / EII)» no coincide con el Modelo A. En las divisiones los pesos se aplican **tal cual** (`pesoEspecial: 1`, `amplificacionContradiccionEspecial: 1` en `data/config.json`).

Estado: **las 16 divisiones son reales** (Alpha, Beta, Gamma y Delta); ya no queda ninguna pregunta de relleno y el aviso de «versión de prueba» no se muestra.

## Módulos de 20 y corte temprano
**Módulos.** Los textos limpios están en `docs/fuentes-gemini/modulos-20/<TIPO>.md` (enunciado, opciones y el «Mapeo» literal del director). `npm run modulos` (`tools/importar-modulos.mjs`) los importa a `data/preguntas.json` como `E-<TIPO>-NN` (`orden` 1–20, `bloque` 1–5). La última opción es siempre «ninguna de las anteriores» (`neutra`, no puntúa). `ESI-Fi` en un mapeo significa sesgo de subtipo hacia la función Fi: **Base** (sesgo negativo) si es su 1.ª función o **Creativa** (positivo) si es la 2.ª. El importador rechaza cualquier texto con jerga (`tools/jerga.mjs`: códigos de tipo, funciones, posiciones del modelo, nombres de dicotomías, citas); los paréntesis explicativos en lenguaje llano se conservan.
**Redacción accesible por cuadra.** Los textos reescritos con Gemini Notebook viven en `docs/fuentes-gemini/texto-accesible/<TIPO>.md` (`## NN`, `P:`, opciones y `W:` con los pesos que dio Gemini). `node tools/aplicar-accesible.mjs --escribir ESI ILI LIE SEE` (ejemplo) sustituye solo enunciado y opciones en `modulos-20/<TIPO>.md`, deja intactas las líneas `M:` (pesos) y aborta sin escribir si `W:` no coincide con `M:`; después `npm run modulos`. Hecho para las 16 cuadras, todas al mismo estándar: Delta (SLI, LSE, IEE, EII), Alpha (ESE, LII, SEI, ILE), Gamma rehecha (ESI, ILI, LIE, SEE) y Beta (SLE, IEI, LSI, EIE). Todo integrado en local y sin publicar: lo publicado en `main` es la versión anterior. En Delta las opciones trampa de P09–P13 (opción C) se reescribieron como un rasgo propio del otro tipo, natural y neutro, no un valor que casi cualquiera comparte.

**Corte temprano (sondeos).** Tras la 4.ª y la 8.ª pregunta de cada visita a un módulo (`corteTemprano.ventanas`), si otro tipo supera al probado por `margen` (2.0 la primera vez, 2.5 después; la revisión de la 4.ª suma `extraTemprana`, 0.5; volver a un módulo ya visitado usa 2.0) y saca `consistencia` (1.0) puntos al segundo, se pasa a su módulo conservando todos los puntos. Un módulo visitado se retoma donde quedó, sin repetir preguntas. Las preguntas de los módulos abandonados suman como máximo `presupuesto` (8): 4+4 u 8. Agotado, el módulo en curso se completa. Si al completarlo el resultado no se confirma (`vuelta` o `duda`) se abre la Parte 3, que es solo la **ventana de 8 del rival** (`partes.extra` = 8), con un único corte más (tras la 4.ª). Tope total 64 (24 + 8 + 22 + 8 + 2 desempates); el recorrido normal es de 46 y la media simulada, de ~50. El orden de la ventana (`ORDEN_VENTANA` en `tools/importar-modulos.mjs`) pone una pregunta de cada familia de rivales antes de la primera revisión.

**Calibración.** `npm run calibrar` (`tools/calibrar.mjs`, solo lectura) simula respondientes con ruido, confusión con un tipo de su cuarteto y uso del escape; `--parte 1` mide el cierre de la Parte 1, `--parte todo` el test completo y `--barrer` compara valores de `config.json`. Sigue siendo sintético: hay que recalibrar con personas reales.

**Parte 1 (23 generales: G01–G25 sin G17 ni G18).** **Sin «ninguna de las anteriores»:** toda opción de las generales puntúa (2026-12-13: alguien que las contestaba todas como escape dejaba el resultado sin evidencia y salía arbitrario); solo la pista MBTI conserva «No conozco mi MBTI». Se regeneran con `npm run generales` (`tools/importar-generales.mjs`, con el texto ya limpio de etiquetas, citas y paréntesis). Bloques: P1–P5 (E/I, racional/irracional, estático/dinámico, decisivo/juicioso, cedentista/obstinado), P6–P10 (N/S, T/F, emotivista/constructivista, positivista/negativista, proceso/resultado), P11–P16 y P21–P22 (dimensionalidad de Fi, Ti, Te, Fe, Si, Ne, Se, Ni: Ego +2 / Id +1 / 1D −1.5; 2D +2; 1D +2 y Ego −1.5), G17–G18 (retiradas: no puntuaban y solo añadían ruido; su texto sigue en el importador y en `generales-accesibles.json`) y G19–G20 y G23–G25 (democrático/aristocrático, despreocupado/previsor, alegre/serio, preguntador/declarador, táctico/estratégico). Las de 5 opciones llevan al final un escape «ninguna de las anteriores» con `"neutra": true` (efectos vacíos; la interfaz lo deja siempre al final). El importador añade a `tipos.json` los 6 rasgos de Reinin nuevos.

Fuentes de las divisiones antiguas de 16 (ya sustituidas): `docs/fuentes-gemini/<cuadra>-<TIPO>.md`, importables con `npm run importar` (se conservan como histórico).

## Avatares

Cada sociotipo tiene **tres personajes** (`<TIPO>-1/2/3.webp`: 1 = abajo a la izquierda, 2 = arriba, 3 = abajo a la derecha en la imagen fuente). `npm run avatares` los recorta de `assets/fuentes/tipos/<TIPO>.jpg`: detecta los 3 componentes grandes de cada imagen, les une sus piezas sueltas, descarta la etiqueta y la marca de agua, blanquea lo que pertenezca a un personaje vecino y los centra en un lienzo común de 456×480.

- Los WebP **conservan el fondo blanco** (el de las fuentes, con tinte azul, se lleva a blanco puro): hay prendas blancas y la sombra del suelo es parte del dibujo. En la web se funden sobre fondos claros (`mix-blend-mode: multiply`) o van sobre una placa clara.
- **Resolución:** las fuentes de 1932 px (LII, Beta y Delta) salen nítidas; las de 554 px (Gamma, ILE, ESE y SEI) se amplían ×1,7 y se ven más blandas. Para mejorarlas, sustituye `assets/fuentes/tipos/<TIPO>.jpg` y vuelve a ejecutar el script.
- Revisión de un vistazo: `node tools/recortar-avatares.mjs --contacto /tmp/contacto.png`. Un solo tipo: `--solo ESI`. Ajustes manuales en `tools/avatares-ajustes.json`; `--depurar ESI` lista las piezas detectadas.

## Datos que debes confirmar

- `config.json › posiciones`: dimensión, anillo y valoración por posición (de tu especificación).
- `config.json › pesosPosicion`, `pesoEspecial`, `multiplicadores` y umbrales: parámetros del algoritmo, no teoría; ajústalos con datos reales.
- `tipos.json`: apodos y descripciones (32 variantes) importados de Gemini con `npm run descripciones -- docs/fuentes-gemini/descripciones-<cuadra>.md` (limpia citas y jerga y avisa de cada cambio; idempotente). Los `rasgos` de Reinin son los del director.

## Despliegue

Carpeta estática, sin build: Cloudflare Workers (`wrangler.jsonc`, con vistas previas por rama), Pages, GitHub Pages, Netlify o cualquier hosting. `.assetsignore` deja fuera pruebas, herramientas y las fuentes originales.

## Créditos

Ilustraciones de personajes por [@binkybee_art](https://www.instagram.com/binkybee_art/). Proyecto comunitario sin fines de lucro. El crédito aparece en el pie de la portada y del resultado, y en la tarjeta compartible. Tipografía: Bricolage Grotesque (licencia OFL).
- Personajes sueltos en alta resolución (Gamma: ESI, LIE, ILI, SEE): `assets/fuentes/personajes/<TIPO>-<n>.*` sustituyen el recorte de la hoja en `npm run avatares`. Ya están los 7 tipos que venían de hojas de 554 px (Gamma y ESE, ILE, SEI de Alpha).

## Resultado: carta con protagonista y acompañantes
- La carta del resultado lleva un solo personaje, el **protagonista del subtipo ganador** (`protagonista: {base, creativa}` por tipo en `data/tipos.json`, valores 1–3). Los otros dos personajes del tipo decoran la pantalla (en el suelo de la escena en móvil; bajo el titular en escritorio) y entran tras el revelado del telón.
- Personajes con transparencia: `assets/personajes/<TIPO>-<n>.webp` (los genera `npm run personajes` desde `assets/fuentes/personajes*/`). Los avatares con fondo blanco de `assets/avatars/` se siguen usando para la portada (bustos).
- La tarjeta compartible (`js/share.js`) usa el mismo diseño.

## Pregunta MBTI (pista opcional)
La **pregunta general n.º 24** (id `G26`, `tema: mbti`) muestra los 16 tipos MBTI en una cuadrícula (una fila por color: NT morado, NF verde, SJ turquesa, SP amarillo) y «No conozco mi MBTI». La persona no está obligada a conocer su tipo. Las reglas son teoría del director (Gemini) y viven en `docs/fuentes-gemini/mbti-tabla.md`; `tools/mbti.mjs` las lee y `npm run generales` las incorpora al banco (sin ese archivo la pregunta no entra y el test tiene 23 generales).

**Cómo puntúa** (`js/engine.js` · `_aplicarMbti`, valores en `config.mbti`): cada sociotipo principal o secundario de la fila del MBTI declarado cobra un bono (+1.0 / +0.5, o +1.5 / +0.75 si confirma el Reinin extra) **solo si** ya estaba en el Top 6, si G07 (lógico/ético) y la dimensionalidad no lo contradicen y si al menos la mitad de sus condiciones base coinciden con las respuestas anteriores; el bono máximo exige que más de la mitad de las condiciones extra coincidan. Los sociotipos de la lista «resta» pierden −0.75 (−1.25 si contradicen G07 o G01). Así la pista solo reordena entre candidatos plausibles y nunca fuerza un tipo que las respuestas niegan. En simulación no perjudica y ayuda cuando las respuestas son ruidosas (54,7 % → 60,9 % de acierto). El escape no puntúa. Al activarla hay que tener `partes.general` = 24 en `data/config.json`.

## Pantalla de resultado: lista por tipo y subtipo empatado
La carta es del **tipo con más probabilidad total** (`probabilidades()`), no de la variante suelta más probable: un tipo con sus dos subtipos parejos (EIE-Fe 16 % + EIE-Ni 16 % = 32 %) gana a otro cuyo subtipo dominante tiene 24 %. Por eso la lista «Tus tipos más probables» ordena **por tipo** (`resultado().tipos`: probabilidad total y reparto por subtipo) y su primera fila coincide siempre con la carta; el texto de compartir y la tarjeta descargable usan la misma lista. Si los dos subtipos del ganador difieren en menos de 10 puntos (`cfg.subtipoEmpate ?? 0.10`, en el código, no en `config.json`), `ganador.empate` es true: la carta y los textos muestran el tipo («EIE» y «Fe o Ni»), se enseñan las dos descripciones de subtipo y «Tu subtipo» avisa de que las respuestas no bastaron. En simulación el empate ocurre en ~7–21 % de las partidas según el ruido. `variantes` y `top` (las 32 variantes) siguen en el resultado por compatibilidad.

## Desempates por cuarteto
Cuatro preguntas globales (una por cuarteto: EN, ES, IN, IS; `parte: "desempate"`) que resuelven con **1 pregunta** el empate entre los cuatro tipos que comparten extroversión/introversión y intuición/sensación, en lugar de abrir otra parte del test. El motor las lanza al cerrar las generales o la Parte 2 si al menos 2 tipos del cuarteto del líder están a menos de `desempate.banda` (2.0) puntos; como máximo una por cuarteto y 2 por sesión (`desempate.maximo`), y después se reevalúa la confirmación. Cada opción puntúa +2.5 a su tipo y −1.5 a los otros tres; no hay opción neutra. Se importan con `npm run desempates` desde `docs/fuentes-gemini/desempate-accesibles.json` (texto en lenguaje llano escrito con Gemini; formato en `tools/importar-desempates.mjs`). **Sin ese archivo las preguntas no entran en el banco y el mecanismo queda inactivo.**

## Coherencia de las respuestas
`resultado().coherencia` mide, sobre las preguntas de opción puntuables, cuánto se aleja lo elegido de lo mejor para el tipo ganador (0 = siempre lo mejor; ~0,42 = al azar). Por encima de `coherenciaMax` (0,33 por defecto, en el código) el resultado se marca `incoherente`, la confianza baja a «baja» y la pantalla de resultados avisa de que es solo una orientación. En simulación marca ~92 % de las partidas al azar y ~3 % de las coherentes con ruido moderado.
