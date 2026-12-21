B='#0369A1'; N='#0B2239'; L='#7DD3FC'
def wrap(inner): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" fill="none" stroke-linecap="round" stroke-linejoin="round">{inner}</svg>'
waves=lambda y,c=B,w=5: f'<path d="M14 {y} q11 -7 22 0 t22 0 t22 0 t22 0 t10 -1" stroke="{c}" stroke-width="{w}"/>'
L1 = wrap(  # person waving, standing in water
 f'<circle cx="60" cy="27" r="9.5" fill="{N}"/>'
 f'<path d="M60 39 C58 52 59 62 60 74" stroke="{N}" stroke-width="8"/>'
 f'<path d="M59 45 C70 40 76 30 79 18" stroke="{N}" stroke-width="6.5"/>'
 f'<path d="M60 46 C51 52 46 58 43 64" stroke="{N}" stroke-width="6.5"/>'
 + waves(80) + waves(96,L,5))
L2 = wrap(  # person holding phone up, signal arcs
 f'<circle cx="52" cy="38" r="9" fill="{N}"/>'
 f'<path d="M52 50 C51 62 52 70 53 80" stroke="{N}" stroke-width="8"/>'
 f'<path d="M53 56 C62 52 68 44 71 34" stroke="{N}" stroke-width="6.5"/>'
 f'<rect x="66" y="21" width="10" height="15" rx="2.5" fill="{B}" transform="rotate(12 71 28)"/>'
 f'<path d="M82 18 q6 6 3 14" stroke="{B}" stroke-width="4"/><path d="M89 12 q10 10 5 24" stroke="{B}" stroke-width="4"/>'
 + waves(84) + waves(100,L,5))
L3 = wrap(  # carrying a basin on the head, wading
 f'<path d="M36 24 h48 l-6 13 h-36 z" fill="{B}" stroke="{B}" stroke-width="3"/>'
 f'<path d="M44 32 C42 26 41 22 40 18" stroke="{N}" stroke-width="6"/><path d="M76 32 C78 26 79 22 80 18" stroke="{N}" stroke-width="6"/>'
 f'<circle cx="60" cy="47" r="9" fill="{N}"/>'
 f'<path d="M60 58 C58 68 59 74 60 82" stroke="{N}" stroke-width="9"/>'
 + waves(82) + waves(98,L,5))
L4 = wrap(  # tukul with a person beside it, water line
 f'<path d="M22 58 C34 38 44 28 50 24 C56 28 66 38 78 58 Z" fill="{N}"/>'
 f'<path d="M30 58 v20 M70 58 v20" stroke="{N}" stroke-width="5"/><path d="M50 26 v-8" stroke="{N}" stroke-width="4"/>'
 f'<circle cx="91" cy="44" r="7" fill="{B}"/><path d="M91 54 C90 63 91 70 92 78" stroke="{B}" stroke-width="6.5"/><path d="M92 58 C98 54 101 48 102 40" stroke="{B}" stroke-width="5"/>'
 + waves(80) + waves(96,L,5))
names=[('wave','Raised hand in the water',L1),('phone','Phone held above the flood',L2),('basin','Carrying what matters',L3),('home','Home and neighbour',L4)]
cards=''
for k,t,sv in names:
    open(f'logo-{k}.svg','w').write(sv)
    cards+=f'''<div class="c"><div class="big">{sv}</div><div class="lock">{sv.replace('width="120" height="120"','width="44" height="44"')}<span>Gel Abor</span></div><div class="dark">{sv.replace(N,'#FFFFFF').replace('width="120" height="120"','width="44" height="44"')}<span>Gel Abor</span></div><p>{t}</p></div>'''
html=f'''<!DOCTYPE html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>body{{margin:0;font-family:'Josefin Sans',sans-serif;background:#F0F9FF;padding:40px}}h1{{color:{N};margin:0 0 24px;font-size:30px}}.g{{display:grid;grid-template-columns:repeat(4,1fr);gap:20px}}.c{{background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:22px}}.big{{display:flex;justify-content:center;padding:10px 0 18px}}.big svg{{width:150px;height:150px}}.lock,.dark{{display:flex;align-items:center;gap:10px;padding:12px;border-radius:8px;font-weight:700;font-size:24px;color:{N}}}.dark{{background:{N};color:#fff;margin-top:8px}}p{{margin:14px 0 0;color:#475569;font-size:16px;text-align:center}}b{{color:{B}}}</style></head><body><h1>Gel Abor logo options</h1><div class="g">{cards}</div></body></html>'''
open('options.html','w').write(html)
