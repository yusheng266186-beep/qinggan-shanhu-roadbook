"""One public, keyless AMap URI contract for all generated links and editions."""
import html
import re
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode

SOURCE='qinggan-shanhu-roadbook'
HOSTS={'uri.amap.com','www.amap.com','ditu.amap.com','amap.com'}
PATHS={'/search','/marker','/navigation','/poidetail'}

def normalize_url(raw, launch=True):
    try: u=urlsplit(raw)
    except ValueError:return raw
    if u.scheme!='https' or u.netloc.lower() not in HOSTS:return raw
    q=dict(parse_qsl(u.query,keep_blank_values=True))
    match=re.fullmatch(r'/place/([A-Za-z0-9]+)',u.path)
    if match:
        q={'poiid':match[1]};path='/marker'
    elif u.hostname=='uri.amap.com' and u.path.rstrip('/') in PATHS:path=u.path.rstrip('/')
    else:return raw
    q.update(src=SOURCE,callnative='1' if launch else '0')
    return urlunsplit(('https','uri.amap.com',path,urlencode(q),'')).replace('+','%20')

def search_link(query,city):
    return normalize_url('https://uri.amap.com/search?'+urlencode({'keyword':query,'city':city}))

def normalize_html_links(document):
    def rewrite(match):
        raw=html.unescape(match[2]);normalized=normalize_url(raw)
        return match[0] if raw==normalized else match[1]+html.escape(normalized,quote=True)+match[3]
    return re.sub(r'(<a\b[^>]*?\bhref=")([^"]+)(")',rewrite,document,flags=re.I)
