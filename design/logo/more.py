B='#0369A1'; B2='#0284C7'; N='#0B2239'; L='#7DD3FC'; W='#fff'
H='xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-linejoin="round"'
def disc(inner, bg=B): return f'<svg {H}><defs><clipPath id="c"><circle cx="20" cy="20" r="20"/></clipPath></defs><g clip-path="url(#c)"><rect width="40" height="40" fill="{bg}"/>{inner}</g></svg>'
def sq(inner, bg=B): return f'<svg {H}><defs><clipPath id="q"><rect width="40" height="40" rx="10"/></clipPath></defs><g clip-path="url(#q)"><rect width="40" height="40" fill="{bg}"/>{inner}</g></svg>'
wv=lambda y,c,w=2: f'<path d="M-2 {y} q3.1 -2 6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0" stroke="{c}" stroke-width="{w}"/>'
opts=[]
# 1 Speaking person: head profile with sound arcs (voice report), water below
opts.append(('Voice from the water', disc(
 f'<path d="M11 30 C11 22 12 15 18 12.5 C23 10.5 27 13.5 27 18 C27 19.5 28.6 21 28.6 21.6 C28.6 22.2 27.2 22.2 27.2 22.8 C27.2 24.6 26.6 25.4 24.4 25.4 L23 25.4 L23 30 Z" fill="{W}"/>'
 f'<path d="M31 15.5 q2 3 0 6" stroke="{L}" stroke-width="1.6"/><path d="M33.6 13 q3.6 5.5 0 11" stroke="{L}" stroke-width="1.6"/>'
 f'<path d="M-2 31 q3.1 -2 6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 V42 H-2Z" fill="{B2}"/>'+wv(31,W)+wv(35.6,L))))
# 2 Hand holding a phone, wave on screen
opts.append(('Hand and phone', disc(
 f'<rect x="14" y="6" width="13" height="22" rx="2.6" fill="{W}"/><rect x="15.8" y="9" width="9.4" height="14" rx="1" fill="{B2}"/>'
 f'<path d="M16.6 17.6 q1.1 -1 2.2 0 t2.2 0 t2.2 0" stroke="{W}" stroke-width="1.3"/><path d="M16.6 20.4 q1.1 -1 2.2 0 t2.2 0 t2.2 0" stroke="{L}" stroke-width="1.3"/>'
 f'<path d="M10 40 C10 32 10.5 27.5 13.6 25 L15 19.5 C15.6 17.8 17.8 18.2 17.6 20 L17.2 24 L26 24 C28.6 24 29.6 26 29.4 28.4 L28.6 40 Z" fill="{N}"/>'
 f'<path d="M30 10 q2 2.2 0.8 5" stroke="{L}" stroke-width="1.5"/><path d="M32.4 7.4 q3.4 3.8 1.4 8.6" stroke="{L}" stroke-width="1.5"/>')))
# 3 Two people: reporter and official, connected by signal over water
opts.append(('Reporter and county', sq(
 f'<circle cx="11" cy="13" r="3" fill="{W}"/><path d="M7.4 26 Q7.6 18.2 11 18.2 Q14.4 18.2 14.6 26 Z" fill="{W}"/>'
 f'<circle cx="29" cy="13" r="3" fill="{L}"/><path d="M25.4 26 Q25.6 18.2 29 18.2 Q32.4 18.2 32.6 26 Z" fill="{L}"/>'
 f'<path d="M15.5 12 q4.5 -4 9 0" stroke="{W}" stroke-width="1.6" stroke-dasharray="0.1 2.6"/>'
 f'<path d="M0 27 q2.5 -1.8 5 0 t5 0 t5 0 t5 0 t5 0 t5 0 t5 0 t5 0 V40 H0Z" fill="{B2}"/>'+wv(27,W,1.8)+wv(32.6,L,1.8))))
# 4 Person inside a water drop
opts.append(('Person in a drop', f'<svg {H}><path d="M20 2.5 C27 11 33 18.5 33 25 A13 13 0 0 1 7 25 C7 18.5 13 11 20 2.5Z" fill="{B}"/>'
 f'<circle cx="20" cy="17.4" r="3.2" fill="{W}"/><path d="M15.6 31 Q15.8 22.4 20 22.4 Q24.2 22.4 24.4 31 Z" fill="{W}"/>'
 f'<path d="M10 30.4 q2.5 -1.7 5 0 t5 0 t5 0 t5 0" stroke="{L}" stroke-width="1.8"/></svg>'))
# 5 Tukul with signal: home that calls out
opts.append(('Home that calls out', disc(
 f'<path d="M7 23 C12 15 16.5 10.5 20 8.5 C23.5 10.5 28 15 33 23 Z" fill="{W}"/><path d="M20 8.6 v-3.2" stroke="{W}" stroke-width="1.8"/>'
 f'<rect x="11" y="23" width="18" height="6" fill="{L}"/><rect x="18" y="24.4" width="4" height="4.6" rx="0.6" fill="{B}"/>'
 f'<path d="M25 5.4 q1.7 1.7 0.8 4" stroke="{L}" stroke-width="1.4"/><path d="M27.4 3.4 q3 3 1.4 7" stroke="{L}" stroke-width="1.4"/>'
 f'<path d="M-2 29 q3.1 -2 6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 V42 H-2Z" fill="{B2}"/>'+wv(29,W)+wv(34,L))))
# 6 Parent and child waving from the water
opts.append(('Parent and child', disc(
 f'<circle cx="15" cy="11.6" r="3.2" fill="{W}"/><path d="M10.6 30 Q10.8 17.4 15 17.4 Q19.2 17.4 19.4 30 Z" fill="{W}"/>'
 f'<path d="M18.6 19 C21 17 22 14 22.4 11" stroke="{W}" stroke-width="2.3"/>'
 f'<circle cx="26.4" cy="18.6" r="2.4" fill="{L}"/><path d="M23.2 30 Q23.4 22.6 26.4 22.6 Q29.4 22.6 29.6 30 Z" fill="{L}"/>'
 f'<path d="M28.8 23.6 C30.6 22.4 31.4 20.6 31.8 18.4" stroke="{L}" stroke-width="1.8"/>'
 f'<path d="M-2 29 q3.1 -2 6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 V42 H-2Z" fill="{B2}"/>'+wv(29,W)+wv(34,L))))
cards=''
for i,(t,s) in enumerate(opts,1):
    open(f'more-{i}.svg','w').write(s)
    big=s.replace('<svg ','<svg width="140" height="140" ',1); sm=s.replace('<svg ','<svg width="40" height="40" ',1); tiny=s.replace('<svg ','<svg width="18" height="18" ',1)
    cards+=f'<div class="c"><div class="n">{i}</div><div class="big">{big}</div><div class="lock">{sm}<span>Gel Abor</span>{tiny}</div><p>{t}</p></div>'
html=f'''<!DOCTYPE html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>body{{margin:0;font-family:'Josefin Sans';background:#F0F9FF;padding:34px;color:{N}}}h1{{margin:0 0 22px;font-size:28px}}.g{{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}}.c{{position:relative;background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:22px}}.n{{position:absolute;top:14px;left:16px;font-weight:700;color:#94A3B8;font-size:18px}}.big{{display:flex;justify-content:center;padding:6px 0 16px}}.lock{{display:flex;align-items:center;gap:10px;justify-content:center;font-weight:700;font-size:22px}}.lock svg:last-child{{margin-left:14px}}p{{margin:12px 0 0;text-align:center;color:#475569}}</style></head><body><h1>More Gel Abor logo options</h1><div class="g">{cards}</div></body></html>'''
open('more.html','w').write(html)
