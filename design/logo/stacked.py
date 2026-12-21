import re
ic=open('gelabor-mark.svg').read()
inner=re.sub(r'^<svg[^>]*>|</svg>$','',ic)
def svg(navy='#0B2239', blue='#0369A1'):
    i=inner.replace('#0B2239',navy).replace('#0369A1',blue)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" width="240" height="150" fill="none" stroke-linecap="round" stroke-linejoin="round">
<g transform="translate(72 8) scale(2.4)">{i}</g>
<text x="120" y="132" text-anchor="middle" font-family="Josefin Sans" font-weight="700" font-size="44" fill="{navy}">Gel Abor</text></svg>'''
open('gelabor-logo-stacked.svg','w').write(svg())
open('gelabor-logo-stacked-white.svg','w').write(svg('#FFFFFF','#38BDF8'))
pg=lambda sv,bg: f'<!DOCTYPE html><html><head><link href="https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@700&display=swap" rel="stylesheet"><style>html,body{{margin:0;background:{bg}}}svg{{display:block;width:1200px;height:750px}}</style></head><body>{sv}</body></html>'
open('st-a.html','w').write(pg(svg(),'transparent'));open('st-b.html','w').write(pg(svg(),'#fff'));open('st-c.html','w').write(pg(svg('#FFFFFF','#38BDF8'),'transparent'));open('st-d.html','w').write(pg(svg('#FFFFFF','#38BDF8'),'#0B2239'))
