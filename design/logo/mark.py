B='#0369A1'; N='#0B2239'; L='#7DD3FC'
def fig(c, ph, arc):
    return (f'<circle cx="17" cy="12.6" r="3.3" fill="{c}"/>'
     f'<path d="M13.4 19.6 Q17 16.4 20.6 19.6 L19.4 30 L14.6 30 Z" fill="{c}"/>'
     f'<path d="M20 19.4 C22.4 17.6 23.6 15.2 24.4 12.4" stroke="{c}" stroke-width="2.5"/>'
     f'<path d="M14 20.2 C12.6 22 11.8 23.6 11.4 25.6" stroke="{c}" stroke-width="2.3"/>'
     f'<rect x="22.6" y="6.6" width="3.6" height="5.8" rx="0.9" fill="{ph}" transform="rotate(14 24.4 9.5)"/>'
     f'<path d="M28.4 6.4 q1.8 1.9 1 4.3" stroke="{arc}" stroke-width="1.5"/>'
     f'<path d="M30.6 4.1 q3.2 3.4 1.6 7.8" stroke="{arc}" stroke-width="1.5"/>')
def waves(y, c, w=2.2):
    return f'<path d="M3 {y} q3.1 -2 6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0 t6.2 0" stroke="{c}" stroke-width="{w}"/>'
hdr='xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-linejoin="round"'
# round app mark: blue disc, white figure, water fills bottom
disc=(f'<svg {hdr}><defs><clipPath id="c"><circle cx="20" cy="20" r="20"/></clipPath></defs><g clip-path="url(#c)"><rect width="40" height="40" fill="{B}"/>'
 + fig('#fff','#fff','#BAE6FD') +
 f'<path d="M0 29.4 q3.3 -2.1 6.6 0 t6.6 0 t6.6 0 t6.6 0 t6.6 0 t6.6 0 V40 H0 Z" fill="#0284C7"/>'
 + waves(29.4,'#fff',2) + waves(34.2,L,2) + '</g></svg>')
# plain mark: navy figure, blue phone, waves
plain=(f'<svg {hdr}>' + fig(N,B,B) + waves(29.4,B,2.4) + waves(34.4,L,2.4) + '</svg>')
white=plain.replace(N,'#FFFFFF')
for n,s in [('mark-round',disc),('mark',plain),('mark-white',white)]: open(f'gelabor-{n}.svg','w').write(s)
html=f'''<!DOCTYPE html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@600;700&display=swap" rel="stylesheet"><style>body{{margin:0;font-family:'Josefin Sans';background:#F0F9FF;padding:36px;color:{N}}}.r{{display:flex;gap:22px;align-items:center;flex-wrap:wrap}}.c{{background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:26px;display:flex;align-items:center;gap:14px}}.d{{background:{N};color:#fff}}span{{font-weight:700;font-size:30px}}small{{display:block;margin-top:26px;color:#64748B;font-size:15px}}</style></head><body>
<div class="r"><div class="c">{disc.replace('<svg ','<svg width="180" height="180" ')}</div><div class="c">{plain.replace('<svg ','<svg width="180" height="180" ')}</div>
<div class="c">{disc.replace('<svg ','<svg width="44" height="44" ')}<span>Gel Abor</span></div><div class="c d">{white.replace('<svg ','<svg width="44" height="44" ')}<span>Gel Abor</span></div>
<div class="c">{disc.replace('<svg ','<svg width="32" height="32" ')}{disc.replace('<svg ','<svg width="20" height="20" ')}{disc.replace('<svg ','<svg width="16" height="16" ')}</div></div></body></html>'''
open('final.html','w').write(html)
import urllib.parse
open('/tmp/disc_uri.txt','w').write("data:image/svg+xml,"+urllib.parse.quote(disc,safe=" =:/'\",.-"))
