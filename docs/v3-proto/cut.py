import sys, glob, os
from rembg import remove, new_session
from PIL import Image
s = new_session('isnet-general-use')
root=sys.argv[1]; out=sys.argv[2]
for army in sorted(os.listdir(root)):
    for f in sorted(glob.glob(f'{root}/{army}/*.png')):
        role=os.path.basename(f).split('-')[0]
        im = Image.open(f).convert('RGBA')
        r = remove(im, session=s, post_process_mask=True)
        bb = r.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox()
        if bb: r = r.crop(bb)
        h=384; w=round(r.width*h/r.height)
        r=r.resize((w,h), Image.LANCZOS)
        p=os.path.join(out, f'{army}-{role}.webp')
        r.save(p, 'WEBP', quality=90, method=6)
        print(p, r.size, flush=True)
