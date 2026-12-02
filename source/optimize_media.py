"""Prepare immutable responsive display variants; normal build stays stdlib-only."""
import hashlib,json
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parent
manifest=json.loads((ROOT/'delivery-media.json').read_text())
out=ROOT/'assets/responsive';out.mkdir(parents=True,exist_ok=True)
records={}
for item in manifest['images']:
    image=Image.open(ROOT/item['file']).convert('RGB');w,h=image.size
    variants=[]
    for width,quality in [(480,84),(960,86),(1440,88)]:
        width=min(width,w)
        if any(v['width']==width for v in variants):continue
        size=(width,round(h*width/w));resized=image.resize(size,Image.Resampling.LANCZOS)
        name=f'{item["id"]}-{width}.webp';resized.save(out/name,quality=quality,method=6)
        content=(out/name).read_bytes();variants.append({'width':width,'height':size[1],'file':'assets/responsive/'+name,'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest()})
    lite_width=min(960,w);lite=image.resize((lite_width,round(h*lite_width/w)),Image.Resampling.LANCZOS)
    name=item['id']+'-lite.webp';lite.save(out/name,quality=78,method=6)
    body=(out/name).read_bytes()
    records[item['id']]={'variants':variants,'lite':{'file':'assets/responsive/'+name,'width':lite.width,'height':lite.height,'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest()}}
art=Image.open(ROOT/'map-data/atlas-watercolor.webp').convert('RGB')
for name,width,quality in [('atlas-preview.webp',320,60),('atlas-lite.webp',1100,83)]:
    art.resize((width,round(art.height*width/art.width)),Image.Resampling.LANCZOS).save(ROOT/'map-data'/name,quality=quality,method=6)
(ROOT/'responsive-media.json').write_text(json.dumps({'method':'Pillow WebP, Lanczos resize. Full-resolution originals retained for galleries and high-quality download.','images':records},ensure_ascii=False,indent=2)+'\n')
print('Prepared',len(records),'responsive sets; original photos unchanged.')
