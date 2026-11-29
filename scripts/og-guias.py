# Gera as imagens de compartilhamento (Open Graph, 1200x630) dos guias em public/img/guias/og/.
# Uso (na raiz do repositório):
#   node --experimental-strip-types --no-warnings scripts/guias-json.mjs > /tmp/guias.json
#   FONTES=/pasta/com/as/fontes python3 scripts/og-guias.py /tmp/guias.json
# FONTES precisa ter Sora_700Bold.ttf e Figtree_600SemiBold.ttf (Google Fonts, licença OFL).
# Requer Pillow (pip install pillow).
import os, sys
from PIL import Image, ImageDraw, ImageFont
F=os.environ.get('FONTES', 'fontes')
sora=os.path.join(F,'Sora_700Bold.ttf')
fig=os.path.join(F,'Figtree_600SemiBold.ttf')
logo=Image.open('scripts/og-logo.png').convert('RGBA')
BG=(8,10,16);LIME=(195,234,92);TXT=(243,245,250);T2=(199,206,223)
def wrap(d,text,font,maxw):
  words=text.split();lines=[];cur=''
  for w in words:
    t=(cur+' '+w).strip()
    if d.textlength(t,font=font)<=maxw: cur=t
    else: lines.append(cur);cur=w
  lines.append(cur);return lines
def rounded(im,r):
  m=Image.new('L',im.size,0);ImageDraw.Draw(m).rounded_rectangle((0,0,im.width,im.height),r,fill=255)
  out=im.convert('RGBA');out.putalpha(m);return out
def make(out,title,kicker,shot):
  W,H=1200,630
  im=Image.new('RGB',(W,H),BG);d=ImageDraw.Draw(im)
  # painel lima à direita com print
  d.rounded_rectangle((760,40,W+80,H-40),48,fill=LIME)
  if shot:
    s=Image.open(shot).convert('RGB')
    phone = s.height>s.width
    if phone:
      tw=250; s=s.resize((tw,round(s.height*tw/s.width)),Image.LANCZOS); s=s.crop((0,0,tw,min(s.height,500)))
      im.paste(rounded(s,28),(845,90),rounded(s,28))
    else:
      th=440; s=s.resize((round(s.width*th/s.height),th),Image.LANCZOS); s=s.crop((0,0,min(s.width,520),th))
      im.paste(rounded(s,24),(810,95),rounded(s,24))
  d.text((64,70),kicker,font=ImageFont.truetype(fig,26),fill=LIME)
  size=58
  while True:
    f=ImageFont.truetype(sora,size);lines=wrap(d,title,f,640)
    if len(lines)<=4 or size<=40: break
    size-=4
  y=125
  for ln in lines:
    d.text((64,y),ln,font=f,fill=TXT);y+=int(size*1.18)
  lg=logo.copy();lh=54;lg=lg.resize((round(lg.width*lh/lg.height),lh),Image.LANCZOS)
  im.paste(lg,(64,H-64-lh),lg)
  d.text((64+lg.width+22,H-64-lh+14),'pitou.com.br/guias',font=ImageFont.truetype(fig,24),fill=T2)
  im.save(out,optimize=True)
import json
data=json.load(open(sys.argv[1]))
for g in data: make(f"public/img/guias/og/{g['slug']}.png",g['titulo'],'Guias para estabelecimentos','public'+g['capa'])
make('public/img/guias/og/guias.png','Guias práticos para o delivery do seu estabelecimento','Guias para estabelecimentos','public/img/guias/quadro-de-pedidos.webp')
