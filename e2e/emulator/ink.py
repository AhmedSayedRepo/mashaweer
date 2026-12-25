"""Where the white text sits inside each of our notification's views: proof of right-to-left alignment."""
import re, sys
import xml.etree.ElementTree as ET
from PIL import Image

img = Image.open(sys.argv[2]).convert('RGB')
px = img.load()
for node in ET.parse(sys.argv[1]).iter('node'):
    name = node.get('resource-id', '').split('/')[-1]
    if not name.startswith('notify_'):
        continue
    l, t, r, b = map(int, re.findall(r'\d+', node.get('bounds')))
    cols = [x for x in range(l, min(r, img.width)) if any(px[x, y][0] > 150 for y in range(t, min(b, img.height)))]
    ink = f'leftgap={cols[0] - l} rightgap={r - 1 - cols[-1]}' if cols else 'no ink'
    print(f'VIEW {name} x={l}..{r} y={t}..{b} {ink} text={node.get("text", "")[:60]}')
