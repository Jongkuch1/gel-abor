B='#0369A1'; N='#0B2239'
H='xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-linejoin="round"'
wave=lambda y,c=B,w=2.6: f'<path d="M5 {y} c2.4 -1.9 4.6 -2.1 7.2 -0.2 c2.5 1.8 4.9 1.7 7.4 -0.1 c2.6 -1.9 4.8 -1.8 7.3 0.1 c2.4 1.8 4.7 1.6 7.4 -0.3" stroke="{c}" stroke-width="{w}"/>'
opts=[
 ('A person above the water', f'<svg {H}><circle cx="20" cy="10.5" r="4.3" fill="{N}"/><path d="M12.2 27.6 c0.4 -6.6 3.2 -10.4 7.9 -10.4 c4.6 0 7.5 3.8 7.8 10.4" stroke="{N}" stroke-width="3.2"/>'+wave(31.5)+'</svg>'),
 ('Hand up, waving', f'<svg {H}><circle cx="16" cy="12.4" r="4" fill="{N}"/><path d="M9.6 28.4 c0.2 -5.8 2.6 -9.2 6.4 -9.2 c2.2 0 3.8 1 4.9 2.8 c1.6 -2.4 3.4 -6.4 4.4 -11.4" stroke="{N}" stroke-width="3.2"/>'+wave(32)+'</svg>'),
 ('Person with a phone', f'<svg {H}><circle cx="16" cy="12.4" r="4" fill="{N}"/><path d="M9.6 28.4 c0.2 -5.8 2.6 -9.2 6.4 -9.2 c2.2 0 3.8 1 4.9 2.8 c1.4 -2 2.6 -4.6 3.2 -7.4" stroke="{N}" stroke-width="3.2"/><rect x="23.2" y="5" width="4.4" height="6.8" rx="1.2" fill="{B}" transform="rotate(10 25.4 8.4)"/>'+wave(32)+'</svg>'),
]
cards=''
for i,(t,s) in enumerate(opts,1):
    open(f'simple-{i}.svg','w').write(s)
    big=s.replace('<svg ','<svg width="150" height="150" ',1); sm=s.replace('<svg ','<svg width="40" height="40" ',1); tiny=s.replace('<svg ','<svg width="18" height="18" ',1)
    cards+=f'<div class="c"><div class="n">{chr(64+i)}</div><div class="big">{big}</div><div class="lock">{sm}<span>Gel Abor</span>{tiny}</div><p>{t}</p></div>'
# wordmark option
wm=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 64" width="300" height="87" fill="none" stroke-linecap="round"><text x="8" y="40" font-family="Josefin Sans" font-weight="700" font-size="40" fill="{N}">Gel Abor</text><path d="M104 52 c6 -4.6 11.6 -5 18 -0.4 c6.2 4.4 12 4.2 18 -0.2 c6.4 -4.6 12 -4.4 18 0.2 c6 4.4 11.4 4 17.6 -0.6" stroke="{B}" stroke-width="4"/></svg>'''
open('simple-wordmark.svg','w').write(wm)
cards+=f'<div class="c"><div class="n">D</div><div class="big" style="padding:46px 0 52px">{wm}</div><p>Just the name, with a hand-drawn wave</p></div>'
html=f'''<!DOCTYPE html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>body{{margin:0;font-family:'Josefin Sans';background:#fff;padding:34px;color:{N}}}h1{{margin:0 0 22px;font-size:28px}}.g{{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}}.c{{position:relative;border:1px solid #E2E8F0;border-radius:12px;padding:22px}}.n{{position:absolute;top:14px;left:16px;font-weight:700;color:#94A3B8;font-size:18px}}.big{{display:flex;justify-content:center;padding:6px 0 16px}}.lock{{display:flex;align-items:center;gap:8px;justify-content:center;font-weight:700;font-size:22px}}.lock svg:last-child{{margin-left:14px}}p{{margin:14px 0 0;text-align:center;color:#475569}}</style></head><body><h1>Simpler Gel Abor logos</h1><div class="g">{cards}</div></body></html>'''
open('simple.html','w').write(html)
