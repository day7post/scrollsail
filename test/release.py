"""Check untrusted release archives without extracting them."""
import base64
import hashlib
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

root=Path(__file__).resolve().parents[1]
folder=Path(sys.argv[1]) if len(sys.argv)>1 else root/'dist'
package=json.loads((root/'package.json').read_text(encoding='utf8'))
version=package['version']
assert not package.get('dependencies')
archive=folder/f'ScrollSail-{version}-chromium.zip'
offline=folder/'ScrollSail.html'
sums=(folder/'SHA256SUMS.txt').read_bytes()
assert sums==b''.join(hashlib.sha256(f.read_bytes()).hexdigest().encode('ascii')+b'  '+
                    f.name.encode('ascii')+b'\n' for f in [offline,archive])
html=offline.read_bytes().decode('utf8')
assert '@@' not in html and '\r' not in html
csp=re.findall(r'http-equiv="Content-Security-Policy" content="([^"]+)"',html)
assert len(csp)==1
policy=csp[0]
for directive in ('connect-src','object-src','default-src','base-uri','frame-src','form-action'):
    assert directive+" 'none';" in policy
assert "unsafe-" not in policy
parts={}
for tag in ['style','script']:
    (inline,)=re.findall('<'+tag+'>(.+?)</'+tag+'>',html,flags=re.S)
    digest=hashlib.sha256(inline.encode()).digest()
    assert tag+"-src 'sha256-"+base64.b64encode(digest).decode()+"';" in policy
    parts[tag]=inline.encode('utf8')
assert not re.search(r'<(iframe|embed|object|form)\b|\b(?:src|href)="(?:https?:|//)|\son\w+=',html,re.I)
assert offline.stat().st_size<150_000
with ZipFile(archive) as z:
    expected={'LICENSE','manifest.json','worker.js','popup.js','popup.css','popup.html',
              'studio.html','studio.js','studio.css',*(f'icon{n}.png' for n in [16,32,48,128])}
    assert sorted(z.namelist())==sorted(expected)
    assert all(f.file_size<200_000 and f.external_attr>>16==0o100644 for f in z.infolist())
    assert z.testzip() is None
    m=json.loads(z.read('manifest.json'))
    assert m['manifest_version']==3 and m['version']==version
    assert sorted(m['permissions'])==['activeTab','scripting']
    assert not {'host_permissions','optional_host_permissions','optional_permissions','web_accessible_resources',
                'content_scripts','externally_connectable','update_url'} & set(m)
    assert "connect-src 'none'" in m['content_security_policy']['extension_pages']
    for n in [16,32,48,128]:
        icon=z.read(m['icons'][str(n)])
        assert icon.startswith(b'\x89PNG\r\n\x1a\n') and icon[16:24]==n.to_bytes(4,'big')*2
    assert z.read('studio.js')==parts['script'] and z.read('studio.css')==parts['style']
    for name in expected:
        if name.endswith('.js'):
            assert not re.search(rb'\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|indexedDB|localStorage|sessionStorage|eval)\b',z.read(name)),name
        if name.endswith(('.html','.css')):
            assert not re.search(rb'(?:src=|href=|url\()[\s"\x27]*(?:https?:|//)',z.read(name)),name
    assert z.read('LICENSE')==(root/'LICENSE').read_bytes()
print(f'PASS {version}, CSP hashes, checksums, icons, 2 runtime grants, identical editor, no remote assets')
