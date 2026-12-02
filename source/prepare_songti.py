"""Prepare the site's OFL Songti subset. Authoring utility, not a build dependency."""
import hashlib,json,unicodedata
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont
ROOT=Path(__file__).resolve().parent
paths=[p for p in ROOT.rglob('*') if p.is_file() and p.suffix in {'.html','.json','.py','.js','.css'} and not {'qa-runtime','fonts','exports'}.intersection(p.relative_to(ROOT).parts) and not p.name.startswith(('qa-','preview-','smoke-','publish_','sync_'))]
text=''.join(p.read_text() for p in paths)
requested={ord(c) for c in text if not unicodedata.category(c).startswith('C')}|set(range(32,127))|set(range(160,256))|{0x3000,0x3001,0x3002,0xFF0C,0xFF1A,0xFF1B,0xFF01,0xFF1F}
master=ROOT/'fonts/masters/NotoSerifSC-wght.ttf'
original_font=TTFont(master)
original=set(original_font.getBestCmap())
missing=sorted(requested-original)
missing_han=[cp for cp in missing if 0x3400<=cp<=0x9fff]
assert not missing_han,[chr(cp) for cp in missing_han]
outputs=[]
for weight,name in [(400,'songti.woff2'),(600,'songti-semibold.woff2')]:
    font=instantiateVariableFont(TTFont(master),{'wght':weight},inplace=True)
    options=subset.Options();options.flavor='woff2';options.layout_features=['*'];options.name_IDs=['*'];options.name_legacy=True;options.name_languages=['*']
    subsetter=subset.Subsetter(options=options);subsetter.populate(unicodes=requested&original);subsetter.subset(font)
    for record in font['name'].names:
        if record.nameID in {1,4,6,16,17}:
            replacement={1:'Shanhu Songti',4:'Shanhu Songti '+str(weight),6:'ShanhuSongti'+str(weight),16:'Shanhu Songti',17:'Regular' if weight==400 else 'Semibold'}[record.nameID]
            record.string=replacement.encode(record.getEncoding(),errors='replace')
    font.flavor='woff2';target=ROOT/'fonts'/name;font.save(target)
    cmap=set(TTFont(target).getBestCmap());assert (requested&original)<=cmap
    outputs.append({'file':name,'weight':weight,'bytes':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest()})
metadata={'date':'2026-12-02','family':'Shanhu Songti','upstream_family':'Noto Serif SC','source_url':'https://github.com/google/fonts/blob/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf','license':'SIL Open Font License 1.1','license_file':'OFL-NotoSerifSC.txt','master_sha256':hashlib.sha256(master.read_bytes()).hexdigest(),'outputs':outputs,'covered_codepoints':sorted(cmap),'requested_codepoints':len(requested),'missing_han':missing_han,'unsupported_non_han':[{'codepoint':f'U+{cp:04X}','character':chr(cp)} for cp in missing],'coverage_note':'All source content and dynamic UI strings; Latin-1 and supported punctuation included. Unassigned control characters excluded.'}
(ROOT/'fonts/songti-manifest.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:metadata[k] for k in ['outputs','requested_codepoints','missing_han','unsupported_non_han']},ensure_ascii=False))
