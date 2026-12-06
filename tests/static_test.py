from pathlib import Path
from bs4 import BeautifulSoup
import json
import re
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'index.html').read_text(encoding='utf-8')
soup=BeautifulSoup(html,'html.parser')
ids=[e.get('id') for e in soup.select('[id]')]
assert len(ids)==len(set(ids)), 'IDs duplicados no HTML'
js=(ROOT/'src/app.js').read_text(encoding='utf-8')
refs=set(re.findall(r"\$\('([^']+)'\)",js))
missing=sorted(refs-set(ids))
assert not missing, f'IDs referenciados no JavaScript mas ausentes no HTML: {missing}'
views={e.get('id') for e in soup.select('.view')}
nav={e.get('data-view') for e in soup.select('[data-view]')}
assert nav <= {v.replace('view-','') for v in views}, f'Views sem seção correspondente: {nav-views}'
for path in ['src/styles.css','src/app.js','src/storage.js','manifest.webmanifest','sw.js','icons/icon.svg','README.md']:
    assert (ROOT/path).is_file(), f'Arquivo ausente: {path}'
css=(ROOT/'src/styles.css').read_text(encoding='utf-8')
assert '@media(max-width:760px)' in css and '@media(max-width:480px)' in css
assert 'prefers-reduced-motion' in css
assert 'aria-live="polite"' in html and '<dialog' in html
manifest=json.loads((ROOT/'manifest.webmanifest').read_text(encoding='utf-8'))
assert manifest['display']=='standalone' and len(manifest['icons'])>=2
for icon in ['icons/icon-192.png','icons/icon-512.png']:
    assert (ROOT/icon).is_file()
print(f'Static checks passed: {len(ids)} unique IDs, {len(refs)} direct JS element references, {len(views)} views, responsive breakpoints, accessibility hooks and required files.')
