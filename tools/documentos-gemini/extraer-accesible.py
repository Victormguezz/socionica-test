# Extrae del transcript de la sesión los textos finales reescritos por Gemini (accesibles) de cada módulo.
# Los mensajes posteriores (ajustes) sustituyen a los anteriores. Salida: docs/fuentes-gemini/texto-accesible/<TIPO>.md
import json, re, sys, os
F = '/home/claude/.claude/projects/-home-claude-proyectos/893d2d5d-ac37-5229-9cb1-7fe1665f4c3e.jsonl'
SALIDA = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'fuentes-gemini', 'texto-accesible')
MENSAJES = {  # índice de línea del transcript → tipo (en orden cronológico)
    # Gamma rehecha al estándar Delta (2026-12-12), sobre el texto ORIGINAL; sustituye a la reescritura anterior
    # (la anterior: ESI [7949, 7955, 7983], ILI [8008, 8017, 8026], LIE [8057, 8063, 8072], SEE [8092, 8101, 8136])
    'ESI': [9178, 9189], 'ILI': [9228, 9234],
    'LIE': [9255, 9261], 'SEE': [9284, 9290, 9295],
    'SLI': [8442, 8451, 8457, 8576, 8582], 'LSE': [8477, 8483],
    'IEE': [8521, 8527], 'EII': [8552, 8558],
    # Alpha (formato con «Puntaje:»): parte 1, ajustes, parte 2, ajustes
    'ESE': [8866, 8880, 8889, 8895], 'LII': [8923, 8929, 8938],
    'SEI': [8971, 8977], 'ILE': [9003, 9009, 9024, 9033],
    # Beta (2026-12-12)
    'EIE': [9411, 9420], 'IEI': [9447, 9453], 'LSI': [9474, 9480], 'SLE': [9504, 9510],
}
SOLO = sys.argv[1:] or list(MENSAJES)
textos = {}
for i, l in enumerate(open(F)):
    d = json.loads(l) if l.strip() else {}
    m = d.get('message') or {}
    if d.get('type') == 'user' and m.get('role') == 'user':
        c = m.get('content')
        textos[i] = c if isinstance(c, str) else ''.join(x.get('text', '') for x in c if isinstance(x, dict) and x.get('type') == 'text')

if '--listar' in sys.argv:  # ayuda: lista los mensajes largos del usuario desde una línea del transcript
    ini = int(sys.argv[sys.argv.index('--listar') + 1]) if len(sys.argv) > sys.argv.index('--listar') + 1 else 0
    for i, t in textos.items():
        if i >= ini and len(t) > 600 and ('pasted_content' in t or 'Aquí tienes' in t[:200]):
            print(i, len(t), repr(t[:110]))
    sys.exit(0)
def norm_pesos(s):
    s = s.replace('−', '-').replace('al subtipo ', '')
    s = re.sub(r'\s*\(escape.*?\)', '', s).strip().rstrip('.')
    return s

def parsear(texto, datos):
    q = None; ult = None
    for linea in texto.split('\n'):
        l = linea.rstrip()
        m = re.match(r'^#+\s.*', l)
        if m:
            mm = re.search(r'\bP(\d\d)\b', l)
            if mm: q = int(mm.group(1))
            continue
        mm = re.match(r'^\d\.\s+\*\*P(\d\d)\b', l)
        if mm: q = int(mm.group(1)); continue
        mm = re.match(r'^\s*(?:-\s*)?\*\*Pregunta:\*\*\s*(.+)$', l)
        if mm and q: datos.setdefault(q, {'op': {}, 'w': {}})['P'] = mm.group(1).strip(); ult = None; continue
        mm = re.match(r'^\s*-\s*\*\*(?:P(\d\d)\s+)?([A-E])\)\*\*\s*(.+)$', l)
        if mm:
            if mm.group(1): q = int(mm.group(1))
            txt = mm.group(3).strip()
            mw = re.search(r'\s*\(\s*([+\u2212-]\d+(?:\.\d+)?\s+[A-Z]{3}(?:-[A-Za-z]{2})?(?:,\s*[+\u2212-]\d+(?:\.\d+)?\s+[A-Z]{3}(?:-[A-Za-z]{2})?)*)\s*\)$', txt)
            d_ = datos.setdefault(q, {'op': {}, 'w': {}})
            if mw:
                txt = txt[:mw.start()].rstrip()
                d_['w'][mm.group(2)] = norm_pesos(mw.group(1))
            d_['op'][mm.group(2)] = txt
            ult = (q, mm.group(2)); continue
        mm = re.match(r'^\s*-\s*Puntaje:\s*(.+?)(?:\s*·\s*Etiqueta:.*)?$', l)
        if mm and ult:
            datos[ult[0]]['w'][ult[1]] = norm_pesos(mm.group(1)); continue
        mm = re.search(r'\*Pesos:\*\s*(.+)$', l)
        if mm and ult:
            datos[ult[0]]['w'][ult[1]] = norm_pesos(mm.group(1))

os.makedirs(SALIDA, exist_ok=True)
for tipo, idxs in MENSAJES.items():
    if tipo not in SOLO: continue
    datos = {}
    for i in idxs:
        parsear(textos[i], datos)
    faltan = [n for n in range(1, 23) if n not in datos or 'P' not in datos[n] or not datos[n]['op']]
    if faltan: sys.exit(f'{tipo}: faltan preguntas {faltan}')
    out = [f'# {tipo} — texto accesible (Gemini Notebook), versión final aprobada', '']
    for n in range(1, 23):
        d = datos[n]
        out.append(f'## {n:02d}')
        out.append(f'P: {d["P"]}')
        for k in sorted(d['op']): out.append(f'{k}) {d["op"][k]}')
        out.append('W: ' + ' | '.join(f'{k} ({d["w"][k]})' for k in sorted(d['op']) if k in d['w']))
    open(os.path.join(SALIDA, f'{tipo}.md'), 'w').write('\n'.join(out) + '\n')
    print(tipo, 'ok', sum(len(datos[n]['op']) for n in datos), 'opciones')
