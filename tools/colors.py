"""場所の色を、その場所の写真とイラストから取る。

使い方: python3 tools/colors.py   → src/data/colors.json を書き直す

このサイトの地の色は、人が選んだ色ではない。頁に載っている写真やイラストそのものから取る。
  - 一枚ごとに、主な色（減色した上位の色）の色相と鮮やかさを測り、
  - 色相はそのまま、明るさと鮮やかさだけを決まった幅に揃える
    ground … 地。明るく淡い（文字の墨がどの地でも 4.5 以上で読めるように L* を高く揃える）
    deep   … 差し色。同じ色相の暗い色（地の上で 4.5 以上）
  - 旅の色は、その旅の表紙の写真（src/data/curation.json の covers）の色
    （記事の写真を全部混ぜると、どの旅も同じ灰色がかった砂色に落ちたため）
画像を足したり差し替えたりしたら流し直す。
"""
import json, math, os, re, glob
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')

# ---- 色の変換（sRGB <-> CIE Lab, D65） -------------------------------------------
def srgb_to_lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - 0.055) * 255

M = np.array([[0.4124564, 0.3575761, 0.1804375],
              [0.2126729, 0.7151522, 0.0721750],
              [0.0193339, 0.1191920, 0.9503041]])
Minv = np.linalg.inv(M)
WHITE = np.array([0.95047, 1.0, 1.08883])

def f(t):
    d = 6 / 29
    return np.where(t > d ** 3, np.cbrt(t), t / (3 * d * d) + 4 / 29)

def finv(t):
    d = 6 / 29
    return np.where(t > d, t ** 3, 3 * d * d * (t - 4 / 29))

def rgb_to_lab(rgb):
    xyz = srgb_to_lin(np.asarray(rgb, float)) @ M.T / WHITE
    fx, fy, fz = f(xyz[..., 0]), f(xyz[..., 1]), f(xyz[..., 2])
    return np.stack([116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)], -1)

def lab_to_rgb(lab):
    L, a, b = lab
    fy = (L + 16) / 116
    xyz = np.array([finv(fy + a / 500), finv(fy), finv(fy - b / 200)]) * WHITE
    return lin_to_srgb(Minv @ xyz)

def lch(L, C, h):
    """色相を保ったまま、sRGB に収まるところまで鮮やかさを下げる"""
    for _ in range(40):
        rgb = lab_to_rgb((L, C * math.cos(h), C * math.sin(h)))
        lin = Minv @ (np.array([finv((L + 16) / 116 + C * math.cos(h) / 500), finv((L + 16) / 116),
                                 finv((L + 16) / 116 - C * math.sin(h) / 200)]) * WHITE)
        if (lin >= -1e-4).all() and (lin <= 1 + 1e-4).all():
            break
        C *= 0.92
    return '#%02x%02x%02x' % tuple(int(round(v)) for v in np.clip(rgb, 0, 255))

def luminance(hexc):
    rgb = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)], float)
    lin = srgb_to_lin(rgb)
    return float(0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2])

def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)

# ---- 一枚の色 -------------------------------------------------------------------
def measure(path):
    """その絵で「いちばん色を運んでいる色相」と、その鮮やかさを返す。
    画素を色相で16の束に分け、鮮やかさの合計がいちばん大きい束（と両隣）を選ぶ。
    減色の上位を取るやり方だと、空のように一面に広がる色に引っぱられ、
    ペトラの砂岩より空の青が勝ってしまったため、こうした。"""
    im = Image.open(path).convert('RGB')
    im.thumbnail((72, 72))
    arr = np.asarray(im, float)
    lab = rgb_to_lab(arr.reshape(-1, 3))
    # 上の三分の一（たいてい空）は軽く見る。空の青が、町や岩の色に勝ってしまうので
    rows = np.repeat(np.arange(arr.shape[0]), arr.shape[1])
    vw = np.where(rows < arr.shape[0] / 3, 0.35, 1.0)
    Cp = np.hypot(lab[:, 1], lab[:, 2])
    hp = np.arctan2(lab[:, 2], lab[:, 1])
    keep = Cp >= 6
    if keep.sum() < len(Cp) * 0.04:          # ほぼ無彩色（白黒の絵など）
        return 0.0, 0.0
    Ck, hk, vk = np.minimum(Cp[keep], 60), hp[keep], vw[keep]
    bins = ((hk + math.pi) / (2 * math.pi) * 16).astype(int) % 16
    weight = np.bincount(bins, weights=Ck * vk, minlength=16)
    best = int(np.argmax(weight + 0.5 * (np.roll(weight, 1) + np.roll(weight, -1))))
    sel = np.isin(bins, [(best - 1) % 16, best, (best + 1) % 16])
    hx, hy = (Ck[sel] * np.cos(hk[sel])).sum(), (Ck[sel] * np.sin(hk[sel])).sum()
    share = sel.sum() / len(Cp)              # その色相が絵のどれだけを占めるか
    return math.atan2(hy, hx), float(np.percentile(Ck[sel], 70)) * min(1.0, 0.45 + share)

INK = '#221c24'      # 墨。lorienbacket さんの線画の色に寄せた、赤紫を帯びた黒
INK2 = '#4f4651'     # 二番目の墨（説明・日付）

def palette(h, C):
    ground = lch(91, min(max(C * 0.42, 3), 20), h)
    shade = lch(84, min(max(C * 0.5, 4), 24), h)      # 地の一段暗い色（枠・帯）
    deep = lch(33, min(max(C * 0.9, 14), 44), h)
    # 文字の読みやすさの確認（どれか割ったら止める）
    assert contrast(INK, ground) >= 12, (ground, contrast(INK, ground))
    assert contrast(INK2, ground) >= 6, (ground, contrast(INK2, ground))
    assert contrast(INK2, shade) >= 4.5, (shade, contrast(INK2, shade))
    assert contrast(deep, ground) >= 4.5, (deep, ground, contrast(deep, ground))
    return {'ground': ground, 'shade': shade, 'deep': deep}

def mix(entries):
    """(h, C, 重み) の列を混ぜる"""
    x = sum(w * C * math.cos(h) for h, C, w in entries)
    y = sum(w * C * math.sin(h) for h, C, w in entries)
    tw = sum(w for _, _, w in entries) or 1
    return math.atan2(y, x), math.hypot(x, y) / tw

def main():
    out = {'ink': INK, 'ink2': INK2, 'images': {}, 'trips': {}}
    srcs = set()
    for kind in ('photo', 'illust'):
        for it in json.load(open(os.path.join(ROOT, 'content/gallery', kind + '.json'), encoding='utf-8')):
            srcs.add(it['src'])
    home = json.load(open(os.path.join(ROOT, 'content/pages/home.json'), encoding='utf-8'))
    srcs.add(home['hero']['src'])
    novels = json.load(open(os.path.join(ROOT, 'content/pages/novels.json'), encoding='utf-8'))
    for b in novels['books']:
        srcs.add(b['cover']['src'])
    trip_imgs = {}
    for p in sorted(glob.glob(os.path.join(ROOT, 'content/posts/*.html'))):
        s = open(p, encoding='utf-8').read()
        trip = re.search(r'^trip:\s*(\S+)', s, re.M).group(1)
        for src in re.findall(r'<img[^>]+src="([^"]+)"', s):
            if src.startswith('/'):
                srcs.add(src)
                trip_imgs.setdefault(trip, []).append(src)
    measured = {}
    for src in sorted(srcs):
        path = os.path.join(PUB, src.lstrip('/'))
        h, C = measure(path)
        measured[src] = (h, C)
        out['images'][src] = palette(h, C)
    cur = json.load(open(os.path.join(ROOT, 'src/data/curation.json'), encoding='utf-8'))
    trips = json.load(open(os.path.join(ROOT, 'content/trips.json'), encoding='utf-8'))
    for t in trips:
        cover = cur['covers'][t['slug']]
        out['trips'][t['slug']] = out['images'][cover]
    # 地の色の決まっていない頁（一覧・ギャラリーの入口）の地。lorienbacket さんの線の色相に寄せた、ほとんど色の無い紙
    out['paper'] = palette(math.radians(330), 6)
    json.dump(out, open(os.path.join(ROOT, 'src/data/colors.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('images', len(out['images']), 'trips', len(out['trips']), 'paper', out['paper'])
    for k, v in out['trips'].items():
        print(k, v)

if __name__ == '__main__':
    main()
