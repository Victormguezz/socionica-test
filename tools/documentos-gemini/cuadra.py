import re,html,sys,subprocess
CUADRAS={'Alpha':['ILE','SEI','ESE','LII'],'Beta':['SLE','IEI','LSI','EIE'],'Delta':['SLI','LSE','IEE','EII'],'Gamma':['ESI','ILI','LIE','SEE']}
def inline(s):
    s=html.escape(s); s=re.sub(r'\*\*(.+?)\*\*',r'<b>\1</b>',s); return re.sub(r'`([^`]+)`',r'<code>\1</code>',s)
NOTA_LEER="Cómo leer los puntajes: cada opción suma o resta puntos a los sociotipos que se indican (por ejemplo «+2.0 ILE, −1.5 LSE»). «+2.0 al subtipo ILE-Ne» desplaza el subtipo hacia esa función (la primera de las dos que se nombran es la Base; la otra, la Creativa). El escape «ninguna de las anteriores» vale 0. «Origen» indica el número que tenía la pregunta en los textos de Gemini. La decisión de reubicar se toma tras la P08. Las preguntas de subtipo (P09–P13) no traían nota de Gemini: el título es el tema."
def hacer(cuadra):
    tipos=CUADRAS[cuadra]; out=[]
    out.append(f'<h1 class="portada">Módulos de la cuadra {cuadra}</h1><p class="sub">{" · ".join(tipos)}: criterios, puntajes y razonamiento</p><p>{inline(NOTA_LEER)}</p>')
    md=f'# Módulos de la cuadra {cuadra}\n\n{NOTA_LEER}\n\n'
    for T in tipos:
        t=open(f'/tmp/gen/{T}-completo.md').read(); md+=t+'\n'
        for ln in t.split('\n'):
            if ln.startswith('# '): out.append(f'<h1 class="mod">{inline(ln[2:])}</h1>'); continue
            if ln.startswith('## '): out.append(f'<h2>{inline(ln[3:])}</h2>'); continue
            if ln.startswith('### '): out.append(f'<h3>{inline(ln[4:])}</h3>'); continue
            m=re.match(r'^(\s*)- (.*)$',ln)
            if m: out.append(f'<div class="li n{len(m.group(1))//2}">{inline(m.group(2))}</div>'); continue
            if ln.strip() and not ln.startswith('---'): out.append(f'<p>{inline(ln)}</p>')
    css=open('/tmp/gen/gamma.html').read().split('<style>')[1].split('</style>')[0]
    open(f'/tmp/gen/Modulos-{cuadra}.html','w').write('<!doctype html><html lang="es"><meta charset="utf-8"><title>Módulos %s</title><style>%s</style><body>%s</body></html>'%(cuadra,css,'\n'.join(out)))
    open(f'/tmp/gen/Modulos-{cuadra}.md','w').write(md)
for c in sys.argv[1:]: hacer(c)
