"""Create a byte-reproducible ZIP with a root manifest and a checksum file."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo

root=Path(__file__).resolve().parents[1]
dist=root/'dist'
ext=dist/'extension'
version=json.loads((root/'package.json').read_text(encoding='utf8'))['version']
files={'LICENSE','worker.js','manifest.json','popup.html','popup.js','popup.css',
       'studio.html','studio.js','studio.css',*(f'icon{x}.png' for x in (16,32,48,128))}
if {x.name for x in ext.iterdir()}!=files:
    raise SystemExit('Unexpected extension contents. Build from a clean checkout.')
archive=dist/f'ScrollSail-{version}-chromium.zip'
with ZipFile(archive,'w') as bundle:
    for name in sorted(files):
        # Store the small, minified files directly so zlib versions cannot
        # affect the release checksum. Omit host metadata and absolute paths.
        info=ZipInfo(name,date_time=(2026,1,1,0,0,0))
        info.create_system=3
        info.external_attr=0o100644<<16
        bundle.writestr(info,(ext/name).read_bytes())
digest=''.join(sha256(file.read_bytes()).hexdigest()+'  '+file.name+'\n'
               for file in (dist/'ScrollSail.html',archive))
(dist/'SHA256SUMS.txt').write_bytes(digest.encode('ascii'))
print(digest,end='')
