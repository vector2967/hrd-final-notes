'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// localStorage는 막혀 있을 수 있으므로 항상 try/catch
const store = {
  get(k, d) { try { const v = localStorage.getItem('hrd1:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('hrd1:' + k, JSON.stringify(v)); } catch (e) {} },
};
const tex = el => window.renderMathInElement && renderMathInElement(el, {
  delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
  throwOnError: false,
});
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let week = store.get('week', 0);            // 0 = 전체
const res = store.get('res', {});           // 문제 id -> 'ok' | 'wrong'
const known = store.get('known', {});       // 카드 id -> true
const inWeek = w => !week || w === week;

/* ---------- 테마 · 헤더 높이 ---------- */
const theme = store.get('theme', null);
if (theme) document.documentElement.dataset.theme = theme;
$('#theme').onclick = () => {
  const r = document.documentElement;
  r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light';
  store.set('theme', r.dataset.theme);
};
const fitHeader = () => {
  const h = $('header').offsetHeight;
  document.documentElement.style.setProperty('--hh', h + 'px');
  document.documentElement.style.scrollPaddingTop = (h + 8) + 'px';
};
addEventListener('resize', fitHeader);

/* ---------- 개념 노트 ---------- */
const notes = $('#notes-main');
tex(notes);
const WEEKS = $$('section.week', notes).map(s => ({ w: +s.id.slice(1), title: $('h2', s).textContent.trim(), el: s }));

const toc = $('#toc');
$$('h2, h3', notes).forEach((h, i) => {
  if (!h.id) h.id = 'h' + i;
  const a = document.createElement('a');
  a.href = '#' + h.id; a.textContent = h.textContent;
  a.dataset.w = h.closest('section.week').id.slice(1);
  if (h.hasAttribute('data-star')) a.textContent = '★ ' + a.textContent;
  if (h.tagName === 'H2') a.className = 'w';
  a.onclick = e => { e.preventDefault(); setToc(false); h.scrollIntoView(); };   // 해시는 탭 전환에 씀
  toc.appendChild(a);
});

const tocBtn = $('#toc-btn');
const setToc = open => { toc.classList.toggle('open', open); tocBtn.setAttribute('aria-expanded', open); };
tocBtn.onclick = () => setToc(!toc.classList.contains('open'));

// 노트에서 문제를 수집. 범위 단위 = 소제목(h3), 난이도 = data-lv(1 개념 확인, 2 구분·적용, 3 심화)
const TYPES = ['객관식', 'OX', '단답', '서술'];
const LV = { 1: '개념 확인', 2: '구분·적용', 3: '심화' };
const PROBS = [], SECS = [];   // SECS: {id, w, title, star}
WEEKS.forEach(({ w, el }) => {
  let sec = null;
  const seen = {};
  $$('h3, details.ex', el).forEach(n => {
    if (n.tagName === 'H3') {
      sec = { id: n.id, w, title: n.textContent.trim(), star: n.hasAttribute('data-star') };
      SECS.push(sec);
      return;
    }
    if (!sec) { sec = { id: `w${w}-top`, w, title: '개요', star: false }; SECS.push(sec); }
    const tag = $('.tag', n).textContent.trim();
    const type = TYPES.find(t => tag.startsWith(t)) || '객관식';
    seen[tag] = (seen[tag] || 0) + 1;
    const lv = [1, 2, 3].includes(+n.dataset.lv) ? +n.dataset.lv : 2;
    PROBS.push({ id: `w${w}-${tag}-${seen[tag]}`, w, type, tag, lv, sec: sec.id, where: sec.title, el: n });
  });
});
const lvHTML = lv => `<span class="lv lv${lv}">${LV[lv]}</span>`;
PROBS.forEach(p => $('.tag', p.el).insertAdjacentHTML('afterend', lvHTML(p.lv)));
const markNotes = () => PROBS.forEach(p => {
  const s = $('summary', p.el);
  let m = $('.mark', s);
  if (!m) { m = document.createElement('span'); m.className = 'mark'; $('.lv', s).after(m); }
  m.className = 'mark ' + (res[p.id] || '');
  m.textContent = res[p.id] === 'ok' ? '✓' : res[p.id] === 'wrong' ? '✗' : '';
});
markNotes();
const probHTML = p => {
  const s = $('summary', p.el).cloneNode(true);
  $$('.tag, .mark, .lv', s).forEach(x => x.remove());
  return s.innerHTML;
};
const solHTML = p => $('.sol', p.el).innerHTML;
const setRes = (id, v) => { if (v) res[id] = v; else delete res[id]; store.set('res', res); markNotes(); };

/* ---------- 암기 노트 ---------- */
const memoMain = $('#memo-main');
window.MEMO.forEach(m => {
  const s = document.createElement('section');
  s.className = 'week'; s.dataset.w = m.week;
  const t = WEEKS.find(x => x.w === m.week);
  s.innerHTML = `<h2>${esc(t ? t.title : m.week + '장')}</h2>` + m.memo;
  memoMain.appendChild(s);
});
tex(memoMain);

/* ---------- 장 필터 ---------- */
const weeksBar = $('#weeks');
[{ w: 0, label: '전체' }, ...WEEKS.map(x => ({ w: x.w, label: x.title }))].forEach(({ w, label }) => {
  const b = document.createElement('button');
  b.textContent = label.split('·')[0].trim(); b.title = label; b.dataset.w = w;
  b.onclick = () => { week = w; store.set('week', w); applyWeek(); };
  weeksBar.appendChild(b);
});
function applyWeek() {
  $$('button', weeksBar).forEach(b => b.classList.toggle('on', +b.dataset.w === week));
  WEEKS.forEach(x => x.el.hidden = !inWeek(x.w));
  $$('a', toc).forEach(a => a.hidden = !inWeek(+a.dataset.w));
  $$('section.week', memoMain).forEach(s => s.hidden = !inWeek(+s.dataset.w));
  cardsInit(); renderWrong();
}

/* ---------- 암기 카드 ---------- */
const CARDS = window.MEMO.flatMap(m => m.cards.map((c, i) => ({ ...c, w: m.week, id: `w${m.week}-c${i}` })));
let deck = [], ci = 0;
const stage = $('#card-stage');
function cardsInit(doShuffle) {
  const kind = $('#card-kind').value, onlyUnknown = $('#card-unknown').checked;
  deck = CARDS.filter(c => inWeek(c.w) && (!kind || c.kind === kind) && (!onlyUnknown || !known[c.id]));
  if (doShuffle) shuffle(deck);
  ci = 0; renderCard();
}
function renderCard() {
  const total = CARDS.filter(c => inWeek(c.w)).length;
  const k = CARDS.filter(c => inWeek(c.w) && known[c.id]).length;
  if (!deck.length) {
    stage.innerHTML = `<div class="empty">${$('#card-unknown').checked ? '🎉 모르는 카드가 없어요!' : '카드가 없어요.'}<br>알아요 ${k} / ${total}</div>`;
    return;
  }
  const c = deck[ci];
  stage.innerHTML = `
    <div class="meta"><span>${ci + 1} / ${deck.length}</span><span>알아요 ${k} / ${total}</span></div>
    <div class="progress"><i style="transform:scaleX(${(k / total).toFixed(3)})"></i></div>
    <div class="card" tabindex="0" role="button" aria-label="카드 뒤집기">
      <div class="card-in">
        <div class="face front"><span class="k">${c.w}장 · ${esc(c.kind || '')}${known[c.id] ? ' · ✓' : ''}</span><div>${c.q}</div></div>
        <div class="face back"><span class="k">정답</span><div>${c.a}${c.fig ? `<figure class="fig">${c.fig}</figure>` : ''}</div></div>
      </div>
    </div>
    <div class="card-btns">
      <button data-a="prev">← 이전</button>
      <button data-a="again">다시 볼래요</button>
      <button data-a="know" class="primary">알아요</button>
      <button data-a="next">다음 →</button>
    </div>`;
  tex(stage);
  // 앞/뒤 중 긴 쪽에 높이를 맞춤
  const inner = $('.card-in', stage);
  inner.style.minHeight = Math.max(260, ...$$('.face > div', stage).map(d => d.scrollHeight + 60)) + 'px';
  $('.card', stage).onclick = flip;
  $$('.card-btns button', stage).forEach(b => b.onclick = () => cardAct(b.dataset.a));
}
const flip = () => { const c = $('.card', stage); if (c) c.classList.toggle('flip'); };
function cardAct(a) {
  if (!deck.length) return;
  const c = deck[ci];
  if (a === 'know') { known[c.id] = true; store.set('known', known); }
  if (a === 'again') { delete known[c.id]; store.set('known', known); }
  if (a === 'prev') ci = (ci - 1 + deck.length) % deck.length;
  else ci = (ci + 1) % deck.length;
  renderCard();
}
$('#card-kind').onchange = () => cardsInit();
$('#card-unknown').onchange = () => cardsInit();
$('#card-shuffle').onclick = () => cardsInit(true);
$('#card-reset').onclick = () => {
  const b = $('#card-reset'); if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '한 번 더 누르면 초기화'; return; } b.dataset.sure = ''; b.textContent = '기록 초기화';
  CARDS.filter(c => inWeek(c.w)).forEach(c => delete known[c.id]);
  store.set('known', known); cardsInit();
};
addEventListener('keydown', e => {
  if (current !== 'cards' || /INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) return;
  const map = { ' ': 'flip', ArrowLeft: 'prev', ArrowRight: 'next', '1': 'know', '2': 'again' };
  const a = map[e.key];
  if (!a) return;
  e.preventDefault();
  a === 'flip' ? flip() : cardAct(a);
});

/* ---------- 문제 풀기 (문제 은행: 범위 = 소제목, 난이도, 유형, 개수) ---------- */
const qstage = $('#quiz-stage'), qsetup = $('#quiz-setup'), rangeEl = $('#range');
let Q = null;
// 끈 소제목만 저장 → 새로 생긴 소제목은 기본으로 켜짐
const qsel = Object.assign({ off: [], lv: ['1', '2', '3'], types: TYPES, filter: 'all', order: 'rand', n: '0', open: [] }, store.get('qsel', {}));
const off = new Set(qsel.off);
const saveSel = () => {
  qsel.off = [...off];
  qsel.lv = $$('.qlv').filter(x => x.checked).map(x => x.value);
  qsel.types = $$('.qtype').filter(x => x.checked).map(x => x.value);
  qsel.filter = $('#quiz-filter').value; qsel.order = $('#quiz-order').value; qsel.n = $('#quiz-n').value;
  qsel.open = $$('details.rw', rangeEl).filter(d => d.open).map(d => d.dataset.w);
  store.set('qsel', qsel);
};
const secProbs = id => PROBS.filter(p => p.sec === id);
const scoreTxt = list => {
  const ok = list.filter(p => res[p.id] === 'ok').length, bad = list.filter(p => res[p.id] === 'wrong').length;
  return `<span class="sc">${ok ? `<i class="ok">✓${ok}</i>` : ''}${bad ? `<i class="bad">✗${bad}</i>` : ''}<i>${list.length}</i></span>`;
};
function buildRange() {
  rangeEl.innerHTML = WEEKS.map(({ w, title }) => {
    const secs = SECS.filter(s => s.w === w && secProbs(s.id).length);
    return `<details class="rw" data-w="${w}"${qsel.open.includes(String(w)) ? ' open' : ''}>
      <summary><label><input type="checkbox" class="rwk" data-w="${w}"> ${esc(title)}</label>${scoreTxt(PROBS.filter(p => p.w === w))}</summary>
      ${secs.map(s => `<label class="rs"><input type="checkbox" class="rsk" value="${s.id}"> <span>${s.star ? '<b class="star">★</b> ' : ''}${esc(s.title)}</span>${scoreTxt(secProbs(s.id))}</label>`).join('')}
    </details>`;
  }).join('');
  $$('.rsk', rangeEl).forEach(c => c.onchange = () => { c.checked ? off.delete(c.value) : off.add(c.value); syncRange(); });
  $$('.rwk', rangeEl).forEach(c => {
    c.onclick = e => e.stopPropagation();   // summary 접힘 방지
    c.onchange = () => {
      SECS.filter(s => s.w === +c.dataset.w).forEach(s => c.checked ? off.delete(s.id) : off.add(s.id));
      syncRange();
    };
  });
  $$('details.rw', rangeEl).forEach(d => d.ontoggle = saveSel);
  syncRange();
}
function syncRange() {
  $$('.rsk', rangeEl).forEach(c => c.checked = !off.has(c.value));
  $$('.rwk', rangeEl).forEach(c => {
    const ids = SECS.filter(s => s.w === +c.dataset.w && secProbs(s.id).length).map(s => s.id);
    const on = ids.filter(id => !off.has(id)).length;
    c.checked = on === ids.length && on > 0; c.indeterminate = on > 0 && on < ids.length;
  });
  const secs = SECS.filter(s => secProbs(s.id).length), on = secs.filter(s => !off.has(s.id)).length;
  $('#range-sum').textContent = `소제목 ${on} / ${secs.length}`;
  saveSel(); quizIdle();
}
const setRange = pred => { SECS.forEach(s => pred(s) ? off.delete(s.id) : off.add(s.id)); syncRange(); };
$('#r-all').onclick = () => setRange(() => true);
$('#r-none').onclick = () => setRange(() => false);
$('#r-star').onclick = () => setRange(s => s.star);
$('#r-open').onclick = () => {
  const ds = $$('details.rw', rangeEl), open = !ds.every(d => d.open);
  ds.forEach(d => d.open = open);
  $('#r-open').textContent = open ? '모두 접기' : '모두 펼치기';
};

function quizPool() {
  const lv = $$('.qlv').filter(x => x.checked).map(x => +x.value);
  const t = $$('.qtype').filter(x => x.checked).map(x => x.value);
  const f = $('#quiz-filter').value;
  return PROBS.filter(p => !off.has(p.sec) && lv.includes(p.lv) && t.includes(p.type) && (
    f === 'all' || (f === 'new' && !res[p.id]) || (f === 'wrong' && res[p.id] === 'wrong') || (f === 'weak' && res[p.id] !== 'ok')));
}
function quizIdle() {
  Q = null; qsetup.hidden = false;
  const pool = quizPool(), n = +$('#quiz-n').value;
  const by = [1, 2, 3].map(l => pool.filter(p => p.lv === l).length);
  $('#q-count').innerHTML = `조건에 맞는 문제 <b>${pool.length}</b>개 <small>(개념 ${by[0]} · 구분 ${by[1]} · 심화 ${by[2]})</small>` +
    (n && pool.length > n ? ` → <b>${n}</b>문제 출제` : '');
  $('#quiz-start').disabled = !pool.length;
  qstage.innerHTML = '';
}
function quizStart(list) {
  const order = $('#quiz-order').value, n = +$('#quiz-n').value;
  if (!list) {
    list = quizPool();
    if (order !== 'seq') list = shuffle([...list]);
    if (n) list = list.slice(0, n);
    if (order === 'easy') list = [...list].sort((a, b) => a.lv - b.lv);   // sort는 안정적: 같은 난이도 안은 무작위 유지
  }
  if (!list.length) return;
  Q = { list, i: 0, ok: [], bad: [] };
  qsetup.hidden = true;
  renderQ();
}
function renderQ() {
  const { list, i } = Q;
  if (i >= list.length) return quizDone();
  const p = list[i];
  const prev = res[p.id] ? (res[p.id] === 'ok' ? ' · 지난번 ✓' : ' · 지난번 ✗') : '';
  qstage.innerHTML = `
    <div class="meta"><span>${i + 1} / ${list.length} <button id="q-quit" class="ghost sm">그만하기</button></span><span>${p.w}주 · ${esc(p.where)}${prev}</span></div>
    <div class="progress"><i style="transform:scaleX(${(i / list.length).toFixed(3)})"></i></div>
    <div class="qcard">
      <span class="tag">${esc(p.type)}</span>${lvHTML(p.lv)}
      <div class="prob">${probHTML(p)}</div>
      <textarea placeholder="${p.type === '서술' ? '키워드 위주로 답을 적어 보고 모범답안과 비교하세요' : '답을 적어 보세요 (저장되지 않아요)'}"></textarea>
      <div class="sol" hidden>${solHTML(p)}</div>
      <div class="card-btns" id="q-btns">
        <button data-a="skip">건너뛰기</button>
        <button data-a="show" class="primary">정답 확인</button>
      </div>
    </div>`;
  $$('#q-btns button', qstage).forEach(b => b.onclick = () => qAct(b.dataset.a));
  $('#q-quit').onclick = quizDone;
  // 객관식·OX: 보기를 누르면 바로 채점 (data-a = 정답 번호, 1부터)
  const ch = $('.prob ol.ch', qstage);
  if (ch) {
    $('textarea', qstage).remove();
    const items = $$('li', ch), ans = +ch.dataset.a;
    items.forEach((li, k) => {
      li.tabIndex = 0;
      li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); li.click(); } };
      li.onclick = () => {
        if (ch.classList.contains('done')) return;
        ch.classList.add('done');
        items[ans - 1].classList.add('right');
        if (k + 1 !== ans) li.classList.add('picked');
        qAct('show');
        qAct(k + 1 === ans ? 'ok-wait' : 'wrong-wait');
      };
    });
  }
  scrollTo({ top: 0 });
}
function qAct(a) {
  const p = Q.list[Q.i];
  if (a === 'show') {
    $('.sol', qstage).hidden = false;
    $('#q-btns', qstage).innerHTML = '<button data-a="wrong">✗ 틀렸어요</button><button data-a="ok" class="primary">✓ 맞았어요</button>';
    $$('#q-btns button', qstage).forEach(b => b.onclick = () => qAct(b.dataset.a));
    return;
  }
  if (a.endsWith('-wait')) {   // 보기로 채점됨: 기록만 하고 '다음'을 누르면 넘어감
    const ok = a === 'ok-wait';
    setRes(p.id, ok ? 'ok' : 'wrong'); (ok ? Q.ok : Q.bad).push(p);
    $('#q-btns', qstage).innerHTML = `<span class="verdict ${ok ? 'ok' : 'bad'}">${ok ? '✓ 정답' : '✗ 오답'}</span><button data-a="next" class="primary">다음 →</button>`;
    const nx = $('#q-btns [data-a=next]', qstage);
    nx.onclick = () => { Q.i++; renderQ(); };
    nx.focus({ preventScroll: true });
    return;
  }
  if (a === 'ok') { setRes(p.id, 'ok'); Q.ok.push(p); }
  if (a === 'wrong') { setRes(p.id, 'wrong'); Q.bad.push(p); }
  Q.i++; renderQ();
}
function quizDone() {
  const { ok, bad, list } = Q;
  const done = [...ok, ...bad];
  const row = (label, f) => {
    const d = done.filter(f), o = ok.filter(f).length;
    return d.length ? `<tr><td>${label}</td><td>${o} / ${d.length}</td></tr>` : '';
  };
  // 틀린 문제가 많은 소제목 = 다시 볼 곳
  const weak = {};
  bad.forEach(p => weak[p.sec] = (weak[p.sec] || 0) + 1);
  const weakList = Object.entries(weak).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([id, k]) => { const s = SECS.find(x => x.id === id); return `<li><a href="#${id}" data-go="${id}">${s.w}주 · ${esc(s.title)}</a> (✗${k})</li>`; }).join('');
  qstage.innerHTML = `<div class="done"><b>${ok.length} / ${done.length}</b>맞혔어요 (건너뜀 ${list.length - done.length})</div>
    <table class="lvt"><tr><th>난이도</th><th>맞음</th></tr>${[1, 2, 3].map(l => row(LV[l], p => p.lv === l)).join('')}</table>
    ${weakList ? `<p><b>다시 볼 소제목</b> (누르면 개념 노트로)</p><ul>${weakList}</ul>` : ''}
    <div class="card-btns">${bad.length ? '<button id="q-retry" class="primary">틀린 문제 다시 풀기</button>' : ''}<button id="q-home">처음으로</button></div>`;
  if (bad.length) $('#q-retry').onclick = () => quizStart(bad);
  $('#q-home').onclick = () => { buildRange(); quizIdle(); };
  $$('[data-go]', qstage).forEach(a => a.onclick = e => {
    e.preventDefault();
    week = 0; store.set('week', 0); applyWeek();
    location.hash = 'notes';
    setTimeout(() => document.getElementById(a.dataset.go).scrollIntoView(), 0);
  });
}
// 빠른 시작 프리셋
const PRESET = {
  quick: { range: s => s.star, lv: ['1', '2'], types: ['객관식', 'OX'], filter: 'all', order: 'rand', n: '20' },
  mock: { range: () => true, lv: ['1', '2', '3'], types: ['객관식', 'OX', '단답'], filter: 'all', order: 'rand', n: '30' },
  deep: { lv: ['3'], types: TYPES, filter: 'all', order: 'rand', n: '0' },
  weak: { lv: ['1', '2', '3'], types: TYPES, filter: 'weak', order: 'easy', n: '0' },
};
$$('.presets button').forEach(b => b.onclick = () => {
  const p = PRESET[b.dataset.p];
  if (p.range) SECS.forEach(s => p.range(s) ? off.delete(s.id) : off.add(s.id));
  $$('.qlv').forEach(x => x.checked = p.lv.includes(x.value));
  $$('.qtype').forEach(x => x.checked = p.types.includes(x.value));
  $('#quiz-filter').value = p.filter; $('#quiz-order').value = p.order; $('#quiz-n').value = p.n;
  syncRange();
  if (quizPool().length) quizStart();
});
$$('.qlv').forEach(x => x.checked = qsel.lv.includes(x.value));
$$('.qtype').forEach(x => x.checked = qsel.types.includes(x.value));
$('#quiz-filter').value = qsel.filter; $('#quiz-order').value = qsel.order; $('#quiz-n').value = qsel.n;
$$('.qlv, .qtype, #quiz-filter, #quiz-order, #quiz-n').forEach(x => x.onchange = () => { saveSel(); if (!Q) quizIdle(); });
$('#quiz-start').onclick = () => quizStart();
buildRange();

/* ---------- 오답 노트 ---------- */
const wrongMain = $('#wrong-main');
function renderWrong() {
  const list = PROBS.filter(p => inWeek(p.w) && res[p.id] === 'wrong');
  if (!list.length) { wrongMain.innerHTML = '<p class="empty">틀린 문제가 없어요. 문제 풀기에서 ✗를 누르면 여기에 모여요.</p>'; return; }
  wrongMain.innerHTML = `<div class="bar"><b>틀린 문제 ${list.length}개</b><button id="w-quiz" class="primary">이것만 다시 풀기</button></div>`;
  list.forEach(p => {
    const d = p.el.cloneNode(true);
    d.open = false;
    $('.mark', d)?.remove();
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.innerHTML = `<span>${p.w}장 · ${esc(p.where)}</span>`;
    const b = document.createElement('button');
    b.textContent = '이제 알아요 ✓'; b.className = 'ghost';
    b.onclick = () => { setRes(p.id, 'ok'); renderWrong(); };
    meta.appendChild(b);
    wrongMain.append(meta, d);
  });
  $('#w-quiz').onclick = () => { location.hash = 'quiz'; quizStart(list); };
}

/* ---------- 탭 ---------- */
let current = 'notes';
function route() {
  const t = (location.hash.slice(1) || 'notes');
  current = $('#' + t + '.tab') ? t : 'notes';
  $$('.tab').forEach(s => s.classList.toggle('on', s.id === current));
  $$('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === current));
  document.body.classList.toggle('notes', current === 'notes'); setToc(false);
  if (current === 'wrong') renderWrong();
  if (current === 'cards') renderCard();
  if (current === "quiz" && !Q) buildRange();
  document.body.dataset.tab = current;
  fitHeader();
}
addEventListener('hashchange', () => { const keep = Q && location.hash === '#quiz'; route(); if (keep) renderQ(); });
applyWeek();
route();
