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
        tag=match[0]
        href=re.search(r'\bhref="([^"]+)"',tag,flags=re.I)
        if not href:return tag
        raw=html.unescape(href[1]);normalized=normalize_url(raw)
        u=urlsplit(normalized)
        if u.scheme!='https' or u.hostname!='uri.amap.com' or u.path not in PATHS:return tag
        tag=tag[:href.start(1)]+html.escape(normalized,quote=True)+tag[href.end(1):]
        tag=re.sub(r'\s+target\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)','',tag,flags=re.I)
        return tag[:-1]+' target="_self">'
    return re.sub(r'<a\b[^>]*>',rewrite,document,flags=re.I)
