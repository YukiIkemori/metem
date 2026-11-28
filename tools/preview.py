"""見本（本番ではない場所に置く写し）を作る。本番に出す前に、動きごと見てもらうためのもの。

使い方: `npm run build` のあと `python3 tools/preview.py <出力先のフォルダ> [--title=見本の名前] [旅 ...]`（旅は URL の名前。jordan など）
  <フォルダ>/index.html   … 表紙（置き場所の側が <html> や <head> を足すので、中身だけ）
  <フォルダ>/<頁>.html     … ほかの頁（一枚ずつ完全な HTML。旅は travel/<旅>.html、記事は travel/<旅>/<n>.html）
                             サイトは /travel/<旅>/ のフォルダの形だが、置き場所がフォルダの index.html を開くとは限らないので、ファイルの形に直す
  <フォルダ>/img/…         … 使う画像だけ。縮小版を一つずつ（srcset は外す。置き場所のファイル数に上限があるため）
  （置き場所は「_」で始まる名前を使えないので、_img/ は img/、CSS は css/ に置く）
  <フォルダ>/files.json    … 置き場所に渡すファイルの一覧（表紙は含めない）
旅を渡すと、その旅の記事だけを入れる。入れなかった記事への線は sample.html（見本に入っていない、と出す頁）へ向ける。
dist/ の頁から、外の置き場所でも動く形に直す:
  - 頁どうしの線・画像の道を、フォルダの中の相対の道に直す
  - 拡大画面の「原寸」は、見本では 1200 の縮小版を開く
  - 名前に日本語が入っているファイル（ラジオの抜粋）は、置き場所に合わせて英数字の名前にする
"""
import glob, json, os, re, shutil, sys

out = sys.argv[1]
opts = [a for a in sys.argv[2:] if a.startswith('--title=')]
TITLE = opts[0].split('=', 1)[1] if opts else 'tsam.jp 新サイト 見本'
keep = set(a for a in sys.argv[2:] if not a.startswith('--'))
DIST = 'dist'
# 頁の <head> の書体の読み込みをそのまま使う（書体を替えたときに、ここを直し忘れないように）
FONTS = re.search(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]+"\s*/?>', open(f'{DIST}/index.html', encoding='utf-8').read()).group(0)
RENAME = {}  # 元の道 → 見本での道

pages = ['index', 'travel', 'photo', 'illust', 'novels', 'about']
journeys = sorted(os.path.basename(os.path.dirname(f)) for f in glob.glob(f'{DIST}/travel/*/index.html'))
pages += [f'travel/{t}' for t in journeys]  # 旅の頁は全部入れる
for t in journeys:
    if keep and t not in keep:
        continue
    ns = sorted(int(os.path.basename(os.path.dirname(f))) for f in glob.glob(f'{DIST}/travel/{t}/*/index.html'))
    pages += [f'travel/{t}/{n}' for n in ns]
included = set(pages)
kept_names = [re.search(r'<h1[^>]*>([^<]+)', open(f'{DIST}/travel/{t}/index.html', encoding='utf-8').read()).group(1).strip() for t in journeys if t in keep]
files = set()  # 写す静的ファイル（dist からの道）


def to_rel(url, depth):
    """サイトの中の道（/travel、/_img/…）を、見本のフォルダの中の相対の道に"""
    if not url.startswith('/') or url.startswith('//'):
        return url
    path, frag = (url.split('#', 1) + [''])[:2]
    frag = '#' + frag if frag else ''
    up = '../' * depth
    if path == '/':
        return up + 'index.html' + frag
    p = path.strip('/')
    if path.endswith('/') and p in included:
        return up + p + '.html' + frag
    if path.endswith('/') and re.fullmatch(r'travel/[^/]+/\d+', p):
        return up + 'sample.html'
    p = path.lstrip('/')
    if os.path.isfile(os.path.join(DIST, p)):
        name = RENAME.get(p, re.sub(r'^_img/', 'img/', p))
        if not re.fullmatch(r'[A-Za-z0-9._/\-]+', name):
            ext = os.path.splitext(p)[1]
            name = f'media/file-{len(RENAME) + 1}{ext}'
            RENAME[p] = name
        files.add((p, name))
        return up + name + frag
    raise SystemExit(f'行き先の無い道: {url}')


def variant1200(src):
    return '/_img/1200' + re.sub(r'\.(jpe?g|png|gif)$', '.webp', src, flags=re.I)


def fix_body(b, depth):
    b = re.sub(r'\s(?:data-)?srcset="[^"]*"', '', b)
    b = re.sub(r'\ssizes="[^"]*"', '', b)
    # 記事の写真のリンク（元の画像）は、見本では 1200 の縮小版へ（拡大画面が開くので、ふだんは使われない）
    b = re.sub(r'href="(/(?:wp-content|images)/[^"]+\.(?:jpe?g|png|gif))"', lambda m: f'href="{variant1200(m.group(1))}"', b, flags=re.I)
    b = re.sub(r'(\s(?:href|src|data-src))="(/[^"]*)"', lambda m: f'{m.group(1)}="{to_rel(m.group(2), depth)}"', b)

    def viewer(m):
        data = json.loads(m.group(2))
        for it in data:
            for s in [it] + ([it['pair']] if it.get('pair') else []):
                s['src'] = to_rel(s['src'], depth)
                s['set'] = ''
                s['full'] = to_rel(variant1200(s['full']), depth)
        return m.group(1) + json.dumps(data, ensure_ascii=False) + m.group(3)

    b = re.sub(r'(<script type="application/json" class="v-data">)(.*?)(</script>)', viewer, b, flags=re.S)
    left = re.findall(r'(?:href|src)="/(?!/)[^"]*"', b)
    assert not left, left[:5]
    return b


css_cache = {}
def css_of(head):
    """頁が使う CSS（/_astro/*.css と <style>）をひとつにまとめる"""
    parts = []
    for href in re.findall(r'<link rel="stylesheet" href="(/_astro/[^"]+)"', head):
        parts.append(open(os.path.join(DIST, href.lstrip('/')), encoding='utf-8').read())
    parts += re.findall(r'<style>(.*?)</style>', head, re.S)
    css = '\n'.join(parts)
    assert 'url(/' not in css and "url('/" not in css, 'CSS に絶対の道が残っている'
    return css


os.makedirs(out, exist_ok=True)
names = []
for page in pages + ['sample']:
    src = os.path.join(DIST, '404.html' if page == 'sample' else 'index.html' if page == 'index' else os.path.join(page, 'index.html'))
    h = open(src, encoding='utf-8').read()
    depth = page.count('/')
    head = re.search(r'<head>(.*?)</head>', h, re.S).group(1)
    html_attrs = re.search(r'<html([^>]*)>', h).group(1)
    title = re.search(r'<title>([^<]*)</title>', head).group(1)
    head_js = ''.join(re.findall(r'<script(?: is:inline)?>(.*?)</script>', head, re.S))
    body_attrs = re.search(r'<body([^>]*)>', h).group(1)  # 頁の地（イラストの頁は夜）を写す
    body = re.search(r'<body[^>]*>(.*)</body>', h, re.S).group(1)
    if page == 'sample':
        title = "見本に入っていないページ｜There's something about Metem"
        assert 'ページが見つかりません</h1>' in body and 'お探しのページは見つかりませんでした。下のどれかから辿ってみてください。' in body
        body = body.replace('ページが見つかりません</h1>', '見本に入っていない記事です</h1>')
        n_posts = len(glob.glob(f'{DIST}/travel/*/*/index.html'))
        body = body.replace('お探しのページは見つかりませんでした。下のどれかから辿ってみてください。', f'この見本に入れた旅行記は、{"と".join(kept_names)}の記事だけです（見本の置き場所のファイル数に上限があるため）。本番では{n_posts}本すべてを読めます。')
    body = fix_body(body, depth)
    css = css_of(head)
    if page == 'index':
        doc = (
            f'<title>{TITLE}</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n{FONTS}\n'
            f'<style>{css}</style>\n'
            f'<script>document.documentElement.lang="ja";{head_js}</script>\n'
            f'{body}'
        )
        open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(doc)
        continue
    name = page + '.html'
    os.makedirs(os.path.dirname(os.path.join(out, name)) or out, exist_ok=True)
    key = hash(css)
    if key not in css_cache:
        css_cache[key] = f'css/{len(css_cache) + 1}.css'
        os.makedirs(os.path.join(out, 'css'), exist_ok=True)
        open(os.path.join(out, css_cache[key]), 'w', encoding='utf-8').write(css)
        names.append(css_cache[key])
    doc = (
        f'<!doctype html>\n<html{html_attrs}><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
        f'<title>{title}</title>{FONTS}<link rel="stylesheet" href="{"../" * depth}{css_cache[key]}">'
        + (f'<script>{head_js}</script>' if head_js else '')
        + f'</head>\n<body{body_attrs}>{body}</body></html>\n'
    )
    open(os.path.join(out, name), 'w', encoding='utf-8').write(doc)
    names.append(name)

size = 0
for p, name in sorted(files):
    dst = os.path.join(out, name)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(os.path.join(DIST, p), dst)
    size += os.path.getsize(dst)
    names.append(name)
json.dump(sorted(names), open(os.path.join(out, 'files.json'), 'w'), ensure_ascii=False, indent=0)
print(f'書き出しました: {out}  頁 {len(pages)}（記事 {sum(1 for p in pages if re.fullmatch(r"travel/[^/]+/[0-9]+", p))} 本）  ほかのファイル {len(files)}（{size / 1e6:.1f} MB）  一覧 {len(names)} 件')
