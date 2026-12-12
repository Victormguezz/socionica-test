# Tabla MBTI → sociotipos (pista de la pregunta n.º 24)

Fuente: Gemini Notebook, versión actualizada con escala suave (2026-12-12). La importa `npm run generales` (tools/mbti.mjs).

Reglas (implementadas en js/engine.js · `_aplicarMbti`; valores ajustables en `data/config.json` → `mbti`):
1. Escape «No lo sé / prefiero no decirlo»: 0 para todos.
2. Principal con sinergia base +1.0 (+1.5 si confirma Reinin extra / dimensionalidad). Secundario con sinergia base +0.5 (+0.75). Listado sin sinergia: 0.
   Fuera de ambas listas (incompatible): −0.75 (−1.25 si contradice G07 Lógico/Ético o G01 Extro/Intro).
3. Validación sobre lo acumulado de las generales: piso mínimo (solo cobra bono el sociotipo que ya está en el Top 6), bloqueantes
   (G07 y dimensionalidad G11–G16, G21–G22: si contradicen al candidato, no cobra bono), ejes base (G01–G04, G06, G08) y Reinin extra
   (G05, G09, G10, G19, G20, G23, G24, G25) para el bono máximo.

1) ENTP
- Principales:
  * ILE: G03 Estático + G07 Lógico + G08 Constructivista | Bono máx (+1.5) con: G04 Judicioso, G23 Alegre, G19 Democrático, G09 Positivista, G10 Proceso, G25 Táctico.
  * LIE (LIE-Ni): G03 Dinámico + G07 Lógico + G08 Emotivista | Bono máx (+1.5) con: G04 Decisivo, G23 Serio, G19 Democrático, G20 Despreocupado, G25 Estratégico.
  * IEE (IEE-Ne): G03 Estático + G07 Ético + G08 Emotivista | Bono máx (+1.5) con: G23 Serio, G19 Aristocrático, G09 Negativista, G10 Resultado, G25 Táctico.
- Secundarios:
  * LII (LII-Ne): G03 Estático + G07 Lógico + G02 Racional + G08 Emotivista (+0.75 si G23 Alegre, G20 Previsor, G24 Preguntador).
  * SLE (SLE-Se): G03 Estático + G07 Lógico + G04 Decisivo (+0.75 si G23 Alegre, G19 Aristocrático, G09 Negativista).
  * EIE (EIE-Ni): G03 Dinámico + G07 Ético + G04 Decisivo (+0.75 si G23 Alegre, G19 Aristocrático, G10 Proceso).
- Resta: SEI, ESE, LSI, IEI, SEE, ILI, ESI, LSE, EII, SLI.

2) ENTJ
- Principales:
  * LIE: G03 Dinámico + G07 Lógico + G04 Decisivo + G08 Emotivista | Bono máx (+1.5) con: G13=A, G15=C, G23 Serio, G19 Democrático, G09 Positivista, G20 Despreocupado.
  * SLE: G03 Estático + G07 Lógico + G04 Decisivo | Bono máx (+1.5) con: G21=A, G11=C, G23 Alegre, G19 Aristocrático, G09 Negativista, G20 Previsor.
  * LSE: G03 Dinámico + G07 Lógico + G04 Judicioso | Bono máx (+1.5) con: G13=A, G22=C, G23 Serio, G19 Aristocrático, G09 Negativista, G20 Previsor.
- Secundarios:
  * ILI (ILI-Te): G03 Dinámico + G07 Lógico + G04 Decisivo + G08 Constructivista + G01 Intro (+0.75 si G23 Serio, G10 Proceso, G20 Previsor).
  * SEE (freno ético): G03 Estático + G07 Ético + G04 Decisivo + G11=A (+0.75 si G23 Serio, G19 Democrático, G09 Positivista).
  * EIE: G03 Dinámico + G07 Ético + G04 Decisivo + G14=A (+0.75 si G23 Alegre, G19 Aristocrático).
  * ILE (ILE-Ti): G03 Estático + G07 Lógico + G04 Judicioso + G12=A (+0.75 si G23 Alegre, G19 Democrático).
- Resta: SEI, ESE, LII, LSI, IEI, ESI, EII, IEE, SLI.

3) INTP
- Principales:
  * LII: G03 Estático + G07 Lógico + G02 Racional + G04 Judicioso | Bono máx (+1.5) con: G12=A, G23 Alegre, G20 Previsor, G24 Preguntador, G25 Estratégico.
  * ILI: G03 Dinámico + G07 Lógico + G02 Irracional + G04 Decisivo | Bono máx (+1.5) con: G22=A, G23 Serio, G20 Previsor, G24 Declarador, G25 Táctico.
  * ILE (ILE-Ti): G03 Estático + G07 Lógico + G02 Irracional + G04 Judicioso | Bono máx (+1.5) con: G23 Alegre, G20 Despreocupado, G24 Preguntador, G25 Táctico.
- Secundario:
  * SLI (solo excepcional): G06 Sensorial + G03 Dinámico + G07 Lógico + G04 Judicioso + G15=A (+0.75 si G23 Serio, G19 Aristocrático).
- Resta: SEI, ESE, EIE, LSI, SLE, IEI, SEE, LIE, ESI, LSE, EII, IEE.

4) INTJ
- Principales:
  * ILI: G03 Dinámico + G07 Lógico + G04 Decisivo + G08 Constructivista | Bono máx (+1.5) con: G22=A, G23 Serio, G05 Obstinado, G09 Negativista, G10 Proceso.
  * LII: G03 Estático + G07 Lógico + G04 Judicioso + G08 Emotivista | Bono máx (+1.5) con: G12=A, G23 Alegre, G05 Obstinado, G09 Negativista, G10 Resultado.
  * LIE (LIE-Te): G03 Dinámico + G07 Lógico + G02 Racional + G08 Emotivista | Bono máx (+1.5) con: G23 Serio, G05 Cedentista, G09 Positivista, G10 Resultado.
- Secundarios:
  * IEI (prioritario si puntúa Ético): G03 Dinámico + G07 Ético + G04 Decisivo (+0.75 si G22=A, G23 Alegre, G05 Cedentista, G09 Positivista).
  * LSI: G03 Estático + G07 Lógico + G04 Decisivo + G06 Sensorial + G12=A (+0.75 si G23 Alegre, G19 Aristocrático, G05 Obstinado).
- Resta: ILE, SEI, ESE, EIE, SLE, SEE, ESI, LSE, EII, IEE, SLI.

5) INFJ
- Principales:
  * EII: G03 Estático + G07 Ético + G04 Judicioso + G08 Constructivista | Bono máx (+1.5) con: G11=A, G21=C, G23 Serio, G10 Proceso, G24 Declarador, G25 Estratégico.
  * IEI: G03 Dinámico + G07 Ético + G04 Decisivo + G08 Emotivista | Bono máx (+1.5) con: G22=A, G23 Alegre, G10 Resultado, G24 Preguntador, G25 Táctico.
- Secundarios:
  * EIE (EIE-Ni): G03 Dinámico + G07 Ético + G04 Decisivo + G08 Constructivista + G14=A (+0.75 si G23 Alegre, G09 Negativista, G10 Proceso).
  * ILI (ILI-Ni): G03 Dinámico + G07 Lógico + G01 Intro + G22=A (+0.75 si G23 Serio, G19 Democrático, G09 Negativista).
- Resta: ILE, SEI, ESE, LII, LSI, SLE, SEE, LIE, ESI, LSE, IEE, SLI.

6) INFP
- Principales:
  * IEI: G03 Dinámico + G07 Ético + G02 Irracional + G04 Decisivo | Bono máx (+1.5) con: G22=A, G23 Alegre, G09 Positivista, G05 Cedentista, G10 Resultado.
  * EII: G03 Estático + G07 Ético + G02 Racional + G04 Judicioso | Bono máx (+1.5) con: G11=A, G23 Serio, G09 Positivista, G10 Proceso, G25 Estratégico.
- Secundario:
  * IEE (IEE-Fi): G03 Estático + G07 Ético + G02 Irracional + G04 Judicioso + G16=A (+0.75 si G23 Serio, G09 Negativista, G05 Obstinado).
- Resta: ILE, SEI, ESE, LII, EIE, LSI, SLE, SEE, ILI, LIE, ESI, LSE, SLI.

7) ENFP
- Principales:
  * IEE: G03 Estático + G07 Ético + G04 Judicioso + G08 Emotivista | Bono máx (+1.5) con: G16=A, G23 Serio, G19 Aristocrático, G09 Negativista, G10 Resultado.
  * EIE (EIE-Ni): G03 Dinámico + G07 Ético + G04 Decisivo + G08 Constructivista | Bono máx (+1.5) con: G14=A, G23 Alegre, G19 Aristocrático, G10 Proceso, G25 Estratégico.
- Secundarios:
  * SEE: G03 Estático + G07 Ético + G04 Decisivo + G06 Sensorial + G21=A (+0.75 si G23 Serio, G19 Democrático, G09 Positivista).
  * ILE: G03 Estático + G07 Lógico + G04 Judicioso (+0.75 si G23 Alegre, G19 Democrático, G09 Positivista).
  * ESE: G03 Dinámico + G07 Ético + G04 Judicioso + G14=A (+0.75 si G23 Alegre, G19 Democrático, G09 Positivista).
  * LIE (LIE-Ni): G03 Dinámico + G07 Lógico + G04 Decisivo + G08 Emotivista (+0.75 si G23 Serio, G19 Democrático, G20 Despreocupado).
- Resta: SEI, LII, LSI, SLE, IEI, ILI, ESI, LSE, EII, SLI.

8) ENFJ
- Principal:
  * EIE: G03 Dinámico + G07 Ético + G04 Decisivo + G08 Constructivista | Bono máx (+1.5) con: G14=A, G15=C, G23 Alegre, G19 Aristocrático, G09 Negativista, G10 Proceso.
- Secundarios:
  * IEE (IEE-Fi): G03 Estático + G07 Ético + G04 Judicioso + G11=A (+0.75 si G23 Serio, G19 Aristocrático, G10 Resultado).
  * ESE: G03 Dinámico + G07 Ético + G04 Judicioso + G06 Sensorial + G14=A (+0.75 si G23 Alegre, G19 Democrático, G09 Positivista).
- Resta: ILE, SEI, LII, LSI, SLE, IEI, SEE, ILI, LIE, ESI, LSE, EII, SLI.

9) ESTP
- Principales:
  * SLE: G03 Estático + G07 Lógico + G04 Decisivo + G08 Constructivista | Bono máx (+1.5) con: G21=A, G11=C, G23 Alegre, G19 Aristocrático, G09 Negativista, G10 Resultado.
  * SEE (SEE-Se): G03 Estático + G07 Ético + G04 Decisivo + G08 Emotivista | Bono máx (+1.5) con: G21=A, G12=C, G23 Serio, G19 Democrático, G09 Positivista, G10 Proceso.
- Secundarios: ninguno
- Resta: ILE, SEI, ESE, LII, EIE, LSI, IEI, ILI, LIE, ESI, LSE, EII, IEE, SLI.

10) ESTJ
- Principales:
  * LSE: G03 Dinámico + G07 Lógico + G04 Judicioso + G08 Emotivista | Bono máx (+1.5) con: G13=A, G22=C, G23 Serio, G19 Aristocrático, G09 Negativista, G10 Proceso, G25 Táctico.
  * LSI (LSI-Se): G03 Estático + G07 Lógico + G04 Decisivo + G08 Emotivista | Bono máx (+1.5) con: G12=A, G16=C, G23 Alegre, G19 Aristocrático, G09 Positivista, G20 Despreocupado, G24 Declarador.
- Secundarios:
  * SLE: G03 Estático + G07 Lógico + G02 Irracional + G04 Decisivo (+0.75 si G23 Alegre, G19 Aristocrático, G09 Negativista).
  * LIE: G03 Dinámico + G07 Lógico + G04 Decisivo + G06 Intuitivo (+0.75 si G23 Serio, G19 Democrático, G09 Positivista).
- Resta: ILE, SEI, ESE, LII, EIE, IEI, SEE, ILI, ESI, EII, IEE, SLI.

11) ISTP
- Principal:
  * SLI: G03 Dinámico + G07 Lógico + G04 Judicioso + G08 Constructivista | Bono máx (+1.5) con: G15=A, G13=A, G23 Serio, G19 Aristocrático, G09 Positivista, G10 Resultado, G25 Estratégico.
- Secundarios:
  * SLE (SLE-Ti): G03 Estático + G07 Lógico + G02 Irracional + G04 Decisivo + G21=A (+0.75 si G23 Alegre, G19 Aristocrático, G09 Negativista).
  * LSI: G03 Estático + G07 Lógico + G02 Racional + G04 Decisivo + G12=A (+0.75 si G23 Alegre, G19 Aristocrático, G09 Positivista).
- Resta: ILE, SEI, ESE, LII, EIE, IEI, SEE, ILI, LIE, ESI, LSE, EII, IEE.

12) ISTJ
- Principales:
  * LSI: G03 Estático + G07 Lógico + G02 Racional + G04 Decisivo | Bono máx (+1.5) con: G12=A, G16=C, G23 Alegre, G19 Aristocrático, G09 Positivista, G10 Proceso, G24 Declarador.
  * SLI: G03 Dinámico + G07 Lógico + G02 Irracional + G04 Judicioso | Bono máx (+1.5) con: G15=A, G23 Serio, G19 Aristocrático, G09 Positivista, G10 Resultado, G24 Preguntador.
- Secundarios:
  * ESI (ESI-Se): G03 Estático + G07 Ético + G02 Racional + G04 Decisivo + G11=A (+0.75 si G23 Serio, G19 Democrático, G09 Negativista).
  * LSE (LSE-Si): G03 Dinámico + G07 Lógico + G02 Racional + G04 Judicioso + G13=A (+0.75 si G23 Serio, G19 Aristocrático, G09 Negativista).
- Resta: ILE, SEI, ESE, LII, EIE, SLE, IEI, SEE, ILI, LIE, EII, IEE.

13) ESFP
- Principales:
  * SEE: G03 Estático + G07 Ético + G04 Decisivo + G08 Emotivista | Bono máx (+1.5) con: G21=A, G12=C, G23 Serio, G19 Democrático, G09 Positivista, G10 Proceso, G24 Preguntador.
  * ESE: G03 Dinámico + G07 Ético + G04 Judicioso + G08 Constructivista | Bono máx (+1.5) con: G14=A, G23 Alegre, G19 Democrático, G09 Positivista, G10 Resultado, G25 Táctico.
- Secundario:
  * ESI (ESI-Se): G03 Estático + G07 Ético + G02 Racional + G04 Decisivo + G11=A (+0.75 si G23 Serio, G19 Democrático, G09 Negativista, G10 Resultado).
- Resta: ILE, SEI, LII, EIE, LSI, SLE, IEI, ILI, LIE, LSE, EII, IEE, SLI.

14) ESFJ
- Principal:
  * ESE: G03 Dinámico + G07 Ético + G02 Racional + G04 Judicioso + G08 Constructivista | Bono máx (+1.5) con: G14=A, G22=C, G23 Alegre, G19 Democrático, G09 Positivista, G10 Resultado, G24 Declarador.
- Secundario:
  * SEI: G03 Dinámico + G07 Ético + G02 Irracional + G04 Judicioso + G08 Emotivista + G15=A (+0.75 si G23 Alegre, G19 Democrático, G09 Negativista, G10 Proceso).
- Resta: ILE, LII, EIE, LSI, SLE, IEI, SEE, ILI, LIE, ESI, LSE, EII, IEE, SLI.

15) ISFP
- Principales:
  * ESI: G03 Estático + G07 Ético + G02 Racional + G04 Decisivo | Bono máx (+1.5) con: G11=A, G23 Serio, G19 Democrático, G09 Negativista, G10 Resultado, G24 Preguntador, G25 Táctico.
  * SEI: G03 Dinámico + G07 Ético + G02 Irracional + G04 Judicioso | Bono máx (+1.5) con: G15=A, G23 Alegre, G19 Democrático, G09 Negativista, G10 Proceso, G24 Declarador, G25 Estratégico.
- Secundario:
  * EII (EII-Fi): G03 Estático + G07 Ético + G02 Racional + G04 Judicioso + G21=C (+0.75 si G23 Serio, G19 Aristocrático, G09 Positivista, G10 Proceso).
- Resta: ILE, ESE, LII, EIE, LSI, SLE, IEI, SEE, ILI, LIE, LSE, IEE, SLI.

16) ISFJ
- Principales:
  * ESI: G03 Estático + G07 Ético + G02 Racional + G04 Decisivo + G08 Constructivista | Bono máx (+1.5) con: G11=A, G23 Serio, G19 Democrático, G09 Negativista, G10 Resultado, G24 Preguntador, G25 Táctico.
  * SEI: G03 Dinámico + G07 Ético + G02 Irracional + G04 Judicioso + G08 Emotivista | Bono máx (+1.5) con: G15=A, G23 Alegre, G19 Democrático, G09 Negativista, G10 Proceso, G24 Declarador, G25 Estratégico.
- Secundarios: ninguno
- Resta: ILE, ESE, LII, EIE, LSI, SLE, IEI, SEE, ILI, LIE, LSE, EII, IEE, SLI.
