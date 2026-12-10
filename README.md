# Test adaptativo de Sociónica (16 sociotipos · 32 subtipos)

Web estática (HTML + CSS + JavaScript moderno, **sin build ni backend**). Todo se calcula en el navegador.
**Estado:** motor, modelo e interfaz listos; el banco de preguntas (`data/preguntas.json`) está **vacío a la espera del banco real**.

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html`, `css/`, `js/app.js` | Interfaz (portada, preguntas, resultados). Mobile-first, claro/oscuro. |
| `js/engine.js` | Motor adaptativo (máquina de estados, puntuación, subtipos, anti-espejo). Sin DOM. |
| `js/model.js` | Modelo A derivado de (base, creativa): posiciones, dimensión, anillo, dicotomías, tipo espejo. |
| `js/schema.js` | Validador del banco de preguntas. |
| `data/tipos.json` | Los 16 sociotipos (base, creativa, quadra, apodo, descripciones por subtipo, rasgos opcionales). |
| `data/config.json` | Todos los parámetros del algoritmo. |
| `data/preguntas.json` | **Banco de preguntas (a rellenar).** |
| `assets/avatars/` | 48 WebP de 456×480: `ILE-1.webp`, `ILE-2.webp`, `ILE-3.webp`… (tres personajes por sociotipo, recortados de `assets/fuentes/tipos/`). |
| `assets/fuentes/` | Ilustraciones originales de @binkybee_art (no se publican): `tipos/<TIPO>.jpg` (una por sociotipo, la fuente actual) y `hojas/` (las 4 hojas por quadra, versión anterior). |
| `css/quadras.css` | Paleta de las 4 quadras, muestreada del propio arte. |
| `maquetas/` | Tres direcciones de diseño (Teatro, Tablero, Carta) con datos de ejemplo. |
| `tests/`, `tools/` | Pruebas, validador y simulador. |

## Uso

```bash
npm start            # servidor en http://localhost:8080  (añade ?debug para ver el estado del motor)
npm test             # pruebas del motor y del modelo
npm run validar      # valida data/preguntas.json
npm run simular      # simula respondientes y calibra el Softmax (usa el banco real si tiene preguntas)
npm run demo         # demo local con banco sintético (127.0.0.1:8080); incluye /maquetas/
npm run avatares     # vuelve a recortar los 48 personajes de assets/fuentes/ (requiere ffmpeg)
```

No abras `index.html` con doble clic: el navegador bloquea la carga de los JSON; usa un servidor.

## Flujo del test (embudo de 4 fases)

1. **General (15)** + **Filtro (5, solo opción múltiple)**: dicotomías y uso de elementos; el filtro separa funciones 3D+ de 1D y PoLR de Sugestiva. Tras la pregunta 20 se calcula Softmax y se enruta.
2. **Ruta A** (`P1+P2 ≥ masaMinTop2`): **falsación de 10 a 15** preguntas con máxima ganancia de información entre el Top 1/2/3 (asimetrías de nivel, Rol vs. Movilizadora, dicotomías que los separan). Corta en 10 si hay líder claro y pocas contradicciones.
   **Ruta B** (distribución plana): **5 de desempate** sobre las dicotomías más cercanas a 0, más falsación de relleno hasta `minimoTotal` (30).
3. **Subtipo (2 a 4)**: el sociotipo se **fija primero** (sus puntajes se congelan) y las preguntas miden F1 (Base) vs. F2 (Creativa).
4. **Candado anti-espejo**: si domina el subtipo creativo, la evidencia Racional/Irracional debe respaldar al tipo; si no, se penaliza y puede pasar a su tipo espejo (ESI↔SEE, ILE↔LII…).

Total: 32–39 preguntas por la Ruta A, 30–34 por la B; nunca más de 40.

### Salida

Variante principal `<TIM>-<función>` (p. ej. `ESI-Fi`) **acompañada siempre de su notación Jung** (`ISFj`); nunca se muestra el sociotipo a secas. La notación se deriva del modelo (E/I, N/S, T/F en mayúscula y j/p en minúscula) y se puede sobrescribir con un campo `jung` en `data/tipos.json`. Ranking de las **32 variantes** (`P(tipo)·P(subtipo|tipo)`), desglose del Modelo A con el nivel observado por elemento, dicotomías clave y aviso de espejo.

## Formato de `data/preguntas.json`

```json
{ "preguntas": [ { "...": "..." }, { "...": "..." } ] }
```

**Campos comunes**

| Campo | Obligatorio | Significado |
|---|---|---|
| `id` | sí | Único. |
| `tipo` | sí | `"likert"` (1-5) o `"choice"` (2-4 opciones). |
| `texto` | sí | Enunciado. |
| `etapas` | sí | Lista con `general`, `filtro`, `falsacion`, `desempate`, `subtipo`. **`filtro` y `desempate` exigen `choice`.** |
| `tema` | no | Etiqueta para no repetir el mismo tema seguido. |
| `peso` | no | Multiplicador (1 por defecto). |
| `paraTipos` | no | Solo para `subtipo`: `["ESI"]` limita la pregunta a ese sociotipo. |

**Likert** lleva `efectos`; **choice** lleva `opciones: [{ texto, efectos }]`. Los textos de los ejemplos son marcadores, no preguntas reales:

```json
{ "id": "G01", "tipo": "likert", "etapas": ["general"], "tema": "…", "texto": "…",
  "efectos": { "ime": { "Ne": 1 }, "dic": { "N": 0.5 } } }

{ "id": "F03", "tipo": "choice", "etapas": ["filtro", "falsacion"], "texto": "…",
  "opciones": [
    { "texto": "…", "efectos": { "nivel": [ { "elemento": "Fi", "nivel": 1, "actitud": "rechazo" } ] } },
    { "texto": "…", "efectos": { "nivel": [ { "elemento": "Fi", "nivel": 3 } ] } } ] }
```

### Claves de `efectos`

| Clave | Forma | Qué hace |
|---|---|---|
| `tipos` | `{"ESI": 2, "SEE": -1}` | Suma/resta puntos a sociotipos concretos. |
| `ime` | `{"Fi": 1}` | Puntúa un elemento. Alimenta el vector IME (subtipo) y reparte puntos por la posición que ocupa en cada tipo (`pesosPosicion`). |
| `dic` | `{"J": 1}` | Dicotomía `E/I N/S T/F J/P` (T lógico, F ético, J racional, P irracional). Suma a quien la tiene y resta al resto. |
| `quadra` | `{"Gamma": 1}` | Suma a la quadra y resta ⅓ a las demás. |
| `temperamento` | `{"IJ": 1}` | Igual, con `EJ EP IJ IP`. |
| `rasgo` | `{"estatico_dinamico:Estático": 1}` | Dicotomías de Reinin u otras. **Solo puntúa si el tipo define ese rasgo en `tipos.json`.** |
| `nivel` | `[{elemento, nivel, actitud?, peso?}]` | **Dimensionalidad.** `nivel`: 1 = experiencia (1D), 2 = normas (2D), 3 = situación (3D/4D). `actitud` opcional: `rechazo` (PoLR) o `alivio` (Sugestiva). |
| `subtipo` | `{"lean": 1}` | Solo en fase `subtipo`: positivo → Creativa, negativo → Base. |

**Puntuación de `nivel`** (por tipo, según el nivel que el tipo tiene en ese elemento): coincidencia exacta `+w`; mismo nivel con la actitud de otra posición `+0,4·w`; niveles adyacentes `0` (`multiplicadores.adyacente`); **contradicción severa (1D vs 3D+) `−2,5·w`** y suma una contradicción al tipo. En likert solo cuenta si la persona está de acuerdo (>3). En la fase de falsación, además, lo que contradice a los tres candidatos líderes se amplifica ×2,5.

### Guía de redacción (dimensionalidad)

- **No** preguntes «¿qué tan bueno eres en X?»: una función 1D acumula experiencia y se sobreestima. El validador avisa si lo detecta.
- Mide el nivel con **situaciones inéditas, complejidad creciente o ruptura de reglas**.
- Cruza el nivel con la **reacción** (irritación/evitación vs. alivio/receptividad) mediante `actitud`.
- Para cada elemento conviene tener preguntas de `nivel` que cubran 1D, 2D y 3D+.

### Cobertura recomendada del banco

`general` ≥ 45 · `filtro` ≥ 15 · `falsacion` ≥ 45 · `desempate` ≥ 15 · `subtipo` ≥ 12 (mejor 2-4 por sociotipo, con `paraTipos`). El validador marca **error** por debajo del mínimo necesario y **aviso** por debajo del triple.

## Sustituir el banco

1. Pon tu archivo en `data/preguntas.json`.
2. `npm run validar`: corrige errores y revisa avisos.
3. `npm test` y `npm run simular` (calibra `temperatura` y `temperaturaSubtipo` en `config.json`; los valores actuales están calibrados solo con respondientes sintéticos).
4. Los progresos guardados de otro banco se descartan solos (huella del banco).

## Datos que debes confirmar

- `config.json › posiciones`: dimensión, anillo y valoración por posición (tomados de tu especificación).
- `config.json › pesosPosicion`, `multiplicadores`, umbrales y `actitudEsperada`: parámetros del algoritmo, no teoría; ajústalos con datos reales.
- `tipos.json`: los `apodo` son provisionales; `descripcionBase`, `descripcionCreativa` y `rasgos` (Reinin) están vacíos.

## Avatares

Cada sociotipo tiene **tres personajes** (`<TIPO>-1/2/3.webp`: 1 = abajo a la izquierda, 2 = arriba, 3 = abajo a la derecha en la imagen fuente). `npm run avatares` los recorta de `assets/fuentes/tipos/<TIPO>.jpg`: detecta los 3 componentes grandes de cada imagen, les une sus piezas sueltas (objetos, destellos, sombra), descarta la etiqueta y la marca de agua, blanquea lo que pertenezca a un personaje vecino y los centra en un lienzo común de 456×480 con los pies alineados abajo. Se conserva la escala relativa dentro de cada trío.

- Los WebP **conservan el fondo blanco** (el fondo de las fuentes, un blanco con tinte azul, se lleva a blanco puro): hay prendas blancas y la sombra del suelo es parte del dibujo. En la web se funden sobre fondos claros (`mix-blend-mode: multiply`) o van sobre una placa clara.
- **Resolución:** las fuentes de 1932 px (LII, Beta y Delta) salen nítidas; las de 554 px (Gamma, ILE, ESE y SEI) se amplían ×1,7 y se ven más blandas. Para mejorarlas, sustituye `assets/fuentes/tipos/<TIPO>.jpg` y vuelve a ejecutar el script.
- Revisión de un vistazo: `node tools/recortar-avatares.mjs --contacto /tmp/contacto.png`. Un solo tipo: `--solo ESI`. Si un recorte falla, ajústalo a mano en `tools/avatares-ajustes.json` (`{"ILE-2": [x, y, ancho, alto]}`, en píxeles de la fuente); `--depurar ESI` lista las piezas detectadas.

## Despliegue

Carpeta estática: sirve en Cloudflare Pages/Workers (sin build, directorio raíz), GitHub Pages, Netlify o cualquier hosting. Sube `index.html`, `css/`, `js/`, `data/` y `assets/`.

## Créditos

Ilustraciones de personajes por [@binkybee_art](https://www.instagram.com/binkybee_art/). Proyecto comunitario sin fines de lucro. El crédito aparece en el pie de la portada y de los resultados.
