# Guía para reescribir las cuadras con Gemini Notebook (estándar Delta)

Documento de trabajo. Resume el método, el estándar de calidad, los prompts, el cotejo y los comandos para seguir con **Alpha, Beta y la repetición de Gamma**, sin depender de ninguna conversación anterior.

## 1. Estado (2026-12-11)
| Cuadra | Tipos | Estado |
|---|---|---|
| Gamma | ESI, ILI, LIE, SEE | Rehecha al estándar Delta (2026-12-12) sobre el texto ORIGINAL (`Modulos-Gamma.pdf`), aprobada e integrada en local, **sin publicar**: `main` (3f21d13) sigue con la versión anterior (solo accesibilidad). Para publicarla hace falta orden explícita y avisar. |
| Delta | SLI, LSE, IEE, EII | Reescrita al estándar Delta e **integrada en local, sin commit** (rama `diseno`). Índice de lectura 65–72. |
| Alpha | ILE, SEI, ESE, LII | Reescrita, aprobada e integrada en local (2026-12-12), sin commit. Se usó el formato con «Qué compara / Razonamiento / Puntaje · Etiqueta» (`/tmp/gen/<TIPO>-parte1.md`; ver `modulo.py`/`cuadra.py`), y el extractor lee «Puntaje:» además de «Pesos:». Textos en `texto-accesible/{ESE,LII,SEI,ILE}.md`. |
| Beta | SLE, IEI, LSI, EIE | Reescrita, aprobada e integrada en local (2026-12-12), sin publicar. Orden seguido: EIE, IEI, LSI, SLE; sus preguntas gemelas reutilizan el texto aprobado de otros módulos. |

Estructura idéntica en los 16 módulos: 22 preguntas; bloques 1–8 (ventana), 9–13 (subtipo), 14–15, 16–18 (espejo), 19–22 (pariente); el escape «Ninguna de las anteriores…» va siempre al final; 10 efectos de subtipo por módulo. **Ojo:** el número de cada pregunta (P01–P22) es el de la fuente y el del id; el orden en que se sirve la ventana de 8 es P07, P01, P04, P08, P02, P05, P03, P06 (lo fija `ORDEN_VENTANA` en `tools/importar-modulos.mjs`), así que no hay que renumerar nada al reescribir. El motor revisa la reubicación tras la 4.ª y la 8.ª pregunta de cada visita (ver README, «Corte temprano»).

## 2. Reglas permanentes (no negociables)
- **No hago commit, push ni publicación sin orden explícita** («súbelo» = `diseno`; «publícalo» = fusionar en `main` quitando `maquetas/`, `docs/capturas/`, `assets/fuentes/`). Preguntar antes de empujar nada. Cambiar el banco **invalida el progreso guardado** de quien esté haciendo el test (huella del banco): elegir el momento.
- **No genero preguntas ni teoría.** Puedo proponer retoques puntuales de redacción para que Gemini los aplique.
- Texto visible sin funciones (Ne, Fi…), «Rol», «PoLR», «Base/Creativa», códigos de tipo, cuadras ni nombres de dicotomías. Los paréntesis explicativos en lenguaje llano sí valen. `tools/jerga.mjs` lo comprueba al importar.
- El usuario trabaja desde el móvil: no puedo adjuntarle archivos; entrego **bloques de copiar y pegar** en el chat (cada bloque con su botón de copiar) o enlaces `…/raw/diseno/…` tras subir con su orden.
- No usar el test MBTI como referencia. No llamar a fal.ai sin orden.
- Los pesos **no se tocan nunca**: solo cambia el texto.

## 3. Flujo por cuadra (un módulo cada vez; Delta se hizo en este orden: SLI, LSE, IEE, EII)
1. **Análisis de solo lectura** de la cuadra: índice Fernández-Huerta, opciones de más de 45 palabras, opciones con 3–4 ideas, vocabulario poco común, carga negativa, y sobre todo las **trampas** (P09–P13, opción C). Se lo cuento al usuario y decide.
2. **Preparar los bloques para Gemini:** el módulo en dos partes (P01–P11 y P12–P22), cada una en un bloque ```` ```` ```` (cuatro comillas, porque hay comillas de código dentro). Fuente: `tools/documentos-gemini/generados/Modulos-<Cuadra>.md` (copia local, sin versionar; incluye el razonamiento y los puntajes de Gemini; existen Alpha, Beta y Delta, y `Modulos-Gamma-ORIGINAL.md`, que tiene el texto ANTERIOR a la reescritura). Si esa carpeta se perdió: `cd tools/documentos-gemini && python3 modulo.py <tipos> && python3 cuadra.py <Cuadra> && node pdf2.cjs` (leen del transcript de la sesión; ver `FUENTE` en `modulo.py`). Cuadras: Alpha ILE SEI ESE LII; Beta SLE IEI LSI EIE; Gamma ESI ILI LIE SEE. En los módulos LSE y similares, avisar a Gemini de **no cambiar el orden de B y C en P07 y P08**.
3. El usuario pega **primero el prompt maestro (§4)**, luego la parte 1, luego la parte 2. Se recomienda **un módulo por vez** (más de dos juntos corta las respuestas y diluye las reglas).
4. **Cotejo mío** (§5) de lo que devuelva Gemini → lista corta de retoques → el usuario se los pasa → Gemini los devuelve aplicados → compruebo de nuevo.
5. Cuando el usuario aprueba el módulo, pasa al siguiente. Con la cuadra completa se integra (§6).

## 4. Prompt maestro para Gemini (pegar una sola vez por cuadra)
```
Vamos a reescribir los módulos de una cuadra para que sean más fáciles de leer, SIN cambiar lo que miden. Te paso cada módulo en dos partes (P01–P11 y P12–P22). Devuélveme cada parte en el mismo formato que te mando (### Pnn — origen, "Qué no debe perder la reescritura", Pregunta, opciones con Perfil y Pesos).

REGLAS QUE NO SE PUEDEN ROMPER
1. No cambies pesos, perfiles ni etiquetas. Copia la línea de Pesos exactamente igual.
2. Mismo número de opciones, mismas letras y mismo orden. El escape «Ninguna de las anteriores…» va igual, al final, con su texto exacto.
3. No quites ideas que definen el contraste. Si una opción tiene más de 3 ideas y crees que alguna sobra, NO la quites: déjala y avísame aparte con «Revisar P__ opción _».
4. Sin funciones, códigos de tipo ni nombres técnicos en el texto visible (los paréntesis explicativos en lenguaje llano sí valen).

LO QUE SÍ QUIERO MEJORAR
A) Lenguaje llano para bachillerato en adelante: frases de 20 palabras o menos, una idea por frase, verbos cotidianos.
B) Sustituye vocabulario poco común o muy escrito: «habito», «pauta», «trayectorias», «contingencias», «operativo/a», «pulso de fuerza», «fibra moral», «afinidades de círculo», «carga dramática», «lírico», «bohemio», «horizontalidad». Evita regionalismos dudosos («sobrado»).
C) Baja la carga negativa innecesaria («me paralizan», «terquedad rígida», «cinismo», «no perdono») sin perder el rasgo que mide. Nada de pesimismo gratuito («el plan no funcionará»).
D) Las opciones moderadas (cortas) siguen cortas. Las fuertes no quedan más largas que antes.
E) P01–P08 son las más densas: prioriza que se lean rápido en el celular. Cada opción debe seguir respondiendo a lo que pregunta el enunciado.

TRAMPAS (P09–P13, opción C: apuntan a otro tipo)
- Hoy suelen ser caricaturas negativas que casi nadie elegiría. Reescríbelas como algo que una persona real de ESE otro tipo diría de sí misma: natural, neutro, sin exagerar ni ridiculizar.
- Deben CONSERVAR UN RASGO DISTINTIVO del otro tipo (su manera concreta de actuar o pensar). NO un valor que casi cualquiera comparte («reglas claras», «respeto», «compromiso», «ser amable»).
- Que una persona real del tipo del módulo NO se reconozca fácilmente en ella.
- Mismo tipo al que apuntan y mismos pesos.

AL TERMINAR CADA PARTE: lista corta de qué trampas tocaste y qué opciones marcaste «Revisar».
```

## 5. Lista de cotejo (lo que reviso en cada parte que vuelve de Gemini)
1. **Pesos**: opción por opción contra el banco (tipos, números, signos, escape en 0, orden de letras). Los de Gemini deben coincidir con las líneas `M:` de `docs/fuentes-gemini/modulos-20/<TIPO>.md`; el script lo comprueba otra vez al integrar.
2. **Texto**: frases ≤20 palabras, vocabulario cotidiano, sin jerga disfrazada, sin regionalismos, tono neutro, el sentido y el contraste se conservan, la opción responde al enunciado.
3. **Trampas (P09–P13 C)**: ¿rasgo propio del otro tipo? ¿natural y neutra? ¿responde a la pregunta? ¿la firmaría casi cualquiera (valor universal)? ¿podría atraer a una persona real del tipo del módulo (falso tirón)? Vigilar siempre con datos reales.
4. **Opciones «Revisar»** (con más de 3 ideas): se aceptan si quedaron en frases cortas.
5. Erratas, letras cambiadas, **escape con texto copiado mal** (en IEE P22 el escape correcto es «Ninguna de las anteriores describe dónde brilla mi talento natural»).
6. Entrego al usuario: veredicto en una línea, pesos, texto, retoques numerados con el texto exacto propuesto, y riesgos a vigilar sin corregir.

### Fallos típicos de Gemini ya corregidos (buscarlos de nuevo)
- Quita el rasgo distintivo de una trampa al suavizarla y queda un valor universal (SLI P12 C «reglas claras, respeto», EII P11 C, IEE P10 C).
- Jerga disfrazada («bromas afirmativas»), regionalismos («sobrado»), palabra que cambia el sentido («ganar lugar» ≠ «ganar posición»; «duda» ≠ «incertidumbre»; «cuidadoso» ≠ «pulcro»).
- Pesimismo o desconexión con el enunciado (SLI P10 C «el plan no funcionará»).
- Erratas («reparte/vuelvo»), frases que repiten palabras («al momento al instante»).
- Escribe «trampa»/etiquetas técnicas dentro de la opción si no se le recuerda: el texto visible va limpio.

## 6. Integración (cuando la cuadra completa esté aprobada)
```bash
cd tools/documentos-gemini && python3 extraer-accesible.py --listar <línea>   # lista los mensajes largos del transcript
# editar MENSAJES en extraer-accesible.py (líneas, en orden; los posteriores sustituyen a los anteriores)
python3 extraer-accesible.py <TIPOS>                       # → docs/fuentes-gemini/texto-accesible/<TIPO>.md
cd ../.. && cp data/preguntas.json /tmp/preguntas-antes.json
node tools/aplicar-accesible.mjs <TIPOS>                   # informa, no escribe; aborta si W ≠ M
node tools/aplicar-accesible.mjs --escribir <TIPOS>
npm run modulos && npm run validar && npm test && npm run fuzz -- --n 1500
```
Luego: comparación de `data/preguntas.json` contra `/tmp/preguntas-antes.json` (0 diferencias de `efectos`, solo cambian las 88 de la cuadra), captura móvil con Playwright (`tools/documentos-gemini/movil-modulos.cjs`: cambia la lista de tipos en la línea 5 y la ruta de salida; abre P04/P07/P08 y comprueba desbordes; usa `/tmp/pwtest/node_modules/playwright`) y actualizar README y memoria. **Nada se sube ni se publica sin orden.**

## 7. Rehacer Gamma al estándar Delta
Gamma está en índice 67–70 (ya al nivel de Delta), así que no hace falta una reescritura completa. Lo que le falta es el estándar de **trampas** y repasar las opciones largas:
- Trampas a revisar: ILI P12 C («dramática o insinuante»), ILI P13 C («urgencia continua… adrenalina»), LIE P10 C («dramatismo»), SEE P11 C («pierdo el interés»), ESI P11 C («prefiero delegar los detalles operativos…»); y comprobar el resto de las 20 trampas con el criterio de §5.3.
- Opciones de más de 45 palabras: ILI 4, SEE 5, LIE 2 (una de 65), ESI 1.
- Base para los bloques: el texto actual de `docs/fuentes-gemini/texto-accesible/{ESI,ILI,LIE,SEE}.md` (ya con W de pesos) y el razonamiento de `docs/fuentes-gemini/Modulos-Gamma.md`. Ojo: ese .md tiene el texto **original** anterior; el vigente es el de `texto-accesible`.
- Está **publicada**: cambiarla modifica la huella del banco. Esperar a los resultados de las dos personas de prueba o avisar antes de publicar.

## 8. Referencias de calidad (ejemplos de trampas bien resueltas)
- EII P11 C (trampa de ESI): «Me hago cargo de lo práctico y de proteger a los míos. Si alguien abusa de la confianza, lo enfrento de frente y le marco el límite sin rodeos.» (rasgo propio: confrontar de frente).
- LSE P11 C (trampa de LIE): «Me enfoco en lo que da mayor avance o retorno y asumo riesgos rápidos para mover varios proyectos a la vez, dejando para después los detalles de comodidad.»
- SLI P09 C (trampa de SEI): «Amable, sonriente y cercano. Estoy atento al ánimo del grupo y busco que todos se sientan cómodos y bien recibidos.»
- SLI P12 C (trampa de LSI): «Me importa que en la relación cada quien cumpla su parte y sus compromisos con orden. Si algo queda ambiguo, pido explicaciones completas hasta entenderlo todo.»

## 9. Pendientes más allá de la reescritura
- Calibración con personas reales (tasa de «Ninguna de las anteriores» por pregunta, tiempo, abandono): P07/P08, P15, P18, P20, P21 y las trampas P09–P13 son las primeras a mirar.
- Opciones con dos o tres ideas a la vez (diseño original) pueden elevar el uso del escape.
- Banderas G17/G18 de las generales: descartadas; retomarlas exigiría etiquetar preguntas PoLR/Sugestiva.
