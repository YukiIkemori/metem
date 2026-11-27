#!/usr/bin/env python3
"""旧 tsam.jp（WordPress）の中身を、静的サイトの原稿に移す一度きりの道具。

2026-11-28 に流した。もう流さない（流すと手で直した原稿を上書きする）。

読むもの: raw/*.json（2026-11-27 23:30 UTC に WordPress の REST API から取った写し）
書くもの:
  content/posts/<番号>.html   記事 153 本。頭に --- で挟んだ欄（title・date・modified・trip）。本文は HTML
  content/trips.json          旅の一覧（カテゴリ。記事のある 11 だけ）
  content/gallery/photo.json  写真のギャラリー 52 枚（並びと説明は旧サイトのまま）
  content/gallery/illust.json イラストのギャラリー 74 枚
  content/pages/*.json        表紙のお知らせ・About・Novels の中身
  public/wp-content/uploads/… 画像（旧サイトと同じ道に置く。外から直に張られていても切れない）
  public/images/livedoor/…    昔の livedoor ブログから直に読んでいた画像 58 枚を取り込んだもの
  content/redirects.json      旧 URL → 新 URL（firebase.json に写す）

移すときに変えたこと:
  - コメント（10件）は移さない（オーナー 2026-11-28「コメント10件だけ消す」）
  - 画像は長辺 2000px までに縮め、Exif（撮影地の GPS など）を落とした。向きは Exif のとおりに回してから落とす
  - 本文の画像は、リンク先が原寸ならそちらを使う（旧サイトは 300px の縮小版を貼って原寸へリンクしていた）。
    画像ひとつごとに <figure><img></figure> にし、WordPress のクラス・align・hspace などの飾りは外した
  - 本文の文章には触れていない
"""
import json, re, os, sys, io, html, hashlib, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw')
OUT = os.path.join(ROOT, 'content')
PUB = os.path.join(ROOT, 'public')
CACHE = os.path.join(ROOT, '.cache')
MAX = 2000

def load(name):
    return json.load(open(os.path.join(RAW, name), encoding='utf-8'))

posts = load('posts1.json') + load('posts2.json')
meta = {m['id']: m for m in load('meta1.json') + load('meta2.json')}
cats = {c['id']: c for c in load('cats.json')}
pages = {p['id']: p for p in load('pages.json')}
media = load('media1.json') + load('media2.json') + load('media3.json')
media_by_id = {m['id']: m for m in media}

# ---- 画像を取ってくる ----
fetched = {}  # 元の URL → 置き場所（/wp-content/... や /images/livedoor/...）と寸法

def get(url):
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest())
    if os.path.exists(f):
        return open(f, 'rb').read()
    u = url.replace('http://', 'https://', 1)
    parts = urllib.parse.urlsplit(u)
    u = urllib.parse.urlunsplit(parts._replace(path=urllib.parse.quote(urllib.parse.unquote(parts.path))))
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (site migration)'})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    open(f, 'wb').write(data)
    return data

def local_path(url):
    p = urllib.parse.unquote(urllib.parse.urlsplit(url).path)
    if 'livedoor.blogimg.jp' in url:
        return '/images/livedoor/' + p.split('/')[-1].lower()
    return p  # /wp-content/uploads/2015/11/DSC_0200.jpg

def save_image(url):
    """原寸を取り、縮めて Exif を落として置く。返り値は (道, 幅, 高さ)。"""
    if url in fetched:
        return fetched[url]
    dest = local_path(url)
    data = get(url)
    full = os.path.join(PUB, dest.lstrip('/'))
    os.makedirs(os.path.dirname(full), exist_ok=True)
    ext = dest.rsplit('.', 1)[-1].lower()
    if ext in ('jpg', 'jpeg', 'png', 'gif'):
        im = Image.open(io.BytesIO(data))
        if ext == 'gif' and getattr(im, 'is_animated', False):
            open(full, 'wb').write(data)
            w, h = im.size
        else:
            im = ImageOps.exif_transpose(im)
            if max(im.size) > MAX:
                im.thumbnail((MAX, MAX), Image.LANCZOS)
            w, h = im.size
            if ext in ('jpg', 'jpeg'):
                im.convert('RGB').save(full, 'JPEG', quality=84, optimize=True, progressive=True)
            elif ext == 'png':
                im.save(full, 'PNG', optimize=True)
            else:
                im.save(full)
    else:
        open(full, 'wb').write(data)
        w = h = None
    fetched[url] = (dest, w, h)
    return fetched[url]

SIZE_SUFFIX = re.compile(r'-\d+x\d+(\.\w+)$')

def original_of(url):
    """WordPress の縮小版（-300x169.jpg）から原寸の URL を出す。"""
    if 'tsam.jp/wp-content/uploads' in url:
        return SIZE_SUFFIX.sub(r'\1', url)
    if 'livedoor.blogimg.jp' in url:
        return re.sub(r'-s(\.\w+)$', r'\1', url)
    return url

def best_image(src, href):
    """本文の画像一枚に使う原寸を選ぶ。リンク先が画像ならそれ、なければ src の原寸。取れなければ src。"""
    cands = []
    if href and re.search(r'\.(jpe?g|png|gif)$', href, re.I):
        cands.append(href)
    cands += [original_of(src), src]
    last = None
    for c in dict.fromkeys(cands):
        try:
            return save_image(c)
        except Exception as e:  # noqa
            last = e
    raise RuntimeError(f'画像が取れない: {src} ({last})')

# ---- 本文を整える ----
IMG_LINK = re.compile(r'<a\b[^>]*href="([^"]+)"[^>]*>\s*(<img\b[^>]*>)\s*</a>', re.S)
IMG = re.compile(r'<img\b[^>]*>', re.S)

def attr(tag, name):
    m = re.search(rf'\b{name}="([^"]*)"', tag)
    return html.unescape(m.group(1)) if m else None

def figure(img_tag, href=None):
    src = attr(img_tag, 'src')
    dest, w, h = best_image(src, href)
    alt = attr(img_tag, 'alt') or ''
    # 旧サイトの alt はファイル名か「BlogPaint」ばかりで、説明になっていない。空にする
    if re.fullmatch(r'(BlogPaint|[\w\-]+\.(jpe?g|png|gif)|DSC[_\w]*|IMG[_\w]*|P\d+|[0-9a-f]{8})', alt, re.I):
        alt = ''
    size = f' width="{w}" height="{h}"' if w else ''
    return f'<figure><img src="{dest}" alt="{html.escape(alt)}"{size} loading="lazy" decoding="async"></figure>'

def clean(body):
    body = body.replace('\r', '')
    body = re.sub(r'<div class="mceTemp"></div>', '', body)
    body = IMG_LINK.sub(lambda m: figure(m.group(2), html.unescape(m.group(1))), body)
    # リンクに包まれていない画像（すでに <figure> にしたものは飛ばす）
    out, pos = [], 0
    for m in IMG.finditer(body):
        start = body.rfind('<figure>', 0, m.start())
        if start != -1 and body.find('</figure>', start) > m.start():
            continue
        out.append(body[pos:m.start()]); out.append(figure(m.group(0))); pos = m.end()
    out.append(body[pos:]); body = ''.join(out)
    # <p> の中の figure は段落の外に出す（<p> の中に <figure> は置けない）
    body = re.sub(r'<p>\s*(<figure>.*?</figure>)\s*</p>', r'\1', body)
    body = re.sub(r'<p>((?:(?!</p>).)*?)(<figure>.*?</figure>)', lambda m: (f'<p>{m.group(1)}</p>\n' if m.group(1).strip() else '') + m.group(2) + '\n<p>', body, flags=re.S)
    body = re.sub(r'<p>\s*(<br\s*/?>\s*)*</p>', '', body)
    body = re.sub(r'<br\s*/?>', '<br>', body)
    body = re.sub(r'</?div>', '', body)
    body = re.sub(r' (target|rel|title)="[^"]*"', '', body)
    # 記事どうしのリンクは自分のサイトの道にする
    body = re.sub(r'https?://tsam\.jp(/archives/\d+)', r'\1', body)
    body = re.sub(r'\n{3,}', '\n\n', body)
    return body.strip() + '\n'

def ymd(s):
    return s[:19] + '+09:00'

def yq(s):
    return json.dumps(s, ensure_ascii=False)

# ---- 記事 ----
os.makedirs(os.path.join(OUT, 'posts'), exist_ok=True)
trip_count = {}
def do_post(p):
    trip = [cats[c]['slug'] for c in p['categories'] if cats[c]['slug'] not in ('featured-slider', 'uncategorized', 'travel')]
    if len(trip) != 1:
        raise RuntimeError(f"{p['id']} の旅が一つに決まらない: {trip}")
    title = html.unescape(p['title']['rendered']).strip()
    body = clean(p['content']['rendered'])
    head = ['---', f'title: {yq(title)}', f"date: {ymd(p['date'])}", f"modified: {ymd(meta[p['id']]['modified'])}", f'trip: {trip[0]}', '---', '']
    open(os.path.join(OUT, 'posts', f"{p['id']}.html"), 'w', encoding='utf-8').write('\n'.join(head) + '\n' + body)
    return trip[0]

with ThreadPoolExecutor(8) as ex:
    for t in ex.map(do_post, posts):
        trip_count[t] = trip_count.get(t, 0) + 1

trips = []
for c in cats.values():
    if c['slug'] in trip_count:
        ds = sorted(p['date'] for p in posts if any(cats[x]['slug'] == c['slug'] for x in p['categories']))
        trips.append({'slug': c['slug'], 'name': html.unescape(c['name']), 'count': trip_count[c['slug']], 'from': ds[0][:10], 'to': ds[-1][:10]})
trips.sort(key=lambda t: t['to'], reverse=True)
json.dump(trips, open(os.path.join(OUT, 'trips.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---- ギャラリー ----
GITEM = re.compile(r"<a href='([^']+)'><img[^>]*src=\"([^\"]+)\"[^>]*aria-describedby=\"gallery-\d+-(\d+)\"[^>]*/?></a>\s*</dt>\s*<dd[^>]*>(.*?)</dd>", re.S)
GITEM2 = re.compile(r"<a href='([^']+)'><img[^>]*src=\"([^\"]+)\"[^>]*/?></a>\s*</dt>\s*(?:<dd[^>]*>(.*?)</dd>)?", re.S)
redirects = []
os.makedirs(os.path.join(OUT, 'gallery'), exist_ok=True)
for pid, name, newurl in ((1914, 'photo', '/photo-gallery'), (1910, 'illust', '/illust')):
    c = pages[pid]['content']['rendered']
    items = []
    for m in GITEM2.finditer(c):
        link, thumb, cap = m.group(1), m.group(2), m.group(3) or ''
        mid = re.search(r'aria-describedby="gallery-\d+-(\d+)"', m.group(0))
        mid = int(mid.group(1)) if mid else None
        src = media_by_id[mid]['source_url'] if mid in media_by_id else original_of(thumb)
        dest, w, h = save_image(src)
        caption = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', cap))).strip()
        slug = urllib.parse.unquote(urllib.parse.urlsplit(link).path).strip('/')
        # id は旧サイトの単独ページの名前（dsc01710 など）。頁の中の飛び先（#dsc01710）にも使う
        item = {'id': slug.split('/')[-1], 'src': dest, 'width': w, 'height': h, 'caption': caption}
        # イラストの説明は「（国）イラストレーター／漫画家 ○○さんに描いていただいたイラスト」の一つの型。描いた人を分けて持つ
        a = re.match(r'(.*?)(Web漫画家|漫画家|イラストレーター)(.+?)さんに描いていただいたイラスト', caption)
        if name == 'illust' and a:
            item['artist'] = a.group(3)
            item['artistRole'] = a.group(1) + a.group(2)
        items.append(item)
        if slug:
            redirects.append({'source': '/' + slug, 'destination': f'{newurl}#{items[-1]["id"]}'})
    json.dump(items, open(os.path.join(OUT, 'gallery', f'{name}.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(name, len(items), '枚', file=sys.stderr)

# ---- 固定ページ ----
os.makedirs(os.path.join(OUT, 'pages'), exist_ok=True)
news = []
for line in re.split(r'<br\s*/?>', pages[1898]['content']['rendered']):
    t = html.unescape(re.sub(r'<[^>]+>', '', line)).strip()
    m = re.match(r'(\d{4})年(\d{2})月(\d{2})日\s*(.+)', t)
    if m:
        news.append({'date': f'{m[1]}-{m[2]}-{m[3]}', 'text': m[4]})
hero = save_image('https://tsam.jp/wp-content/uploads/2018/03/fori_01.jpg')
json.dump({'news': news, 'hero': {'src': hero[0], 'width': hero[1], 'height': hero[2], 'title': 'ヨーロッパ',
           'caption': 'アール・ヌーヴォーのカフェで休んでる二人', 'credit': 'illustrated by Fori'}},
          open(os.path.join(OUT, 'pages', 'home.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

json.dump({
    'people': [
        {'name': 'ユウキ', 'lines': ['1980年生まれ 男', 'フーテンの寅さんの様な根無し草……だったけれど、年貢の納め時かついにパートナーが！',
                                  'それと共に大学客員教授したり、経産省のアドバイザーしたり、結構固い職業になりつつ！']},
        {'name': 'メテム', 'lines': ['1999年生まれ 女', 'UltimaOnline/Wakokuサーバーで産声を上げる', '気風の良いエンターテイナー', '元は生粋の対人屋',
                                  '気性が荒い性格だったが、今となっては暇を持て余してる退役軍人']},
    ],
    'mail': 'yuki@tsam.jp',
}, open(os.path.join(OUT, 'pages', 'about.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

nov = pages[2194]['content']['rendered']
books = []
for art in re.findall(r'<article class="clearfix">\s*<h2>(.*?)</h2>(.*?)</article>', nov, re.S):
    title, body = art
    amazon = re.search(r'href="(https://www\.amazon\.co\.jp/dp/\w+)"', body).group(1)
    img = re.search(r'<img[^>]*src="([^"]+)"', body).group(1)
    cover = save_image(original_of(img))
    paras = [html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<br\s*/?>', '\n', p))).strip() for p in re.findall(r'<p>(.*?)</p>', body, re.S)]
    text = [p for p in paras if p and 'にて販売中' not in p]
    books.append({'title': title, 'amazon': amazon, 'cover': {'src': cover[0], 'width': cover[1], 'height': cover[2]}, 'text': text})
radio_img = save_image('https://tsam.jp/wp-content/uploads/2018/02/happy_title_001-1.png')
mp3 = save_image('https://tsam.jp/wp-content/uploads/2018/02/岩男潤子ラジオ（抜粋）.mp3')
json.dump({
    'series': '魔法使いと行く海外旅行',
    'lead': ['ちょっと不思議な女の子メテムと、どこにでもいる普通の男の子ユウキ。', 'そんな二人が世界を巡ります。'],
    'books': books,
    'radio': {
        'title': '岩男潤子のハッピーフライト',
        'lead': '岩男潤子のハッピーフライトは、声優・岩男潤子さんが音楽と旅をテーマにお送りする30分プログラムです。',
        'image': {'src': radio_img[0], 'width': radio_img[1], 'height': radio_img[2]},
        'text': ['声優・岩男潤子さんのラジオ「ハッピーフライト」にて「魔法使いと行く海外旅行」が朗読されました。', '第70回目の13分頃から開始します。'],
        'links': {'岩男潤子': 'https://ja.wikipedia.org/wiki/%E5%B2%A9%E7%94%B7%E6%BD%A4%E5%AD%90', 'ハッピーフライト': 'https://www.kbs-kyoto.co.jp/radio/happy/'},
        'audio': mp3[0],
    },
}, open(os.path.join(OUT, 'pages', 'novels.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---- 残りの画像（どこからも貼られていないものも、旧 URL で直に張られている恐れがあるので置く） ----
def try_save(m):
    try:
        save_image(m['source_url'])
    except Exception as e:
        print('取れない', m['source_url'], e, file=sys.stderr)
with ThreadPoolExecutor(8) as ex:
    list(ex.map(try_save, media))

# ---- 旧 URL ----
for c in cats.values():
    if c['slug'] not in trip_count and c['parent'] == 29:
        redirects.append({'source': f"/archives/category/travel/{c['slug']}", 'destination': '/'})
for m in media:  # 添付ファイルの単独ページ（/dsc01710 など）。ギャラリーに無いものは、貼られている記事へ
    slug = '/' + urllib.parse.unquote(urllib.parse.urlsplit(m['link']).path).strip('/')
    if any(r['source'] == slug for r in redirects) or slug.startswith('/archives/'):
        continue
    if m.get('post') in meta:
        redirects.append({'source': slug, 'destination': f"/archives/{m['post']}"})
    elif m.get('post') in pages:
        redirects.append({'source': slug, 'destination': urllib.parse.urlsplit(pages[m['post']]['link']).path.rstrip('/') or '/'})
# WordPress が持っていた一覧の道。新しいサイトに同じものは作らないので、近い頁へ
redirects += [
    {'source': '/archives/category/travel', 'destination': '/'},
    {'source': '/archives/category/:cat/page/:n', 'destination': '/archives/category/:cat'},
    {'source': '/archives/category/travel/:cat/page/:n', 'destination': '/archives/category/travel/:cat'},
    {'source': '/archives/author/:name', 'destination': '/about-us'},
    {'source': '/archives/date/:rest*', 'destination': '/'},
    {'source': '/page/:n', 'destination': '/'},
    {'source': '/posts', 'destination': '/'},
    {'source': '/comments/feed', 'destination': '/'},
    {'source': '/wp-sitemap.xml', 'destination': '/sitemap.xml'},
]
json.dump(redirects, open(os.path.join(OUT, 'redirects.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('posts', len(posts), 'trips', len(trips), 'images', len(fetched), 'redirects', len(redirects), file=sys.stderr)
