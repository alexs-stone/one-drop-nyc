from pathlib import Path as P
import os,base64,json
os.chdir(P(__file__).resolve().parent)
out=P('..')
data=json.loads(P('observations.json').read_text())
def b64(p):return base64.b64encode(p.read_bytes()).decode()
fonts=P('fonts')
css=''
for name,weight,sty,file in [('News',400,'normal','newsreader-400'),('News',400,'italic','newsreader-400i'),('Geist',400,'normal','geist-400'),('Geist',500,'normal','geist-500'),('Mono',400,'normal','geist-mono-400')]:
 css+="@font-face{font-family:'%s';font-style:%s;font-weight:%d;src:url(data:font/woff2;base64,%s)format('woff2');font-display:swap}"%(name,sty,weight,b64(fonts/(file+'.woff2')))
plates=['data:image/webp;base64,'+b64(P(name+'.webp')) if P(name+'.webp').exists() else '' for name in ('view','section')]
script=P(os.environ.get('BUNDLE','bundle.js')).read_text()
a=P('index.html').read_text().replace('@FONTS@',css).replace('@CSS@',P('main.css').read_text()).replace('@STILLS@',json.dumps(plates)).replace('@SCRIPT@',script.replace('</script','<\\/script'))
a=a.replace('<!--STATIONS-->','<script>window.CASE_PLATES='+json.dumps({p.stem:'data:image/webp;base64,'+b64(p) for p in sorted(P('plates').glob('*.webp'))})+'</script><!--STATIONS-->')
licenses=[P('LICENSE'),*fonts.glob('OFL*txt')]
body,closing,suffix=a.rpartition('</html>')
assert closing
a=body+'<!--\n'+'\n'.join(p.read_text().replace('--','—') for p in licenses)+'\n-->'+closing+suffix
(out/'One-Drop-Lab.html').write_text(a)
from records import write_stations
write_stations()
