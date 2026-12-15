# 旧 WordPress の書き出し（tsamjp-archive の zip）から、今のサイトに出していない記事だけを抜き出す。
# 2026-12-15 オーナー「今表に出してないコンテンツを裏コンテンツ（URL知らないと飛べない系）にして」「写真とかは…削除しちゃっていい」。
# 同日「/travel2/ みたいな感じに移して」「URL知ってれば皆読めてもいいや」「鍵とか暗号とか面倒」で、暗号化はやめて平文で置く。
#
#   python3 -I tools/travel2_extract.py <zip を展開した tsamjp-archive> content/posts content/travel2.json
#
# 頁は src/pages/travel2/。一度きりの道具（手で直した content/travel2.json を上書きするので、もう流さない）。
# 本文の文章には触れない。外すのは写真・図・SNS のボタンだけ。本文の中の h1 は h2 に下げる（頁の h1 は題名）。
import html
import json
import os
import re
import sys
from html.parser import HTMLParser

src, posts_dir, out = sys.argv[1:4]
# 載せないまとまり。2026-12-15 オーナー「その他と未分類は削除していいや。データ毎消していい」
EXCLUDE = {'その他', '未分類'}
# 旅の slug（/travel2/<slug>/<n>/）
SLUG = {'カナダ遊学記': 'canada', 'ギリシャ旅行': 'greece', 'トルコ旅行': 'turkey', 'メキシコ旅行': 'mexico',
        '日本一周旅行': 'japan', 'フランス旅行': 'france', 'ブラジル・アルゼンチン・ペルー旅行': 'brazil-argentina-peru',
        'エジプト旅行': 'egypt', '日本旅行 with Marco': 'japan-with-marco', '台湾旅行': 'taiwan'}
public = {f[:-5] for f in os.listdir(posts_dir) if f.endswith('.html')}

BLOCK = {'p', 'div', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote'}
INLINE = {'b', 'strong', 'em', 'i', 'u', 's', 'br'}
DROP = {'img', 'iframe', 'script', 'style', 'noscript', 'figcaption', 'object', 'embed'}


class Clean(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.out = []
        self.stack = []  # 開いた要素ごとに、書き出した名前（None＝外した）
        self.skip = 0  # 中身ごと捨てている深さ
        self.embed = None  # 埋め込み（wp-block-embed）の中の URL を集める

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ('br', 'img', 'hr', 'wbr'):  # 閉じの無い要素。深さを数えない
            if tag == 'br' and not self.skip and self.embed is None:
                self.out.append('<br>')
            return
        if self.skip:
            self.skip += 1
            self.stack.append(None)
            return
        cls = a.get('class') or ''
        if tag == 'figure' and 'wp-block-embed' in cls:
            self.embed = []
            self.stack.append('embed')
            return
        if tag in DROP or tag == 'figure' or 'data-plugins-type' in a or 'data-onetagbutton' in a or (a.get('id') or '').startswith('NINJA'):
            self.skip = 1
            self.stack.append(None)
            return
        if tag == 'h1':
            tag = 'h2'
        if tag == 'a':
            h = a.get('href') or ''
            # 写真へのリンク（押すと大きな写真）は外し、文字だけ残す
            if re.match(r'https?://', h) and not re.search(r'\.(jpe?g|png|gif)$|blogimg|/img/|wp-content', h, re.I):
                self.out.append(f'<a href="{html.escape(h)}" rel="noopener noreferrer">')
                self.stack.append('a')
            else:
                self.stack.append(None)
            return
        if tag in BLOCK or tag in INLINE:
            self.out.append(f'<{tag}>')
            self.stack.append(tag)
        else:
            self.stack.append(None)  # span など：外して中身だけ

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag in ('br', 'img', 'hr', 'wbr') or not self.stack:
            return
        name = self.stack.pop()
        if self.skip:
            self.skip -= 1
            return
        if name == 'embed':
            u = ''.join(self.embed).strip()
            self.embed = None
            if re.match(r'https?://\S+$', u):
                self.out.append(f'<p><a href="{html.escape(u)}" rel="noopener noreferrer">{html.escape(u)}</a></p>')
            return
        if name:
            self.out.append(f'</{name}>')

    def handle_data(self, d):
        if self.skip:
            return
        if self.embed is not None:
            self.embed.append(d)
            return
        self.out.append(d)

    def handle_entityref(self, n):
        self.handle_data(f'&{n};')

    def handle_charref(self, n):
        self.handle_data(f'&#{n};')


def clean(body):
    c = Clean()
    c.feed(body)
    c.close()
    s = ''.join(c.out)
    # 写真を外して空になった段落・囲みを消す
    for _ in range(3):
        s = re.sub(r'<(p|div|li|blockquote|b|strong|a[^>]*)>(\s|&nbsp;|<br>)*</(p|div|li|blockquote|b|strong|a)>', '', s)
    s = re.sub(r'\n{3,}', '\n\n', s)
    return s.strip()


idx = open(os.path.join(src, 'index.html'), encoding='utf-8').read()
groups, cur = [], None
for m in re.finditer(r'<h2>(.*?)（[^）]*）</h2>|<li><a href="p/(\d+)\.html">', idx):
    if m.group(1):
        name = html.unescape(m.group(1))
        cur = {'name': '未分類' if name == 'Uncategorized' else name, 'posts': []}
        groups.append(cur)
        continue
    pid = m.group(2)
    if pid in public:
        continue
    s = open(os.path.join(src, 'p', pid + '.html'), encoding='utf-8').read()
    title = html.unescape(re.search(r'<h1>(.*?)</h1>', s, re.S).group(1)).strip()
    date = re.search(r'<p class="d">(\d{4}-\d{2}-\d{2})', s).group(1)
    body = re.search(r'<p class="d">.*?</p>\s*<div>(.*)</div>\s*<nav>', s, re.S).group(1)
    cur['posts'].append({'id': pid, 'title': title, 'date': date, 'html': clean(body)})

groups = [g for g in groups if g['posts'] and g['name'] not in EXCLUDE]
for g in groups:
    g['posts'].sort(key=lambda p: (p['date'], int(p['id'])))
groups.sort(key=lambda g: g['posts'][0]['date'])
trips = [{'slug': SLUG[g['name']], 'name': g['name'], 'posts': g['posts']} for g in groups]
with open(out, 'w', encoding='utf-8') as f:
    json.dump({'trips': trips}, f, ensure_ascii=False, indent=1)
    f.write('\n')
n = sum(len(g['posts']) for g in groups)
print(f'{n} 本（{len(groups)} のまとまり）→ {out}')
for t in trips:
    print(f"  {t['slug']} {t['name']} {len(t['posts'])}")
