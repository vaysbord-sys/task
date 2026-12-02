import sys, json, os, numpy as np, onnxruntime as ort
from PIL import Image
from scipy import ndimage as nd
S, OUT = sys.argv[1], sys.argv[2]
sess = ort.InferenceSession(S + '/vfx/isnet.onnx', providers=['CPUExecutionProvider'])
iname = sess.get_inputs()[0].name
sheet = Image.open(S + '/vfx/raw/sheet.png').convert('RGB'); W, H = sheet.size
cells = json.load(open(S + '/v5/vfx-cells.json'))['cells']
cw, ch = W / 5, H / 3; os.makedirs(OUT, exist_ok=True)
prev = Image.new('RGBA', (W, H), (34, 38, 54, 255))
im = np.asarray(sheet).astype(np.float32) / 255
k = 4; sm = im[::k, ::k]; mask = np.ones(sm.shape[:2], np.float32)
for it in range(6):
    num = np.stack([nd.gaussian_filter(sm[..., c] * mask, 14) for c in range(3)], -1)
    den = nd.gaussian_filter(mask, 14)[..., None] + 1e-6; bg = num / den
    mask = nd.binary_erosion((np.sqrt(((sm - bg) ** 2).sum(-1)) < 0.07), iterations=1).astype(np.float32)
BG = np.stack([nd.zoom(bg[..., c], (H / bg.shape[0], W / bg.shape[1]), order=1) for c in range(3)], -1)[:H, :W]
GLOW_ONLY = {'fx_cleave'}; MODEL_ONLY = {'fx_pierce','fx_shieldwall','fx_stomp','fx_smoke','fx_dragon','fx_wind','fx_incense','fx_bullseye'}
for c in cells:
    x0, y0, x1, y1 = int((c['col']-1)*cw), int((c['row']-1)*ch), int(c['col']*cw), int(c['row']*ch)
    tile = sheet.crop((x0, y0, x1, y1)); tw, th = tile.size
    x = np.asarray(tile.resize((1024, 1024), Image.BICUBIC)).astype(np.float32) / 255
    x = (x - 0.5) / 1.0
    out = sess.run(None, {iname: x.transpose(2, 0, 1)[None]})[0][0, 0]
    m = (out - out.min()) / (out.max() - out.min() + 1e-8)
    am = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((tw, th), Image.BICUBIC)).astype(np.float32) / 255
    ti = im[y0:y1, x0:x1]; tb = BG[y0:y1, x0:x1]
    up = np.clip(ti - tb, 0, None).max(-1)                     # extra light over the background
    ag = np.clip((up - 0.10) / 0.28, 0, 1)
    a = ag if c['id'] in GLOW_ONLY else (am if c['id'] in MODEL_ONLY else np.maximum(am, ag))
    unmix = np.clip((ti - (1 - a[..., None]) * tb) / np.maximum(a[..., None], 1e-3), 0, 1)
    UNMIX = np.where((am < 0.5)[..., None], unmix, ti)
    # keep components that reach the centre or are big; fade edges
    lb, n = nd.label(a > 0.2); hh, ww = a.shape
    keep = set(np.unique(lb[int(hh*.25):int(hh*.75), int(ww*.25):int(ww*.75)])) - {0}
    if n: 
        sz = nd.sum(a > 0.2, lb, range(1, n+1)); keep |= {i for i, s in enumerate(sz, 1) if s > 0.004 * a.size}
    a = a * nd.binary_dilation(np.isin(lb, list(keep)), iterations=4)
    yy, xx = np.mgrid[0:hh, 0:ww]; e = np.minimum.reduce([xx, yy, ww-1-xx, hh-1-yy]).astype(np.float32)
    a *= np.clip(e / 5, 0, 1)
    if c['id']=='fx_thunder': a[int(hh*.86):,:]=0
    if c['id']=='fx_volley': a[:, :int(ww*.09)]=0
    rgb = UNMIX * 255
    img = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA')
    bb = img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox() or (0, 0, tw, th)
    cr = img.crop(bb); side = max(cr.size) + 8; can = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    can.paste(cr, ((side - cr.size[0]) // 2, (side - cr.size[1]) // 2))
    can.resize((256, 256), Image.LANCZOS).save(f"{OUT}/{c['id']}.webp", 'WEBP', quality=90, method=6)
    prev.alpha_composite(img, (x0, y0)); print(c['id'], bb)
prev.save(S + '/vfx/preview5.png')
