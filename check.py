"""src/w*.html 문제 점검: 난이도·유형·정답 번호 일치. `uv run python check.py`"""
import json
import re
from collections import Counter
from pathlib import Path

CIRC = '①②③④⑤'
src = Path(__file__).parent / 'src'
bad = 0
for f in sorted(src.glob('w*.html'), key=lambda p: int(p.stem[1:])):
    t = f.read_text(encoding='utf-8')
    h3 = re.findall(r'<h3[^>]*>', t)
    star = sum('data-star' in h for h in h3)
    probs = re.findall(r'<details class="ex"([^>]*)>(.*?)</details>', t, re.S)
    lv, ty = Counter(), Counter()
    for attrs, body in probs:
        m = re.search(r'data-lv="(\d)"', attrs)
        tag = re.search(r'<span class="tag">([^<]*)</span>', body)
        if not m or not tag:
            bad += 1; print(f.name, '난이도/태그 없음:', body[:60]); continue
        lv[m.group(1)] += 1
        ty[tag.group(1).split()[0]] += 1
        ch = re.search(r'<ol class="ch[^"]*" data-a="(\d)">(.*?)</ol>', body, re.S)
        ans = re.search(r'<p class="ans">(.*?)</p>', body, re.S)
        if ch:
            a, n = int(ch.group(1)), len(re.findall(r'<li>', ch.group(2)))
            txt = ans.group(1) if ans else ''
            if a > n:
                bad += 1; print(f.name, tag.group(1), 'data-a 범위 밖')
            elif 'ox' in ch.group(0)[:30]:
                if ('O' if a == 1 else 'X') not in txt.replace('답:', '')[:6]:
                    bad += 1; print(f.name, tag.group(1), 'OX 답 불일치:', txt[:30])
            elif CIRC[a - 1] not in txt:
                bad += 1; print(f.name, tag.group(1), f'data-a={a} vs', txt[:40])
    memo = json.loads((src / f'memo_{f.stem}.json').read_text(encoding='utf-8'))
    print(f'{f.stem}: h3 {len(h3)}(★{star}) 문제 {len(probs)} 난이도 {dict(sorted(lv.items()))} 유형 {dict(ty)} 카드 {len(memo["cards"])}')
print('문제 이상', bad)
