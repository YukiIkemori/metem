"""記事と旅に、検索と AI の要約のための欄を足す。一度きりの道具（2026-11-28）。

  python3 tools/add_seo.py content/seo

入力は content/seo/posts.json（記事の番号 → description・places）と content/seo/trips.json（旅の slug → 同じ）。
どちらも記事を一本ずつ読んで手で書いたもの。足したあとは記事の頭の欄と content/trips.json が正なので、入力は消してある。
もう流さない（手で直した頭の欄を上書きするため）。直すときは記事の頭の欄を直接直し、tools/check_seo.py を流す。

足すもの
  description  検索結果の説明文。本文にある事実だけで書いた 60〜125 字。その日に何があったかを、地名と一緒に冒頭に置く
  places       その日の本文に出てくる地名（本文の綴りのまま。本文の誤記だけ正しい名前に直してある。check_seo.py の ALIAS）
               本文に地名が一つも出てこない日は空にしてある（前後の日から推して足さない）

同時に旅の slug の綴りを直した（URL の /travel/<旅>/ になるので。旧サイトの URL は引き継がないと決めてある）
  chili-bolivia → chile-bolivia、centraleuropa-easterneuropa → central-eastern-europe、
  southeastasia → southeast-asia、srilanka → sri-lanka
"""
import json, os, re, sys

RENAME = {'chili-bolivia': 'chile-bolivia', 'centraleuropa-easterneuropa': 'central-eastern-europe',
          'southeastasia': 'southeast-asia', 'srilanka': 'sri-lanka'}
src = sys.argv[1]
root = os.path.join(os.path.dirname(__file__), '..', 'content')
P = json.load(open(os.path.join(src, 'posts.json'), encoding='utf-8'))
T = json.load(open(os.path.join(src, 'trips.json'), encoding='utf-8'))
q = lambda s: json.dumps(s, ensure_ascii=False)

for name in sorted(os.listdir(os.path.join(root, 'posts'))):
    path = os.path.join(root, 'posts', name)
    text = open(path, encoding='utf-8').read()
    head, body = text[4:].split('\n---\n', 1)
    lines = [l for l in head.split('\n') if not l.startswith(('description:', 'places:'))]
    for old, new in RENAME.items():
        lines = [l.replace(f'trip: {old}', f'trip: {new}').replace(f'/travel/{old}/', f'/travel/{new}/') for l in lines]
    v = P[name[:-5]]
    lines.insert(1, f'description: {q(v["d"])}')
    lines.insert(2, 'places: [' + ', '.join(q(p) for p in v['places']) + ']')
    open(path, 'w', encoding='utf-8').write('---\n' + '\n'.join(lines) + '\n---\n' + body)

trips = json.load(open(os.path.join(root, 'trips.json'), encoding='utf-8'))
for t in trips:
    t['slug'] = RENAME.get(t['slug'], t['slug'])
    t['description'] = T[t['slug']]['d']
    t['places'] = T[t['slug']]['places']
json.dump(trips, open(os.path.join(root, 'trips.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('posts', len(P), 'trips', len(trips))
