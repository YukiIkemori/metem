"""記事と旅の、検索向けの欄を確かめる。記事の頭の欄か content/trips.json を直したら流す。

  python3 tools/check_seo.py

確かめること
  description が 60〜125 字（日本語のスニペットは概ね 120 字で切られる。短すぎると中身が無い）
  places の地名が、その日の本文か題に出てくる（・や空白の違いは見ない）。旅の places は、その旅の記事のどれかに出てくる
本文の地名に誤記があるものだけ、正しい名前で places に書いてある（ALIAS。右が本文の綴り）
"""
import json, os, re, sys

ALIAS = {'サグラダ・ファミリア': 'サクラダ', 'ジャマ・エル・フナ広場': 'フナ', 'イスラ・ムヘーレス': 'イスラムへレス'}
root = os.path.join(os.path.dirname(__file__), '..', 'content')
norm = lambda s: re.sub(r'[・･\s　]', '', s)
bad, bodies = [], {}

for name in sorted(os.listdir(os.path.join(root, 'posts'))):
    text = open(os.path.join(root, 'posts', name), encoding='utf-8').read()
    head, body = text[4:].split('\n---\n', 1)
    f = {k: v for k, v in re.findall(r'^(\w+): (.*)$', head, re.M)}
    plain = norm(json.loads(f['title']) + re.sub(r'<[^>]+>', '', body))
    bodies[f['trip']] = bodies.get(f['trip'], '') + plain
    d = json.loads(f.get('description', '""'))
    if not 60 <= len(d) <= 125:
        bad.append(f'{name}: description が {len(d)} 字')
    for p in json.loads(f.get('places', '[]')):
        if norm(ALIAS.get(p, p)) not in plain:
            bad.append(f'{name}: 地名「{p}」が本文に無い')

for t in json.load(open(os.path.join(root, 'trips.json'), encoding='utf-8')):
    if not 60 <= len(t.get('description', '')) <= 125:
        bad.append(f'旅 {t["slug"]}: description が {len(t.get("description", ""))} 字')
    for p in t.get('places', []):
        if norm(p) not in bodies.get(t['slug'], ''):
            bad.append(f'旅 {t["slug"]}: 地名「{p}」がどの記事にも無い')

print('\n'.join(bad) or '問題なし')
sys.exit(1 if bad else 0)
