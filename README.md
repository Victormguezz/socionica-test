# Test adaptativo de Sociónica (16 sociotipos · 32 subtipos)

Web estática (HTML + CSS + JavaScript moderno, **sin build ni backend**). Todo se calcula en el navegador.

**Estado:** motor, modelo e interfaz listos. `data/preguntas.json` contiene el **banco real completo**: 20 preguntas generales (Parte 1, orden fijo P1–P20) y 16 divisiones especiales de 16 preguntas (256), más 4 preguntas globales de desempate, aportadas por el director con Gemini Notebook. Cada división se importa con `npm run importar` desde su fuente en `docs/fuentes-gemini/`. El resultado aún necesita calibración con respuestas de personas reales.

## Cómo funciona: dos tests en uno

| Parte | Preguntas | Qué hace |
|---|---|---|
| **1. General** | 20 | Embudo adaptativo: deja probabilidades para los 16 sociotipos. |
| **2. Prueba de contraste** | 15 | La **división del sociotipo más probable**: tesis y antítesis de su estructura. Suma y resta probabilidad a **todos** los tipos (con más peso que la Parte 1) y afina el subtipo. Puede dar la vuelta al resultado. |
| **3. Segunda comprobación** | 15 | Solo si hace falta (ver abajo): la división de otro sociotipo. |

La persona responde **36** en el recorrido normal (20 generales + 16 de la división) y **52 como máximo** en las tres partes; las preguntas globales de desempate se suman aparte (como máximo 2) y el tope absoluto es **54**. **El algoritmo decide el recorrido** al cerrar la Parte 2:

- **Confirmado → termina en 36.** El tipo probado sigue líder con probabilidad ≥ `umbralConfianza`, ventaja ≥ `margenMinimo` y pocas contradicciones.
- **Vuelta → Parte 3.** El líder ya no es el tipo probado (la prueba apunta a otro, p. ej. de LII a ILI): se hace la división del nuevo líder, que contiene la antítesis del anterior.
- **Duda → Parte 3.** El líder sigue siendo el probado pero sin ventaja clara: se hace la división del otro tipo más probable.

Cada una de las **16 divisiones** (16 preguntas por sociotipo, 256 en total) pone a prueba la estructura de su tipo y resuelve su subtipo si es ese tipo. Como sus preguntas también puntúan a otros sociotipos (son antítesis), una división de ILI o de LII aporta evidencia indirecta sobre, por ejemplo, ILE, sin tener que hacer su división entera. Durante la Parte 2 la web **no nombra el sociotipo** probado, para no sesgar; solo aparece en el resultado.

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
npm run simular      # simula respondientes (36–54 preguntas, recorridos, calibración del Softmax)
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

## P16 (candado Base/Rol) y desempate global por cuarteto
**P16.** Cada división lleva una pregunta de 2 opciones (`E-<TIPO>-16`, `peso: 1.5`, ±2.5 por opción) que distingue «Base 4D» de «Rol 2D». La opción B lleva `redirige: "<PAR>"`, el **par de Negocios** (misma Creativa y misma PoLR, Base y Rol intercambiadas; se verifica contra el Modelo A). En la Parte 2, elegir B **corta la división** (se omiten las preguntas de subtipo restantes), `ruta = 'rol'` y empieza la Parte 3 con la división del par, conservando todos los puntos. **Anti-bucle:** si en esa Parte 3 se vuelve a marcar la opción que regresa al tipo original, no se redirige (no hay Parte 4); se desempata el par por las dicotomías no compartidas con la evidencia de la Parte 1 (`rebote` en `config.json`; regla provisional). Orden de aplicación dentro de la división: P1–P12, **P16**, P13–P15.

**Desempate global.** Cuatro preguntas `parte: "desempate"` (una por cuarteto: los que comparten E/I y N/S; `Q_DESEMPATE_*`, +2.5 al elegido y −1.5 a los otros tres). Se lanzan **una sola vez por sesión y cuarteto** al cerrar la Parte 1, al cerrar la Parte 2 y al redirigir por P16, si el cuarteto del líder tiene ≥ `desempate.minTipos` tipos a menos de `desempate.banda` puntos de su mejor. No cuentan en las partes: se suman aparte (`desempate.maximo` = 2; tope absoluto 54).

Fuentes e importación: `npm run importar -- docs/fuentes-gemini/p16-rol.md docs/fuentes-gemini/desempate-cuartetos.md` (el importador detecta el tipo de archivo).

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
