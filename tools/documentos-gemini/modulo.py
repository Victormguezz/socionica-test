import json,re,sys
f='/home/claude/.claude/projects/-home-claude-proyectos/893d2d5d-ac37-5229-9cb1-7fe1665f4c3e.jsonl'
lines=open(f).readlines()
def msg(i):
    d=json.loads(lines[i]); c=d['message']['content']
    return c if isinstance(c,str) else ' '.join(x.get('text','') for x in c if isinstance(x,dict) and x.get('type')=='text')
FUENTE={'ILI':(5346,6067),'LIE':(5355,6067),'SEE':(5364,6067),'ILE':(5373,6085),'SEI':(5373,6085),'ESE':(5373,6085),'LII':(5373,6085),'EIE':(5383,6080),'LSI':(5383,6080),'SLE':(5383,6080),'IEI':(5383,6080),'LSE':(5392,6072),'EII':(5392,6072),'SLI':(5392,6072),'IEE':(5392,6072)}
ORIG={1:1,2:2,3:3,4:10,5:11,6:12,7:21,8:22,9:5,10:6,11:7,12:8,13:9,14:4,15:13,16:14,17:15,18:16,19:17,20:18,21:19,22:20}
BL={1:'Ventana de reubicación (P01–P08)',2:'Subtipo (P09–P13)',3:'Cierre de Negocios/cuasi-idéntico (P14–P15)',4:'Espejo (P16–P18)',5:'Pariente (P19–P22)'}
def lim(s): return re.sub(r'\s*\[[\d,\s\-–]+\]','',s).strip()
def bloques(t,T):
    out={}
    parts=re.split(r'^#{3,4} `P_%s_(\d+)` — '%T,t,flags=re.M)
    for k in range(1,len(parts),2):
        b=re.split(r'^#{3,4} `P_[A-Z]{3}_|^---\s*$|^### Bloque|^🧩|^#{1,3} (?:Resumen|Fase)',parts[k+1],flags=re.M)[0]
        out[int(parts[k])]=b
    return out
def generar(T):
    a,b=FUENTE[T]; S={}
    S.update(bloques(msg(a),T)); S.update(bloques(msg(b),T))
    md=open(f'/home/claude/proyectos/socionica-test/docs/fuentes-gemini/modulos-20/{T}.md').read()
    qs={}
    for blk in re.split(r'^(?=## \d+ \| \d+$)',md,flags=re.M)[1:]:
        h=re.match(r'## (\d+) \| (\d+)',blk); k=int(h.group(1))
        p=re.search(r'^P: (.+)$',blk,flags=re.M).group(1)
        ops=re.findall(r'^([A-E])\) (.+)$',blk,flags=re.M)
        m=re.search(r'^M: (.+)$',blk,flags=re.M).group(1)
        pes={mm.group(1):mm.group(2) for mm in (re.match(r'([A-E]) \((.*)\)$',t.strip()) for t in m.split('|'))}
        qs[k]=dict(p=p,ops=ops,pes=pes,bloque=int(h.group(2)))
    info={}; diff=0
    for k in range(1,23):
        s=S[ORIG[k]]
        tit=s.split('\n',1)[0]
        nota=re.search(r'\*Nota de diseño:\s*(.+?)\*\s*\n',s,flags=re.S)
        mp=re.search(r'\*\*Mapeo:\*\*\s*`?(.+?)`?\s*(?:\n|$)',s)
        et={}
        for m in re.finditer(r'^\*([A-E])\)\*\s*(.+)$',s,flags=re.M):
            x=re.search(r'\((`[^)]*?)\)\s*\.?\s*$',m.group(2)); et[m.group(1)]=lim(x.group(1)).replace('`','') if x else ''
        a2={x:y for x,y in re.findall(r'([A-E]) \(([^)]*)\)',(mp.group(1) if mp else '').replace('`',''))}
        if a2!=qs[k]['pes']: diff+=1; print('  DIFIERE',T,k,a2,qs[k]['pes'])
        info[k]=dict(tit=lim(tit),nota=lim(nota.group(1)) if nota else '',et=et)
    return qs,info,diff
def pes(s,T):
    if s.strip()=='0': return '0'
    out=[]
    for it in [x.strip() for x in s.split(',')]:
        m=re.match(r'([+-][\d.]+) ([A-Z]{3})(?:-([A-Za-z]{2}))?$',it)
        if m and m.group(3): out.append(f"{m.group(1).replace('-','−')} al subtipo {m.group(2)}-{m.group(3)}")
        elif m: out.append(f"{m.group(1).replace('-','−')} {m.group(2)}")
        else: out.append(it)
    return ', '.join(out)
def documento(T):
    qs,info,diff=generar(T)
    o=f'# Módulo {T}: criterios, puntajes y razonamiento\n\n'
    actual=None
    for k in range(1,23):
        q=qs[k]; s=info[k]
        if q['bloque']!=actual:
            actual=q['bloque']; o+=f"\n## Bloque {actual}: {BL[actual]}\n\n"
            if actual==2: o+="En estas cinco, A y B miden el matiz de subtipo (el subtipo hacia el que se desplaza se indica en cada opción) y C es una trampa que apunta a otro tipo.\n\n"
        o+=f"### P{k:02d} (origen P_{T}_{ORIG[k]:02d})"
        if q['bloque']==2: o+=f" — {s['tit']}"
        o+='\n'
        if q['bloque']!=2:
            o+=f"**Qué compara:** {s['tit']}\n"
            o+=(f"**Razonamiento:** {s['nota']}\n" if s['nota'] else "**Razonamiento:** Gemini no incluyó una nota de diseño en esta pregunta; el título resume el contraste que mide.\n")
        o+=f"\n**Pregunta:** {q['p']}\n"
        for a,t in q['ops']:
            e=s['et'].get(a,'')
            o+=f"- **{a})** {t}\n  - Puntaje: {pes(q['pes'][a],T)}"+(f" · Etiqueta: {e}" if e else '')+"\n"
        o+='\n'
    open(f'/tmp/gen/{T}-completo.md','w').write(o)
    sin=[k for k in range(1,23) if qs[k]['bloque']!=2 and not info[k]['nota']]
    print(T,len(o),'mapeos que difieren:',diff,'| sin razonamiento:',sin)
for T in sys.argv[1:]: documento(T)
